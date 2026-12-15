// Customer links: renters, tenants and extra drivers use this without an account.
// The link token is never stored; only its SHA-256 hash is in the database.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const BUCKET = "documents";
const DOC_KINDS = ["license_front", "license_back", "insurance", "id_front", "id_back"];
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (msg: string, status = 400) => json({ error: msg }, status);

async function sha256(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
function age(dob: string) {
  const d = new Date(dob + "T00:00:00Z"), n = new Date();
  let a = n.getUTCFullYear() - d.getUTCFullYear();
  if (n.getUTCMonth() < d.getUTCMonth() || (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())) a--;
  return a;
}

// Finds what a token opens: a main rental, or an extra driver on a rental.
async function lookup(token: string) {
  if (!/^[a-f0-9]{48,64}$/.test(token)) return { state: "invalid" as const };
  const hash = await sha256(token);
  const { data: r } = await db.from("rentals").select("*").eq("token_hash", hash).maybeSingle();
  if (r) {
    if (r.status !== "invited") return { state: "used" as const, rental: r };
    if (r.token_expires && new Date(r.token_expires) < new Date()) return { state: "expired" as const, rental: r };
    return { state: "ok" as const, role: "main" as const, rental: r };
  }
  const { data: d } = await db.from("rental_drivers").select("*, rental:rentals(*)").eq("token_hash", hash).maybeSingle();
  if (d) {
    if (d.status !== "invited") return { state: "used" as const, rental: d.rental };
    if (d.token_expires && new Date(d.token_expires) < new Date()) return { state: "expired" as const, rental: d.rental };
    return { state: "ok" as const, role: "driver" as const, rental: d.rental, driver: d };
  }
  return { state: "invalid" as const };
}

async function summary(r: any, role: string, driver?: any) {
  const { data: s } = await db.from("settings").select("business_name, phone").eq("id", 1).single();
  let item: any = {};
  if (r.kind === "car") {
    const { data: c } = await db.from("cars").select("year, make, model, plate, min_age").eq("id", r.car_id).single();
    item = { title: [c.year, c.make, c.model].filter(Boolean).join(" "), sub: c.plate, min_age: c.min_age };
  } else {
    const { data: rm } = await db.from("rooms").select("name, floor, min_age, house:houses(name, address)").eq("id", r.room_id).single();
    item = { title: rm.name, sub: [rm.house?.name, rm.floor === 0 ? "Ground floor" : `Floor ${rm.floor}`].join(" · "), address: rm.house?.address, min_age: rm.min_age };
  }
  let main_name = "";
  if (role === "driver" && r.person_id) {
    const { data: p } = await db.from("people").select("full_name").eq("id", r.person_id).single();
    main_name = p?.full_name ?? "";
  }
  return {
    role, kind: r.kind, item, business: s?.business_name ?? "Good Karma", business_phone: s?.phone ?? "",
    start_date: r.start_date, end_date: r.end_date, months: r.months,
    monthly_rent: r.monthly_rent, deposit: r.deposit, due_day: Number(String(r.start_date).slice(8, 10)),
    agreement_text: r.agreement_text, house_rules: r.house_rules,
    driver_name: driver?.full_name ?? "", main_name,
  };
}

async function notifyOwner(subject: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return;
  const { data: owners } = await db.from("owners").select("email");
  const { data: s } = await db.from("settings").select("reply_email, notify").eq("id", 1).single();
  if (s?.notify && s.notify.signed === false) return;
  const to = [s?.reply_email, ...(owners ?? []).map((o: any) => o.email)].filter(Boolean);
  await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("MAIL_FROM") ?? "Good Karma <onboarding@resend.dev>", to: [...new Set(to)], subject, text }),
  }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return fail("Use POST.", 405);
  let body: any;
  try { body = await req.json(); } catch { return fail("Bad request."); }
  const token = str(body?.token, 80);
  const found = await lookup(token);
  if (body?.action === "get") {
    if (found.state === "invalid") return json({ state: "invalid" });
    if (found.state !== "ok") return json({ state: found.state, signed_at: found.rental?.signed_at ?? null });
    return json({ state: "ok", ...(await summary(found.rental, found.role, (found as any).driver)) });
  }
  if (found.state !== "ok") return fail(found.state === "expired" ? "This link has expired." : found.state === "used" ? "This link was already used." : "This link is not valid.", 410);
  const r = found.rental;
  const owner = found.role === "driver" ? `drivers/${found.driver.id}` : `rentals/${r.id}`;

  if (body.action === "upload") {
    const kind = str(body.kind, 20), type = str(body.contentType, 40);
    if (!DOC_KINDS.includes(kind) || !TYPES[type]) return fail("Upload a JPG, PNG, WEBP, HEIC or PDF.");
    const path = `${owner}/${kind}-${crypto.randomUUID()}.${TYPES[type]}`;
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error) return fail("Could not start the upload. Try again.", 500);
    return json({ path, token: data.token, signedUrl: data.signedUrl });
  }

  if (body.action === "submit") {
    const d = body.details ?? {};
    const sig = str(body.signature, 400000);
    if (!sig.startsWith("data:image/png;base64,")) return fail("Please sign in the box.");
    const full_name = str(d.full_name, 120), dob = date(d.dob);
    if (!full_name || !dob) return fail("Enter your full name and date of birth.");
    const item = (await summary(r, found.role)).item;
    if (age(dob) < (item.min_age ?? 18)) return fail(`You must be ${item.min_age} or older.`);
    // documents must live under this link's folder
    const docs = Array.isArray(body.documents) ? body.documents.filter((x: any) => DOC_KINDS.includes(x?.kind) && typeof x?.path === "string" && x.path.startsWith(owner + "/")) : [];
    const need = r.kind === "car" ? ["license_front", "license_back", ...(found.role === "main" ? ["insurance"] : [])] : ["id_front"];
    for (const k of need) if (!docs.some((x: any) => x.kind === k)) return fail("Please add all the required photos.");
    for (const x of docs) {
      const folder = x.path.slice(0, x.path.lastIndexOf("/")); const name = x.path.slice(x.path.lastIndexOf("/") + 1);
      const { data: list } = await db.storage.from(BUCKET).list(folder, { search: name });
      if (!list?.some((f: any) => f.name === name)) return fail("A photo did not finish uploading. Please add it again.");
    }
    const png = Uint8Array.from(atob(sig.split(",")[1]), (c) => c.charCodeAt(0));
    const sigPath = `${owner}/signature-${crypto.randomUUID()}.png`;
    const up = await db.storage.from(BUCKET).upload(sigPath, png, { contentType: "image/png" });
    if (up.error) return fail("Could not save the signature. Try again.", 500);
    const now = new Date().toISOString();

    if (found.role === "driver") {
      const { error } = await db.from("rental_drivers").update({ full_name, dob, phone: str(d.phone, 40), license_number: str(d.license_number, 40), license_exp: date(d.license_exp), status: "signed", signed_at: now, signature_path: sigPath, token_hash: null }).eq("id", found.driver.id).eq("status", "invited");
      if (error) return fail("Could not save. Try again.", 500);
      await db.from("documents").insert(docs.map((x: any) => ({ driver_id: found.driver.id, rental_id: r.id, kind: x.kind, path: x.path })));
      await notifyOwner(`Extra driver signed: ${full_name}`, `${full_name} signed as an extra driver for ${item.title}.`);
      return json({ signed: true, signed_at: now });
    }

    const person = {
      full_name, dob, phone: str(d.phone, 40), email: str(d.email, 200), address: str(d.address, 300),
      license_number: str(d.license_number, 40), license_state: str(d.license_state, 60), license_exp: date(d.license_exp),
      insurer: str(d.insurer, 120), policy_no: str(d.policy_no, 60), insurance_valid_to: date(d.insurance_valid_to),
      emergency_name: str(d.emergency_name, 120), emergency_relation: str(d.emergency_relation, 60), emergency_phone: str(d.emergency_phone, 40),
    };
    let personId = r.person_id;
    if (personId) await db.from("people").update(person).eq("id", personId);
    else {
      const { data: p, error } = await db.from("people").insert(person).select("id").single();
      if (error) return fail("Could not save your details. Try again.", 500);
      personId = p.id;
    }
    const stay = r.kind === "room" ? { people: str(d.people, 20), arrival: str(d.arrival, 10), others: str(d.others, 300), pets: str(d.pets, 60), plate: str(d.plate, 20), employer: str(d.employer, 120) } : {};
    const { data: upd, error } = await db.from("rentals").update({ person_id: personId, status: "signed", signed_at: now, signature_path: sigPath, token_hash: null, stay }).eq("id", r.id).eq("status", "invited").select("id");
    if (error || !upd?.length) return fail("This link was already used.", 409);
    await db.from("documents").insert(docs.map((x: any) => ({ rental_id: r.id, person_id: personId, kind: x.kind, path: x.path })));
    // extra drivers the renter listed: create their own links; owner sends them
    const extras = Array.isArray(d.extra_drivers) ? d.extra_drivers.slice(0, 4) : [];
    for (const x of extras) {
      const n = str(x?.name, 120); if (!n) continue;
      await db.from("rental_drivers").insert({ rental_id: r.id, full_name: n, phone: str(x?.phone, 40) });
    }
    await notifyOwner(`${full_name} signed for ${item.title}`, `${full_name} signed the ${r.kind} agreement for ${item.title} (${r.start_date} to ${r.end_date}). Open Good Karma to see the documents.`);
    return json({ signed: true, signed_at: now });
  }
  return fail("Unknown action.");
});
