// Customer link: driver, tenant or extra driver fills details, adds photos and signs.
import { FN, sb, ic, esc, fmt, fmtRange, money, age, toast } from "./lib.js";
import { SUPABASE_KEY } from "./config.js";

const app = document.getElementById("app");
const token = new URLSearchParams(location.search).get("t") || "";
const S = { step: 1, info: null, d: { extra_drivers: [] }, docs: {}, previews: {}, sig: null };

async function call(action, extra = {}) {
  const r = await fetch(`${FN}/invite`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, body: JSON.stringify({ action, token, ...extra }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
  return j;
}

const top = () => `<div class="cust-top"><span class="mark">${ic("logo", 20)}</span><b class="serif" style="font-size:17px">Good Karma</b></div>`;
function msg(icon, title, text) {
  app.innerHTML = `<div class="cust">${top()}<div class="cust-body" style="align-items:center;text-align:center;padding-top:48px">
    <span class="mark" style="width:72px;height:72px;background:#f8e9dc;color:#874a34">${ic(icon, 34)}</span>
    <h1>${title}</h1><p style="color:var(--muted);line-height:1.55">${text}</p></div></div>`;
}

const isCar = () => S.info.kind === "car";
const isDriver = () => S.info.role === "driver";
const labels = () => isDriver() ? ["Details & license", "Sign"] : isCar() ? ["Details", "Documents", "Sign"] : ["Details", "Photo ID", "Sign"];
function steps() {
  return `<ol class="steps" aria-label="Step ${S.step} of ${labels().length}">${labels().map((l, i) => `<li class="${i + 1 === S.step ? "on" : i + 1 < S.step ? "done" : ""}"><i>${i + 1 < S.step ? ic("tick", 13) : i + 1}</i>${l}</li>`).join("")}</ol>`;
}
function intro(big = true) {
  const i = S.info;
  const kick = isDriver() ? `Extra driver · added by ${esc(i.main_name)}` : isCar() ? "Your car rental" : "Your room";
  return `<div class="intro ${isCar() ? "" : "room"}"><small>${kick}</small><b>${esc(i.item.title)}</b><span>${esc(i.item.sub || "")}${big ? " · " + fmtRange(i.start_date, i.end_date) : ""}</span></div>`;
}
const field = (name, label, opt = {}) => `<label class="f">${label}${opt.optional ? ' <small>Optional</small>' : ""}<input name="${name}" type="${opt.type || "text"}" ${opt.ac ? `autocomplete="${opt.ac}"` : ""} ${opt.req ? "required" : ""} value="${esc(S.d[name] || "")}">${opt.hint ? `<small>${opt.hint}</small>` : ""}</label>`;
function foot(next, back) { return `<div class="cust-foot">${back ? `<button type="button" class="btn" data-back>Back</button>` : ""}<button class="btn primary">${next}</button></div>`; }

function render() {
  const i = S.info; const n = labels().length;
  window.scrollTo(0, 0);
  let body = "";
  if (S.step === 1) body = detailsStep();
  else if (S.step === 2 && n === 3) body = docsStep();
  else body = signStep();
  app.innerHTML = `<form class="cust" novalidate>${top()}<div class="cust-body">${intro(S.step === 1)}${steps()}${body}<p class="err" role="alert"></p></div>${foot(S.step === n ? "Sign and submit" : "Continue", S.step > 1)}</form>`;
  const form = app.querySelector("form");
  form.querySelector("[data-back]")?.addEventListener("click", () => { save(form); S.step--; render(); });
  wire(form);
  form.onsubmit = async (e) => {
    e.preventDefault(); save(form);
    const err = form.querySelector(".err"); err.textContent = "";
    try {
      check(form);
      if (S.step < n) { S.step++; render(); return; }
      form.querySelector(".btn.primary").disabled = true;
      await submit();
    } catch (x) { err.textContent = x.message; form.querySelector(".btn.primary").disabled = false; }
  };
}

function detailsStep() {
  const i = S.info, min = i.item.min_age || (isCar() ? 21 : 18);
  let h = `<h1>${isDriver() ? "Your details &amp; license" : "Your details"}</h1>
    ${field("full_name", isCar() ? "Full name (as on license)" : "Full name (as on your ID)", { req: 1, ac: "name" })}
    ${field("dob", "Date of birth", { type: "date", req: 1, ac: "bday", hint: `You must be ${min} or older.` })}
    ${field("phone", "Phone number", { type: "tel", req: 1, ac: "tel" })}`;
  if (isDriver()) return h + `<div class="f2">${field("license_number", "License number", { req: 1 })}${field("license_exp", "Expires", { type: "date", req: 1 })}</div>` + upl("license_front", "License · front") + upl("license_back", "License · back");
  h += field("email", "Email", { type: "email", req: 1, ac: "email", hint: "Your signed copy and rent reminders go here." });
  h += `<h2 class="sec">${isCar() ? "Home address" : "Current home address"}</h2>${field("address", "Street, city, state, ZIP", { req: 1, ac: "street-address" })}`;
  if (isCar()) {
    h += `<h2 class="sec">Driver’s license</h2>${field("license_number", "License number", { req: 1 })}<div class="f2">${field("license_state", "Issuing state", { req: 1 })}${field("license_exp", "Expires", { type: "date", req: 1 })}</div>
      <h2 class="sec">Anyone else driving?</h2><p class="muted">Optional. Each extra driver gets their own link to add their license and sign.</p>
      <div id="extras" class="stack">${S.d.extra_drivers.map((x, k) => `<div class="f2" data-x="${k}"><label class="f">Name<input name="xn${k}" value="${esc(x.name)}"></label><label class="f">Phone<input name="xp${k}" type="tel" value="${esc(x.phone)}"></label></div>`).join("")}</div>
      <button type="button" class="btn" data-add-driver style="align-self:flex-start">${ic("plus")}Add a driver</button>`;
  } else {
    h += `<h2 class="sec">Your stay</h2><div class="f2"><label class="f">People staying<select name="people">${["Just me", "2 people", "3 people", "4 people"].map((o) => `<option ${S.d.people === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>${field("arrival", "Arrival time", { type: "time", optional: 1 })}</div>
      ${field("others", "Names of other adults", { optional: 1 })}
      <div class="f2"><label class="f">Pets<select name="pets">${["No pets", "Cat", "Dog", "Other"].map((o) => `<option ${S.d.pets === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>${field("plate", "Car plate (for parking)", { optional: 1 })}</div>
      ${field("employer", "Employer or school", { optional: 1 })}`;
  }
  h += `<h2 class="sec">Emergency contact</h2>${field("emergency_name", "Name", { req: 1 })}<div class="f2">${field("emergency_relation", "Relationship", { req: 1 })}${field("emergency_phone", "Phone", { type: "tel", req: 1 })}</div>`;
  return h;
}
function upl(kind, label, optional) {
  const p = S.previews[kind];
  if (S.docs[kind]) return `<div class="f"><b style="font-size:14px">${label}</b><div class="upl"><div class="prev">${p ? `<img src="${p}" alt="${label}">` : "Uploaded"}</div><div class="row2">${ic("check")}<span style="flex:1">Uploaded</span><button type="button" class="btn ghost" data-replace="${kind}">Replace</button></div></div></div>`;
  return `<div class="f"><b style="font-size:14px">${label}${optional ? ' <small style="font-weight:500;color:var(--quiet)">Optional</small>' : ""}</b><label class="drop">${ic("camera", 24)}Take a photo or upload<small>JPG, PNG or PDF · all four corners showing</small><input type="file" accept="image/*,application/pdf" data-kind="${kind}" hidden></label></div>`;
}
function docsStep() {
  if (isCar()) return `<h1>Documents</h1><p class="muted">Clear photos, all four corners showing, no glare. Only Good Karma can see these.</p>
    <h2 class="sec" style="border:0;padding:0">Driver’s license</h2>${upl("license_front", "Front")}${upl("license_back", "Back")}
    <h2 class="sec">Car insurance</h2>${field("insurer", "Insurance company", { req: 1 })}<div class="f2">${field("policy_no", "Policy number", { req: 1 })}${field("insurance_valid_to", "Valid until", { type: "date", req: 1 })}</div>${upl("insurance", "Insurance card or policy page")}`;
  return `<h1>Photo ID</h1><p class="muted">Driver’s license, state ID or passport. Only Good Karma can see this.</p>${upl("id_front", "Front")}${upl("id_back", "Back (if it has one)", true)}`;
}
function signStep() {
  const i = S.info;
  const box = isDriver() ? "" : `<div class="money-box"><b style="display:block;padding-bottom:6px;font-size:14px">What you’re agreeing to pay</b>
    <div><span>Rent</span><b>${money(i.monthly_rent)} a month</b></div><div><span>Due</span><b>The ${ord(i.due_day)} of each month</b></div>
    <div><span>Length</span><b>${i.months} month${i.months > 1 ? "s" : ""} · ${fmtRange(i.start_date, i.end_date)}</b></div><div><span>Deposit</span><b>${money(i.deposit)} · back when keys are returned</b></div></div>`;
  const text = isDriver() ? `Extra driver terms\nYou may drive the car above during ${i.main_name}’s rental. You follow the same rules of use as the main renter and keep a valid license the whole time.\n\n${i.main_name} stays responsible for rent and the deposit.` : i.agreement_text;
  return `<h1>Read &amp; sign</h1><div class="terms" tabindex="0" aria-label="Agreement">${esc(text)}</div>
    ${i.house_rules ? `<div class="box"><b style="display:block;margin-bottom:4px">House rules</b><span style="white-space:pre-line">${esc(i.house_rules)}</span></div>` : ""}
    ${box}
    <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:14px">Sign with your finger</b><button type="button" class="btn ghost" data-clear>Clear</button></div>
    <div class="pad-wrap"><canvas aria-label="Signature pad"></canvas><span class="line"></span></div>
    <label class="check"><input type="checkbox" name="consent" ${S.d.consent ? "checked" : ""}>I’ve read and agree to ${isDriver() ? "the extra driver terms" : "the rental terms" + (i.house_rules ? " and house rules" : "")}, and to signing electronically.</label>`;
}
const ord = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

function save(form) {
  const fd = new FormData(form);
  for (const [k, v] of fd) if (!/^x[np]\d+$/.test(k) && typeof v === "string") S.d[k] = v.trim();
  S.d.consent = !!form.querySelector("[name=consent]")?.checked;
  if (form.querySelector("#extras")) S.d.extra_drivers = S.d.extra_drivers.map((_, k) => ({ name: (fd.get("xn" + k) || "").trim(), phone: (fd.get("xp" + k) || "").trim() }));
}
function check(form) {
  for (const el of form.querySelectorAll("[required]")) if (!el.value.trim()) { el.focus(); throw new Error("Please fill in every field that isn’t marked optional."); }
  if (S.step === 1) {
    const min = S.info.item.min_age || (isCar() ? 21 : 18);
    const a = age(S.d.dob); if (a == null || a < min) throw new Error(`You must be ${min} or older.`);
    if (S.d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(S.d.email)) throw new Error("Check your email address.");
    if (isDriver() && (!S.docs.license_front || !S.docs.license_back)) throw new Error("Add both sides of your license.");
  }
  const docsStepNow = S.step === 2 && labels().length === 3;
  if (docsStepNow && isCar() && (!S.docs.license_front || !S.docs.license_back || !S.docs.insurance)) throw new Error("Add your license (front and back) and your insurance card.");
  if (docsStepNow && !isCar() && !S.docs.id_front) throw new Error("Add a photo of the front of your ID.");
  if (S.step === labels().length) {
    if (!S.sig || S.sig.empty()) throw new Error("Please sign in the box.");
    if (!S.d.consent) throw new Error("Tick the box to agree.");
  }
}

function wire(form) {
  form.querySelector("[data-add-driver]")?.addEventListener("click", () => { save(form); if (S.d.extra_drivers.length < 4) S.d.extra_drivers.push({ name: "", phone: "" }); render(); });
  form.querySelectorAll("[data-replace]").forEach((b) => b.addEventListener("click", () => { save(form); delete S.docs[b.dataset.replace]; delete S.previews[b.dataset.replace]; render(); }));
  form.querySelectorAll("input[type=file]").forEach((inp) => inp.addEventListener("change", async () => {
    const f = inp.files[0]; if (!f) return;
    save(form);
    const err = form.querySelector(".err"); err.textContent = "";
    const label = inp.closest(".drop"); label.style.opacity = ".6";
    try {
      const file = await shrink(f);
      if (file.size > 10 * 1024 * 1024) throw new Error("That file is over 10 MB. Try a smaller photo.");
      const up = await call("upload", { kind: inp.dataset.kind, contentType: file.type || "image/jpeg" });
      const { error } = await sb.storage.from("documents").uploadToSignedUrl(up.path, up.token, file, { contentType: file.type });
      if (error) throw new Error("Upload failed. Check your connection and try again.");
      S.docs[inp.dataset.kind] = up.path;
      if (file.type.startsWith("image/")) S.previews[inp.dataset.kind] = URL.createObjectURL(file);
      render();
    } catch (x) { err.textContent = x.message; label.style.opacity = ""; }
  }));
  const c = form.querySelector("canvas");
  if (c) { S.sig = pad(c, S.sig?.data); form.querySelector("[data-clear]").onclick = () => S.sig.clear(); }
}

// Phone photos are large; shrink to max 2000px JPEG so uploads are quick.
async function shrink(f) {
  if (!f.type.startsWith("image/") || f.type === "image/heic" || f.size < 1.5e6) return f;
  try {
    const img = await createImageBitmap(f);
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const cv = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.85));
    return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch { return f; }
}

function pad(canvas, restore) {
  const ctx = canvas.getContext("2d"); let drawn = false, down = false, last = null;
  const size = () => { const r = canvas.getBoundingClientRect(), k = devicePixelRatio || 1; canvas.width = r.width * k; canvas.height = r.height * k; ctx.scale(k, k); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1d2a52"; };
  size();
  if (restore) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, canvas.getBoundingClientRect().width, canvas.getBoundingClientRect().height); im.src = restore; drawn = true; }
  const pt = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener("pointerdown", (e) => { down = true; last = pt(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (!down) return; const p = pt(e); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; drawn = true; api.data = canvas.toDataURL("image/png"); });
  canvas.addEventListener("pointerup", () => (down = false));
  const api = { data: restore || null, empty: () => !drawn, clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; api.data = null; }, png: () => canvas.toDataURL("image/png") };
  return api;
}

async function submit() {
  const docs = Object.entries(S.docs).map(([kind, path]) => ({ kind, path }));
  const sig = S.sig.png();
  const res = await call("submit", { details: { ...S.d, extra_drivers: S.d.extra_drivers.filter((x) => x.name) }, documents: docs, signature: sig });
  done(res.signed_at, sig);
}

function done(when, sig) {
  const i = S.info;
  app.innerHTML = `<div class="cust">${top()}<div class="cust-body" style="text-align:center;align-items:center;padding-top:40px">
    <span class="mark" style="width:72px;height:72px;background:#e5eee3;color:#24583b">${ic("tick", 36)}</span>
    <h1>You’re all set${S.d.full_name ? ", " + esc(S.d.full_name.split(" ")[0]) : ""}</h1>
    <p style="color:var(--muted);line-height:1.55">Good Karma has your signed agreement${isDriver() ? " and license" : isCar() ? ", license and insurance" : " and photo ID"}. ${isDriver() ? "" : `${isCar() ? "Pickup" : "Check-in"} is ${fmt(i.start_date, true)}.`}</p>
    <button class="btn primary" style="width:100%;min-height:50px" data-print>${ic("download")}Save or print your signed copy</button></div></div>
    <div class="paper" id="copy" hidden>${paper(i, when, sig)}</div>`;
  app.querySelector("[data-print]").onclick = () => { const c = document.getElementById("copy"); c.hidden = false; window.print(); c.hidden = true; };
}
function paper(i, when, sig) {
  const rows = isDriver() ? [["Extra driver", S.d.full_name], ["Main renter", i.main_name], ["Car", i.item.title + " · " + i.item.sub], ["Period", fmtRange(i.start_date, i.end_date)]]
    : [[isCar() ? "Renter" : "Tenant", S.d.full_name], ["Phone", S.d.phone], ["Email", S.d.email], [isCar() ? "Car" : "Room", i.item.title + " · " + (i.item.sub || "")], ["Period", fmtRange(i.start_date, i.end_date) + ` · ${i.months} month(s)`], ["Rent", `${money(i.monthly_rent)} a month, due the ${ord(i.due_day)}`], ["Deposit", money(i.deposit)]];
  return `<div style="display:flex;justify-content:space-between;border-bottom:2px solid #1b1f24;padding-bottom:12px"><b class="serif" style="font-size:20px">${esc(i.business)}</b></div>
    <h1>${isDriver() ? "Extra driver agreement" : isCar() ? "Car rental agreement" : "Room rental agreement"}</h1><p style="color:#444;font-size:14px">Signed electronically ${new Date(when).toLocaleString()}</p>
    <dl class="kv" style="margin:16px 0;padding:14px 0;border-top:1px solid #999;border-bottom:1px solid #999">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <div class="terms-p">${esc(isDriver() ? "" : i.agreement_text)}</div>${i.house_rules ? `<h3>House rules</h3><div class="terms-p">${esc(i.house_rules)}</div>` : ""}
    <h3 style="margin-top:24px">Signature</h3><img class="sig" src="${sig}" alt="Signature"><div style="border-top:1.5px solid #1b1f24;width:300px;padding-top:6px">${esc(S.d.full_name)}</div>`;
}

(async function start() {
  if (!token) return msg("x", "This link isn’t complete", "Open the full link Good Karma sent you, or ask for a new one.");
  try {
    const info = await call("get");
    if (info.state === "expired") return msg("calendar", "This link has expired", "Links work for 7 days. Ask Good Karma to send you a new one — it only takes a minute.");
    if (info.state === "used") return msg("tick", "You’ve already signed", `This agreement was signed${info.signed_at ? " on " + new Date(info.signed_at).toLocaleDateString() : ""}. Ask Good Karma if you need another copy.`);
    if (info.state !== "ok") return msg("x", "This link isn’t valid", "Check you opened the whole link, or ask Good Karma for a new one.");
    S.info = info; render();
  } catch (x) { msg("x", "Couldn’t open your link", esc(x.message)); }
})();
