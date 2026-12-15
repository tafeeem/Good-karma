// Shared helpers for the owner app and the customer pages.
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
export const FN = `${SUPABASE_URL}/functions/v1`;

const P = {
  logo: '<path d="M5 19V5m0 8h5m0 0 7-8m-7 8 7 6"/><path d="M19 7V3m-2 2h4"/>',
  car: '<path d="m5 10 1.7-4h10.6l1.7 4M4 11l2-1h12l2 1v6H4zM6 17v2m12-2v2M7 14h2m6 0h2"/>',
  home: '<path d="m3 11 9-7 9 7M5 10v10h14V10m-9 10v-6h4v6"/>',
  layout: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9h17M10 9v11"/>',
  box: '<path d="m4 8 8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4m-8 4v9"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5"/><path d="M16 5.2a3.4 3.4 0 0 1 0 6.6M18 14.8c1.7.7 2.8 2.5 3 5.2"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.7-6 7.5-6s6.7 2.2 7.5 6"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 10h16"/>',
  cash: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  file: '<path d="M6 3.5h8l4 4v13H6zM14 4v4h4M9 12h6m-6 4h6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8 1 1-2 2 2 2m-5 0 2 2"/>',
  check: '<circle cx="12" cy="12" r="8.3"/><path d="m8.5 12 2.4 2.4 4.6-4.8"/>',
  tick: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  wrench: '<path d="M20 7a4.5 4.5 0 0 1-5.8 5.5l-7.7 7.7a2 2 0 0 1-2.8-2.8l7.7-7.7A4.5 4.5 0 0 1 17 4l-2.7 2.7 3 3z"/>',
  edit: '<path d="m4 20 1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.5zM14 7l3 3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  phone: '<path d="M6.5 4h3l1.5 4-2 1.3a10 10 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 6a2 2 0 0 1 2-2"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 15v4h14v-4"/>',
  camera: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  archive: '<rect x="3.5" y="4.5" width="17" height="4" rx="1"/><path d="M5 8.5V19h14V8.5M10 12.5h4"/>',
  idcard: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h4m-4 3h3"/>',
  shield: '<path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  print: '<path d="M7 9V4h10v5M7 17H5v-6h14v6h-2M7 14h10v6H7z"/>',
};
export const ic = (n, size = 18) => `<svg class="icon" style="width:${size}px;height:${size}px" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ""}</svg>`;
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---- dates (all dates are plain YYYY-MM-DD in local time) ----
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const parse = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function addMonths(s, n) { const d = parse(s); const day = d.getDate(); const t = new Date(d.getFullYear(), d.getMonth() + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(day, last)); return iso(t); }
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const endFor = (start, months) => addDays(addMonths(start, months), -1);
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const fmt = (s, year = false) => { if (!s) return "—"; const d = parse(s); return `${MON[d.getMonth()]} ${d.getDate()}${year ? ", " + d.getFullYear() : ""}`; };
export const fmtRange = (a, b) => `${fmt(a, parse(a).getFullYear() !== parse(b).getFullYear())} – ${fmt(b, true)}`;
export const dow = (s) => DOW[parse(s).getDay()];
export const monthName = (d) => `${["January","February","March","April","May","June","July","August","September","October","November","December"][d.getMonth()]} ${d.getFullYear()}`;
export function age(dob) { if (!dob) return null; const d = parse(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
export const money = (n) => n == null || n === "" ? "—" : "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

// Rent schedule: one row per month of the rental, due on the start day.
export function schedule(r, payments = []) {
  const rows = [];
  for (let i = 0; i < r.months; i++) {
    const due = addMonths(r.start_date, i);
    const period = due.slice(0, 8) + "01";
    const paid = payments.filter((p) => p.rental_id === r.id && p.kind === "rent" && p.period === period);
    const total = paid.reduce((s, p) => s + Number(p.amount), 0);
    rows.push({ i, due, period, paid, total, full: total >= Number(r.monthly_rent) - 0.005 });
  }
  return rows;
}

// ---- small UI helpers ----
export function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg; clearTimeout(t._h); t._h = setTimeout(() => (t.textContent = ""), 3500);
}
export function dialog(title, body, footer) {
  let d = document.getElementById("dlg");
  if (!d) { d = document.createElement("dialog"); d.id = "dlg"; d.setAttribute("aria-labelledby", "dlg-title"); document.body.append(d); }
  d.innerHTML = `<form method="dialog" class="dlg-form" novalidate><div class="dlg-h"><h2 id="dlg-title">${title}</h2><button type="button" class="btn ghost icon-only" data-close aria-label="Close">${ic("x")}</button></div>
    <div class="dlg-b form">${body}<p class="err" role="alert"></p></div><div class="dlg-f">${footer ?? `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary" value="ok">Save</button>`}</div></form>`;
  d.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => d.close()));
  if (!d.open) d.showModal();
  return d;
}
// Runs `work(formData)` on submit; shows errors in the dialog instead of closing.
export function onSubmit(d, work) {
  const form = d.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btns = form.querySelectorAll("button"); btns.forEach((b) => (b.disabled = true));
    const err = form.querySelector(".err"); err.textContent = "";
    try { await work(new FormData(form), e.submitter?.value); } catch (x) { err.textContent = x.message || String(x); }
    finally { btns.forEach((b) => (b.disabled = false)); }
  };
}
export const must = (res) => { if (res.error) throw new Error(res.error.message); return res.data; };
export async function sha256(s) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
export const newToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const signUrl = (token) => new URL(`sign.html?t=${token}`, location.href.split("#")[0].replace(/[^/]*$/, "")).href;
