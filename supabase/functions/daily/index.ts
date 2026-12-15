// Runs once a day (scheduled with pg_cron). Sends rent reminders and the owner's
// daily email, and deletes licenses/IDs that have been kept for 7 years.
import { createClient } from "jsr:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const iso = (d: Date) => d.toISOString().slice(0, 10);
function addDays(d: Date, n: number) { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; }
function monthStart(d: Date) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
// Due date of the rent month that contains `day`, for a rental starting on `start`.
function dueIn(start: string, monthIndex: number) {
  const s = new Date(start + "T00:00:00Z");
  const y = s.getUTCFullYear(), m = s.getUTCMonth() + monthIndex;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(s.getUTCDate(), last)));
}

async function send(to: string[], subject: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to.length) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("MAIL_FROM") ?? "Good Karma <onboarding@resend.dev>", to, subject, text }),
  }).catch(() => null);
  return !!r?.ok;
}

Deno.serve(async (req) => {
  const { data: secret } = await db.from("cron_secret").select("value").eq("id", 1).maybeSingle();
  if (!secret || req.headers.get("x-cron-secret") !== secret.value) return new Response("Forbidden", { status: 403 });

  const today = new Date(iso(new Date()) + "T00:00:00Z");
  const { data: s } = await db.from("settings").select("*").eq("id", 1).single();
  const notify = s?.notify ?? {};
  const { data: owners } = await db.from("owners").select("email");
  const ownerTo = [...new Set([s?.reply_email, ...(owners ?? []).map((o: any) => o.email)].filter(Boolean))] as string[];

  const { data: rentals } = await db.from("rentals").select("*, person:people(full_name, email), car:cars(make, model, plate), room:rooms(name, house:houses(name))").in("status", ["signed", "active"]);
  const { data: pays } = await db.from("payments").select("rental_id, kind, period").eq("kind", "rent");
  const paid = new Set((pays ?? []).map((p: any) => `${p.rental_id}|${p.period}`));
  const label = (r: any) => r.kind === "car" ? `${r.car?.make} ${r.car?.model}` : `${r.room?.name} (${r.room?.house?.name})`;

  let reminders = 0; const unpaid: string[] = []; const tomorrow: string[] = [];
  for (const r of rentals ?? []) {
    for (let i = 0; i < r.months; i++) {
      const due = dueIn(r.start_date, i); const period = iso(monthStart(due));
      if (paid.has(`${r.id}|${period}`)) continue;
      const days = Math.round((due.getTime() - today.getTime()) / 86400000);
      if (days === 3 && r.reminders && notify.rent_reminders !== false && r.person?.email) {
        if (await send([r.person.email], `Rent reminder · ${label(r)}`, `Hi ${r.person.full_name},\n\nThis is a friendly reminder that your rent of $${r.monthly_rent} for ${label(r)} is due on ${iso(due)}.\n\nThank you,\n${s?.business_name ?? "Good Karma"}`)) reminders++;
      }
      if (days < 0 && days >= -31) unpaid.push(`${r.person?.full_name ?? "Renter"} · ${label(r)} · rent due ${iso(due)} not marked paid`);
    }
    const t = iso(addDays(today, 1));
    if (r.start_date === t) tomorrow.push(`Tomorrow: ${r.kind === "car" ? "pickup" : "check-in"} · ${label(r)} · ${r.person?.full_name ?? ""}`);
    if (r.end_date === t) tomorrow.push(`Tomorrow: keys back · ${label(r)} · ${r.person?.full_name ?? ""}`);
  }
  const lines = [...(notify.day_before !== false ? tomorrow : []), ...(notify.rent_unpaid !== false ? unpaid : [])];
  if (lines.length) await send(ownerTo, `Good Karma · ${lines.length} thing${lines.length > 1 ? "s" : ""} for today`, lines.map((l) => `• ${l}`).join("\n"));

  // 7-year retention for licenses and IDs
  const { data: old } = await db.from("documents").select("id, path").lt("delete_after", iso(today)).limit(500);
  let removed = 0;
  if (old?.length) {
    const { error } = await db.storage.from("documents").remove(old.map((d: any) => d.path));
    if (!error) { await db.from("documents").delete().in("id", old.map((d: any) => d.id)); removed = old.length; }
  }
  return new Response(JSON.stringify({ reminders, owner_lines: lines.length, removed }), { headers: { "Content-Type": "application/json" } });
});
