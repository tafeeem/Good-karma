// Good Karma owner app: one page, hash routes, data from Supabase (owner-only by RLS).
import { sb, FN, ic, esc, todayISO, parse, iso, addMonths, addDays, endFor, daysBetween, fmt, fmtRange, dow, monthName, age, money, initials, schedule, toast, dialog, onSubmit, must, sha256, newToken, signUrl } from "./lib.js";

const app = document.getElementById("app");
const D = { cars: [], houses: [], rooms: [], people: [], rentals: [], drivers: [], documents: [], payments: [], upkeep: [], settings: {}, owners: [] };
const ui = { comingTab: "all", renterFilter: "all", renterQuery: "" };

// ---------- data ----------
async function load() {
  const q = (t, o = "created_at") => sb.from(t).select("*").order(o);
  const [cars, houses, rooms, people, rentals, drivers, documents, payments, upkeep, settings, owners] = await Promise.all([
    q("cars"), q("houses"), sb.from("rooms").select("*").order("floor").order("sort").order("name"), q("people"), q("rentals", "start_date"), q("rental_drivers"), q("documents"), q("payments", "paid_on"), q("upkeep", "due_date"), sb.from("settings").select("*").eq("id", 1).single(), sb.from("owners").select("*"),
  ]);
  for (const [k, r] of Object.entries({ cars, houses, rooms, people, rentals, drivers, documents, payments, upkeep, owners })) D[k] = must(r) || [];
  D.settings = must(settings);
}
const byId = (list, id) => list.find((x) => x.id === id);
const T = () => todayISO();
const carName = (c) => (c ? `${c.make} ${c.model}` : "Car");
const carFull = (c) => (c ? [c.year, c.make, c.model].filter(Boolean).join(" ") : "Car");
const floorName = (f) => (f === 0 ? "Ground floor" : `${f}${["th", "st", "nd", "rd"][f % 10 > 3 || [11, 12, 13].includes(f % 100) ? 0 : f % 10]} floor`);
const floorShort = (f) => (f === 0 ? "G" : `${f}${["th", "st", "nd", "rd"][f % 10 > 3 || [11, 12, 13].includes(f % 100) ? 0 : f % 10]}`);
const houseOf = (room) => byId(D.houses, room?.house_id);
function itemOf(r) {
  if (r.kind === "car") { const c = byId(D.cars, r.car_id); return { name: carName(c), full: carFull(c), sub: c?.plate || "", icon: "car" }; }
  const rm = byId(D.rooms, r.room_id), h = houseOf(rm);
  return { name: rm?.name || "Room", full: rm?.name || "Room", sub: [h?.name, rm ? floorName(rm.floor) : ""].filter(Boolean).join(" · "), icon: "home" };
}
const personOf = (r) => byId(D.people, r.person_id);
const who = (r) => personOf(r)?.full_name || "Not signed yet";
function state(r) {
  if (r.status === "invited") return r.token_expires && new Date(r.token_expires) < new Date() ? "expired" : "invited";
  return r.status;
}
const STATE_LABEL = { invited: ["invited", "Not signed"], expired: ["overdue", "Link expired"], signed: ["signed", "Signed"], active: ["out", "Out"], ended: ["ended", "Ended"], cancelled: ["cancelled", "Cancelled"] };
const statePill = (r) => { const [c, l] = STATE_LABEL[state(r)]; const lab = r.kind === "room" && state(r) === "active" ? "Staying" : l; return `<span class="pill p-${c}">${lab}</span>`; };
const live = (r) => ["invited", "signed", "active"].includes(r.status) && state(r) !== "expired";
const covers = (r, day) => r.start_date <= day && day <= r.end_date;
const rentalsFor = (kind, id) => D.rentals.filter((r) => r.kind === kind && (kind === "car" ? r.car_id === id : r.room_id === id));
function nowFor(kind, id) {
  const t = T(), list = rentalsFor(kind, id).filter((r) => ["signed", "active"].includes(r.status));
  return list.find((r) => r.status === "active") || list.find((r) => covers(r, t)) || null;
}
const nextFor = (kind, id) => rentalsFor(kind, id).filter((r) => live(r) && r.start_date > T()).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
const upkeepNow = (kind, id) => D.upkeep.find((u) => !u.done_at && u.block && (kind === "car" ? u.car_id === id : u.room_id === id) && u.due_date && u.due_date <= T() && daysBetween(u.due_date, T()) <= 0);
const forRentRooms = () => D.rooms.filter((r) => r.for_rent && !r.archived);
function owed(r) { return schedule(r, D.payments).filter((s) => s.due <= T() && !s.full).reduce((n, s) => n + (Number(r.monthly_rent) - s.total), 0); }
const depositHeld = (r) => { const p = D.payments.filter((x) => x.rental_id === r.id); const inn = p.filter((x) => x.kind === "deposit").reduce((n, x) => n + Number(x.amount), 0); const out = p.filter((x) => x.kind === "deposit_return").reduce((n, x) => n + Number(x.amount), 0); return inn - out; };

// ---------- shell ----------
const NAV = [["overview", "Overview", "layout"], ["calendar", "Calendar", "calendar"], ["renters", "Renters", "users"], ["inventory", "Inventory", "box"], ["money", "Money", "cash"]];
function shell(cur, inner) {
  const nav = NAV.map(([k, l, i]) => `<a href="#/${k}" ${cur === k ? 'aria-current="page"' : ""}>${ic(i, 17)}${l}</a>`).join("");
  app.innerHTML = `<header class="top"><div class="top-in"><a class="brand" href="#/overview"><span class="mark">${ic("logo", 22)}</span><span><b>Good Karma</b><small>Cars &amp; rooms</small></span></a>
    <nav class="nav" aria-label="Workspace">${nav}</nav>
    <div class="top-right"><a class="btn primary" href="#/new/car">${ic("plus", 17)}<span class="label">New rental</span></a><a class="btn ghost icon-only" href="#/settings" aria-label="Settings">${ic("gear", 20)}</a></div></div></header>
    <main id="main">${inner}</main>
    <nav class="tabbar" aria-label="Workspace">${NAV.map(([k, l, i]) => `<a href="#/${k}" ${cur === k ? 'aria-current="page"' : ""}>${ic(i, 21)}${l}</a>`).join("")}</nav>`;
}
const titleBar = (h1, sub, right = "") => `<div class="title"><div><h1>${h1}</h1>${sub ? `<p>${sub}</p>` : ""}</div><div class="chips">${right}</div></div>`;

// ---------- overview ----------
function events(horizonDays = 60) {
  const t = T(), end = addDays(t, horizonDays), ev = [];
  for (const r of D.rentals) {
    if (!live(r) && r.status !== "active") continue;
    const it = itemOf(r), name = who(r), unsigned = state(r) === "invited";
    if (r.start_date >= t && r.start_date <= end && r.status !== "active") ev.push({ date: r.start_date, kind: r.kind, title: `${it.name} ${r.kind === "car" ? "pickup" : "check-in"}`, sub: unsigned ? `${name === "Not signed yet" ? "Customer" : name} hasn’t signed yet` : `${name} · ${r.months} month${r.months > 1 ? "s" : ""}`, pill: unsigned ? ["invited", "Not signed"] : ["signed", "Signed"], href: `#/rental/${r.id}` });
    if (r.end_date >= t && r.end_date <= end && ["signed", "active"].includes(r.status)) ev.push({ date: r.end_date, kind: r.kind, title: `${it.name} ${r.kind === "car" ? "returns" : "check-out"}`, sub: `${name} · keys back`, pill: ["out", r.kind === "car" ? "Return" : "Check-out"], href: `#/rental/${r.id}` });
    if (["signed", "active"].includes(r.status)) for (const s of schedule(r, D.payments)) if (s.i > 0 && !s.full && s.due >= t && s.due <= end) ev.push({ date: s.due, kind: r.kind, rent: true, title: `${it.name} rent`, sub: `${name} · ${money(r.monthly_rent)}`, pill: ["due", "Rent due"], href: `#/rental/${r.id}` });
  }
  for (const u of D.upkeep) if (!u.done_at && u.due_date && u.due_date >= t && u.due_date <= end) {
    const kind = u.car_id ? "car" : "room"; const nm = u.car_id ? carName(byId(D.cars, u.car_id)) : byId(D.rooms, u.room_id)?.name;
    ev.push({ date: u.due_date, kind, title: `${nm} · ${u.title}`, sub: u.block ? "Not rentable that day" : "Upkeep", pill: ["shop", "Upkeep"], href: "#/inventory", wrench: true });
  }
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}
function upItem(e) {
  const d = parse(e.date);
  return `<li><a class="up" href="${e.href}"><div class="cal-day"><small>${e.date.slice(0, 7) === T().slice(0, 7) || daysBetween(T(), e.date) < 7 ? dow(e.date).toUpperCase() : ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][d.getMonth()]}</small><b>${d.getDate()}</b></div>
    <div style="flex:1;min-width:0"><span class="t">${ic(e.wrench ? "wrench" : e.rent ? "cash" : e.kind === "car" ? "car" : "home", 16)}${esc(e.title)}</span><span class="s">${esc(e.sub)}</span><span class="pill p-${e.pill[0]}">${e.pill[1]}</span></div></a></li>`;
}
function viewOverview() {
  const t = T();
  const cars = D.cars.filter((c) => !c.archived);
  const carsOut = cars.filter((c) => nowFor("car", c.id)).length;
  const rooms = forRentRooms(), taken = rooms.filter((r) => nowFor("room", r.id)).length;
  const unsigned = D.rentals.filter((r) => state(r) === "invited").length + D.drivers.filter((d) => d.status === "invited" && d.token_hash).length;
  const owedTotal = D.rentals.filter((r) => ["signed", "active"].includes(r.status)).reduce((n, r) => n + owed(r), 0);
  const needs = [];
  for (const r of D.rentals.filter((r) => ["signed", "active"].includes(r.status))) { const o = owed(r); if (o > 0) needs.push(`${esc(who(r))} owes ${money(o)} (${esc(itemOf(r).name)})`); }
  for (const r of D.rentals.filter((r) => r.status === "ended" && depositHeld(r) > 0)) needs.push(`${esc(who(r))}’s deposit to return`);
  if (unsigned) needs.push(`${unsigned} link${unsigned > 1 ? "s" : ""} not signed`);
  const alert = needs.length ? `<div class="alert" role="note">${ic("bell")}<b>Needs you:</b>${needs.slice(0, 4).map((n) => `<span>${n}</span>`).join('<span aria-hidden="true">·</span>')}<a class="btn small" href="#/money">Open</a></div>` : "";
  const stat = (n, of, label, icon, bg, fg, href) => `<a class="stat" href="${href}"><span class="ic" style="background:${bg};color:${fg}">${ic(icon, 19)}</span><div><strong>${n}${of !== "" ? `<span> / ${of}</span>` : ""}</strong><small>${label}</small></div></a>`;
  const ev = events(), carEv = ev.filter((e) => e.kind === "car"), roomEv = ev.filter((e) => e.kind === "room");
  const list = ui.comingTab === "cars" ? carEv : ui.comingTab === "rooms" ? roomEv : ev;
  const chip = (k, l, n) => `<button type="button" class="chip" data-tab="${k}" aria-pressed="${ui.comingTab === k}">${l}<span class="n">${n}</span></button>`;
  const coming = `<section class="panel side" style="overflow:hidden"><div class="panel-head" style="padding-bottom:10px"><h2>Coming up</h2><a class="btn ghost" href="#/calendar">${ic("calendar", 16)}Calendar</a></div>
    <div class="chips" style="padding:0 20px 14px">${chip("all", "All", ev.length)}${chip("cars", "Cars", carEv.length)}${chip("rooms", "Rooms", roomEv.length)}</div>
    <ul class="list">${list.slice(0, 14).map(upItem).join("") || `<li class="muted" style="padding:16px 20px;border-top:1px solid var(--line2)">Nothing in the next 60 days.</li>`}</ul></section>`;
  const tiles = cars.map((c) => {
    const r = nowFor("car", c.id), u = upkeepNow("car", c.id), nx = nextFor("car", c.id);
    if (u) return `<a class="tile bg-shop" href="#/inventory"><span class="l">Shop</span><b>${esc(carName(c))}</b><small>${esc(u.title)}</small></a>`;
    if (r) return `<a class="tile bg-out" href="#/rental/${r.id}"><span class="l">Out</span><b>${esc(carName(c))}</b><small>${esc(who(r).split(" ")[0])} · to ${fmt(r.end_date)}</small></a>`;
    return `<a class="tile bg-free" href="#/new/car?car=${c.id}"><span class="l">Free</span><b>${esc(carName(c))}</b><small>${nx ? "till " + fmt(nx.start_date) : "available"}</small></a>`;
  }).join("") || `<p class="muted">No cars yet. <a href="#/inventory">Add one</a>.</p>`;
  const buildings = D.houses.filter((h) => !h.archived).map((h) => {
    const hr = D.rooms.filter((r) => r.house_id === h.id && !r.archived);
    const floors = [...Array(h.floors).keys()].reverse();
    const rows = floors.map((f) => {
      const fr = hr.filter((r) => r.floor === f).slice(0, 6);
      if (!fr.length) return "";
      const wins = fr.map((rm) => {
        if (!rm.for_rent) return `<a class="win bg-private" href="#/inventory"><b>${esc(rm.name)}</b><span>Private</span></a>`;
        const r = nowFor("room", rm.id);
        return r ? `<a class="win bg-taken" href="#/rental/${r.id}"><b>${esc(rm.name)}</b><span>Taken</span></a>` : `<a class="win bg-free" href="#/new/room?room=${rm.id}"><b>${esc(rm.name)}</b><span>Free</span></a>`;
      }).join("") + '<span class="win empty"></span>'.repeat(6 - fr.length);
      return `<div class="floor"><span>${floorShort(f)}</span>${wins}</div>`;
    }).join("");
    const fr = hr.filter((r) => r.for_rent).length, tk = hr.filter((r) => r.for_rent && nowFor("room", r.id)).length;
    return `<div class="building"><div class="roof"><div><b>${esc(h.name)}</b><small>${h.floors} floors · ${fr} for rent · ${tk} taken</small></div></div><div class="body">${rows || '<p class="muted" style="padding:10px">No rooms yet.</p>'}</div></div>`;
  }).join("") || `<p class="muted">No houses yet. <a href="#/inventory">Add one</a>.</p>`;
  const lg = [["var(--out)", "Out"], ["var(--free)", "Free"], ["var(--taken)", "Taken"], ["var(--shop)", "In the shop"], ["var(--private)", "Private"]].map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("");
  shell("overview", `<div><p class="kicker">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p><h1 class="serif" style="font-weight:500;font-size:40px;letter-spacing:-.045em;margin-top:4px">${hello()}</h1></div>
    ${alert}
    <div class="stats">${stat(carsOut, cars.length, "Cars out", "car", "#e6edf1", "#35566a", "#/calendar")}${stat(taken, rooms.length, "Rooms taken", "home", "#f3e6e2", "#6b3a35", "#/calendar")}${stat(unsigned, "", "Waiting to sign", "file", "#f8e9dc", "#874a34", "#/renters")}${stat(money(owedTotal), "", "Owed to you", "cash", "#e7ece4", "#245348", "#/money")}</div>
    <div class="row">${coming}<section class="panel grow pad stack"><div style="display:flex;justify-content:space-between;align-items:center"><h2 class="h2">Everything right now</h2><a class="btn ghost" href="#/inventory">Inventory</a></div>
      <div class="legend">${lg}</div><h3 class="h3">${ic("car", 15)} Cars</h3><div class="tiles">${tiles}</div><div class="stack hr" style="padding-top:14px;gap:22px">${buildings}</div></section></div>`);
  app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { ui.comingTab = b.dataset.tab; viewOverview(); }));
}
const hello = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };

// ---------- calendar ----------
function viewCalendar(ym) {
  const base = ym && /^\d{4}-\d{2}$/.test(ym) ? parse(ym + "-01") : parse(T().slice(0, 8) + "01");
  const y = base.getFullYear(), m = base.getMonth(), N = new Date(y, m + 1, 0).getDate();
  const first = iso(new Date(y, m, 1)), last = iso(new Date(y, m, N));
  const cols = `grid-template-columns:200px repeat(${N},minmax(0,1fr))`;
  const t = T();
  const head = `<div class="cal-row cal-head" style="${cols}"><div></div>${[...Array(N)].map((_, i) => { const d = iso(new Date(y, m, i + 1)); return `<div class="d ${d === t ? "today" : ""}"><small style="display:block;font-size:10px;font-weight:700">${dow(d)[0]}</small><b>${i + 1}</b></div>`; }).join("")}</div>`;
  const cells = () => [...Array(N)].map((_, i) => { const d = iso(new Date(y, m, i + 1)); const wk = [0, 6].includes(parse(d).getDay()); return `<div class="cell ${d === t ? "today" : wk ? "wk" : ""}" style="grid-column:${i + 2}"></div>`; }).join("");
  const barsFor = (list, kind) => list.filter((r) => r.status !== "cancelled" && r.status !== "ended" && state(r) !== "expired" && r.start_date <= last && r.end_date >= first).map((r) => {
    const s = r.start_date < first ? 1 : parse(r.start_date).getDate(), e = r.end_date > last ? N : parse(r.end_date).getDate();
    const pend = state(r) === "invited";
    return `<a class="bar ${pend ? "pending" : ""}" href="#/rental/${r.id}" style="grid-column:${s + 1}/${e + 2};${pend ? "" : `background:var(--${kind === "car" ? "out" : "taken"})`}" title="${esc(who(r))}">${esc(pend ? (who(r) === "Not signed yet" ? "Link sent" : who(r)) + " · not signed" : who(r) + " · to " + fmt(r.end_date))}</a>`;
  }).join("");
  const shop = (kind, id) => D.upkeep.filter((u) => !u.done_at && u.block && u.due_date && u.due_date >= first && u.due_date <= last && (kind === "car" ? u.car_id === id : u.room_id === id)).map((u) => { const d = parse(u.due_date).getDate(); return `<a class="bar" href="#/inventory" style="grid-column:${d + 1}/${d + 2};background:var(--shop)" title="${esc(u.title)}">${esc(u.title)}</a>`; }).join("");
  const line = (name, sub, icon, bars, indent) => `<div class="cal-row" style="${cols}"><div class="name" style="${indent ? "padding-left:30px" : ""}">${ic(icon, 16)}<span style="min-width:0"><b>${esc(name)}</b>${sub ? `<small class="muted" style="display:block;font-size:11px">${esc(sub)}</small>` : ""}</span></div>${cells()}${bars}</div>`;
  let rows = `<div class="cal-group">Cars · ${D.cars.filter((c) => !c.archived).length}</div>` + D.cars.filter((c) => !c.archived).map((c) => line(carName(c), c.plate, "car", barsFor(rentalsFor("car", c.id), "car") + shop("car", c.id))).join("");
  let freeRooms = 0;
  for (const h of D.houses.filter((h) => !h.archived)) {
    const hr = forRentRooms().filter((r) => r.house_id === h.id);
    const booked = hr.filter((r) => rentalsFor("room", r.id).some((x) => x.status !== "cancelled" && x.status !== "ended" && x.start_date <= last && x.end_date >= first) || D.upkeep.some((u) => u.room_id === r.id && !u.done_at && u.due_date >= first && u.due_date <= last));
    freeRooms += hr.length - booked.length;
    rows += `<div class="cal-group">${esc(h.name)} · ${h.floors} floors<span style="margin-left:auto;font-weight:600;text-transform:none;letter-spacing:0;color:var(--quiet)">${booked.length} of ${hr.length} rooms booked this month</span></div>`;
    for (const f of [...new Set(booked.map((r) => r.floor))].sort((a, b) => a - b)) {
      rows += `<div class="cal-floor">${floorName(f)}</div>` + booked.filter((r) => r.floor === f).map((r) => line(r.name, "", "home", barsFor(rentalsFor("room", r.id), "room") + shop("room", r.id), true)).join("");
    }
  }
  const prev = iso(new Date(y, m - 1, 1)).slice(0, 7), next = iso(new Date(y, m + 1, 1)).slice(0, 7);
  shell("calendar", `${titleBar("Calendar", "The whole month for every car and room.")}
    <section class="panel" style="overflow:hidden"><div class="panel-head"><div class="chips"><a class="btn icon-only" href="#/calendar/${prev}" aria-label="Previous month">${ic("left")}</a><a class="btn" href="#/calendar">This month</a><a class="btn icon-only" href="#/calendar/${next}" aria-label="Next month">${ic("right")}</a></div><b class="serif" style="font-size:24px">${monthName(base)}</b><span class="muted">Click a bar to open it</span></div>
    <div class="tw"><div class="calgrid">${head}${rows}<p style="padding:12px 14px;color:#24583b;font-weight:600;font-size:13px">${ic("check", 15)} ${freeRooms} room${freeRooms === 1 ? "" : "s"} free all month.</p></div></div>
    <div class="legend" style="padding:12px 16px;border-top:1px solid var(--line)"><span><i style="background:var(--out)"></i>Car rented</span><span><i style="background:var(--taken)"></i>Room rented</span><span><i style="background:#fffaf3;border:1.5px dashed var(--pending)"></i>Link sent, not signed</span><span><i style="background:var(--shop)"></i>In the shop</span></div></section>`);
}

// ---------- renters ----------
function personRentals(p) { return D.rentals.filter((r) => r.person_id === p.id).sort((a, b) => b.start_date.localeCompare(a.start_date)); }
function viewRenters(selId) {
  const q = ui.renterQuery.toLowerCase();
  const rows = D.people.map((p) => ({ p, rs: personRentals(p) })).filter(({ p, rs }) => {
    const latest = rs[0]; if (!latest) return false;
    if (ui.renterFilter !== "all" && latest.kind !== ui.renterFilter) return false;
    if (!q) return true;
    const hay = [p.full_name, p.phone, p.email, ...rs.map((r) => itemOf(r).name + " " + itemOf(r).sub)].join(" ").toLowerCase();
    return hay.includes(q);
  }).sort((a, b) => b.rs[0].start_date.localeCompare(a.rs[0].start_date));
  const unsignedRows = D.rentals.filter((r) => state(r) === "invited" && !r.person_id && (ui.renterFilter === "all" || r.kind === ui.renterFilter) && (!q || itemOf(r).name.toLowerCase().includes(q)));
  const sel = byId(D.people, selId) || rows[0]?.p;
  const count = (k) => D.people.filter((p) => { const r = personRentals(p)[0]; return r && (k === "all" || r.kind === k); }).length;
  const chip = (k, l) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${ui.renterFilter === k}">${l}<span class="n">${count(k)}</span></button>`;
  const trs = rows.map(({ p, rs }) => { const r = rs[0], it = itemOf(r); return `<tr class="click ${sel?.id === p.id ? "sel" : ""}" data-p="${p.id}"><th scope="row"><div class="item"><span class="avatar">${initials(p.full_name)}</span><span><b>${esc(p.full_name)}</b><small>${esc(p.phone)}</small></span></div></th><td><div class="item">${ic(it.icon, 17)}<span><b style="font-weight:600">${esc(it.name)}</b><small>${fmtRange(r.start_date, r.end_date)}</small></span></div></td><td>${statePill(r)}</td></tr>`; }).join("")
    + unsignedRows.map((r) => `<tr class="click" data-r="${r.id}"><th scope="row"><div class="item"><span class="avatar">?</span><span><b>Link sent</b><small>Not signed yet</small></span></div></th><td><div class="item">${ic(itemOf(r).icon, 17)}<span><b style="font-weight:600">${esc(itemOf(r).name)}</b><small>${fmtRange(r.start_date, r.end_date)}</small></span></div></td><td>${statePill(r)}</td></tr>`).join("");
  shell("renters", `${titleBar("Find a renter", "Anyone who has rented a car or a room. Click a name to see their details.")}
    <div class="panel pad stack"><label style="position:relative;display:flex;align-items:center"><span style="position:absolute;left:14px;color:var(--quiet);display:flex">${ic("search", 20)}</span><input id="q" type="search" aria-label="Search renters" placeholder="Type a name, phone number, plate or room" value="${esc(ui.renterQuery)}" style="min-height:52px;padding-left:46px;font-size:17px"></label>
      <div class="chips">${chip("all", "Everyone")}${chip("car", "Car renters")}${chip("room", "Room tenants")}</div></div>
    <div class="row"><section class="panel grow" style="overflow:hidden"><div class="tw"><table class="t"><thead><tr><th scope="col" style="width:38%">Person</th><th scope="col" style="width:40%">Latest rental</th><th scope="col">Status</th></tr></thead><tbody>${trs || `<tr><td colspan="3" class="muted">No renters yet.</td></tr>`}</tbody></table></div></section>
    ${sel ? personPanel(sel) : ""}</div>`);
  const qi = app.querySelector("#q"); qi.oninput = () => { ui.renterQuery = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { viewRenters(selId); const n = app.querySelector("#q"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  app.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { ui.renterFilter = b.dataset.f; viewRenters(); }));
  app.querySelectorAll("tr[data-p]").forEach((tr) => (tr.onclick = () => (location.hash = `#/renters/${tr.dataset.p}`)));
  app.querySelectorAll("tr[data-r]").forEach((tr) => (tr.onclick = () => (location.hash = `#/rental/${tr.dataset.r}`)));
  if (sel) wirePerson(sel, () => viewRenters(sel.id));
  loadDocs();
}
function personPanel(p) {
  const rs = personRentals(p), cur = rs.find((r) => ["signed", "active"].includes(r.status)) || rs[0];
  const docs = D.documents.filter((d) => d.person_id === p.id && !d.driver_id);
  const a = age(p.dob);
  return `<aside class="panel side pad stack" aria-label="${esc(p.full_name)}">
    <div style="display:flex;align-items:center;gap:14px"><span class="avatar" style="width:52px;height:52px;font-size:17px">${initials(p.full_name)}</span><div><h2 class="h2" style="font-size:27px">${esc(p.full_name)}</h2><p class="muted">${cur?.kind === "room" ? "Room tenant" : "Car renter"} · ${rs.length} rental${rs.length > 1 ? "s" : ""}</p></div></div>
    ${tagsBox(p)}
    <div class="stack" style="gap:6px;font-size:14px">${p.phone ? `<a href="tel:${esc(p.phone)}" style="display:flex;gap:8px;color:var(--ink)">${ic("phone", 16)}${esc(p.phone)}</a>` : ""}${p.email ? `<a href="mailto:${esc(p.email)}" style="display:flex;gap:8px;color:var(--ink)">${ic("mail", 16)}${esc(p.email)}</a>` : ""}<span style="display:flex;gap:8px">${ic("user", 16)}${a != null ? "Age " + a : ""}${p.license_exp ? " · License exp. " + fmt(p.license_exp, true) : ""}</span></div>
    ${docs.length ? `<div><h3 class="h3" style="margin-bottom:8px">Documents</h3><div class="docs">${docs.map(docTile).join("")}</div></div>` : ""}
    <div><h3 class="h3">Rentals</h3><ul class="list">${rs.map((r) => `<li><a href="#/rental/${r.id}" style="display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid var(--line2);color:var(--ink);text-decoration:none"><span><b style="font-size:14px">${esc(itemOf(r).full)}</b><small class="muted" style="display:block">${fmtRange(r.start_date, r.end_date)}</small></span>${statePill(r)}</a></li>`).join("")}</ul></div>
    ${cur ? `<a class="btn primary" href="#/rental/${cur.id}">Open ${["signed", "active"].includes(cur.status) ? "current" : "latest"} rental</a>` : ""}</aside>`;
}
function tagsBox(p) {
  return `<div class="stack" style="gap:8px"><div class="chips">${(p.tags || []).map((t, i) => `<span class="pill ${/not|don|bad|late/i.test(t) ? "p-overdue" : "p-paid"}" style="padding-right:4px">${esc(t)}<button type="button" class="btn ghost" data-untag="${i}" aria-label="Remove ${esc(t)}" style="min-height:20px;padding:0 4px">${ic("x", 12)}</button></span>`).join("")}<button type="button" class="btn ghost small" data-tag>${ic("plus", 14)}Note</button></div>
    ${p.private_note ? `<p class="box" style="padding:10px 12px">${esc(p.private_note)}</p>` : ""}</div>`;
}
function wirePerson(p, refresh) {
  app.querySelector("[data-tag]")?.addEventListener("click", () => {
    const d = dialog(`Notes about ${esc(p.full_name.split(" ")[0])}`, `<label class="f">Add a label <small>e.g. Great renter, Pays on time, Do not rent again</small><input name="tag" list="tagsug"><datalist id="tagsug"><option>Great renter</option><option>Pays on time</option><option>Quiet</option><option>Late payer</option><option>Do not rent again</option></datalist></label>
      <label class="f">Private note <small>Only you see this</small><textarea name="note" rows="3">${esc(p.private_note)}</textarea></label>`);
    onSubmit(d, async (fd) => { const tag = fd.get("tag").trim(); const tags = tag ? [...new Set([...(p.tags || []), tag])] : p.tags; must(await sb.from("people").update({ tags, private_note: fd.get("note").trim() }).eq("id", p.id)); await load(); d.close(); refresh(); });
  });
  app.querySelectorAll("[data-untag]").forEach((b) => (b.onclick = async () => { const tags = p.tags.filter((_, i) => i !== Number(b.dataset.untag)); must(await sb.from("people").update({ tags }).eq("id", p.id)); await load(); refresh(); }));
}
const DOC_LABEL = { license_front: "License · front", license_back: "License · back", insurance: "Insurance", id_front: "ID · front", id_back: "ID · back" };
const docTile = (d) => `<a class="doc" href="#" data-doc="${esc(d.path)}" aria-label="Open ${DOC_LABEL[d.kind]}"><div class="img" data-img="${esc(d.path)}">${DOC_LABEL[d.kind]}</div><div class="cap">${DOC_LABEL[d.kind]}${ic("download", 16)}</div></a>`;
async function loadDocs() {
  const els = [...app.querySelectorAll("[data-img]")]; if (!els.length) return;
  const paths = [...new Set(els.map((e) => e.dataset.img))];
  const { data } = await sb.storage.from("documents").createSignedUrls(paths, 600);
  const map = Object.fromEntries((data || []).map((x) => [x.path, x.signedUrl]));
  for (const e of els) if (map[e.dataset.img] && !/\.pdf$/.test(e.dataset.img)) e.innerHTML = `<img src="${map[e.dataset.img]}" alt="">`;
  app.querySelectorAll("[data-doc]").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); if (map[a.dataset.doc]) window.open(map[a.dataset.doc], "_blank", "noopener"); }));
  for (const s of app.querySelectorAll("[data-sig]")) { const { data: u } = await sb.storage.from("documents").createSignedUrl(s.dataset.sig, 600); if (u) s.src = u.signedUrl; }
}

// ---------- rental record ----------
function viewRental(id) {
  const r = byId(D.rentals, id); if (!r) return shell("renters", `<p>That rental wasn’t found. <a href="#/renters">Back</a></p>`);
  const it = itemOf(r), p = personOf(r), st = state(r);
  const sched = schedule(r, D.payments), drivers = D.drivers.filter((d) => d.rental_id === r.id && d.status !== "removed");
  const docs = D.documents.filter((d) => d.rental_id === r.id && !d.driver_id);
  const pays = D.payments.filter((x) => x.rental_id === r.id);
  const held = depositHeld(r);
  const kv = (rows) => `<dl class="kv">${rows.filter((x) => x[1]).map(([k, v, full]) => `<div class="${full ? "full" : ""}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const card = (title, icon, body) => `<section class="panel pad stack"><h2 class="h2">${ic(icon, 22)}${title}</h2>${body}</section>`;
  let left = "", right = "";
  if (st === "invited" || st === "expired") {
    left += card("Customer link", "copy", `<p>${st === "expired" ? "This link has expired. Make a new one and send it again." : "Send this link to the customer. It works once and expires in 7 days."}</p>
      <div class="chips"><button class="btn primary" data-newlink>${ic("copy", 17)}${st === "expired" ? "Make a new link" : "Copy a fresh link"}</button></div><p class="muted">For safety the link isn’t stored; making a fresh one replaces the old one.</p>`);
  }
  if (p) left += card(r.kind === "car" ? "Driver" : "Tenant", "user", kv([["Full name", p.full_name], ["Date of birth", p.dob ? `${fmt(p.dob, true)} · age ${age(p.dob)}` : ""], ["Phone", p.phone], ["Email", p.email], ["Home address", p.address, 1],
      ...(r.kind === "car" ? [["License", [p.license_number, p.license_state, p.license_exp && "exp. " + fmt(p.license_exp, true)].filter(Boolean).join(" · "), 1], ["Insurance", [p.insurer, p.policy_no, p.insurance_valid_to && "valid to " + fmt(p.insurance_valid_to, true)].filter(Boolean).join(" · "), 1]]
        : [["People staying", r.stay?.people], ["Arrival", r.stay?.arrival], ["Other adults", r.stay?.others, 1], ["Pets", r.stay?.pets], ["Car plate", r.stay?.plate], ["Employer or school", r.stay?.employer, 1]]),
      ["Emergency contact", [p.emergency_name, p.emergency_relation && `(${p.emergency_relation})`, p.emergency_phone].filter(Boolean).join(" "), 1]]) + `<a href="#/renters/${p.id}" style="font-size:14px;font-weight:700">All rentals by ${esc(p.full_name.split(" ")[0])}</a>`);
  if (r.kind === "car" && r.status !== "invited") left += card("Other drivers", "users", (drivers.map((d) => `<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:10px"><span class="avatar">${initials(d.full_name)}</span><div style="flex:1"><b style="display:block;font-size:14px">${esc(d.full_name)}</b><small class="muted">${d.status === "signed" ? `License on file · signed ${fmt(d.signed_at?.slice(0, 10))}` : esc(d.phone || "Not signed yet")}</small></div>${d.status === "signed" ? '<span class="pill p-paid">Approved</span>' : `<button class="btn small" data-dlink="${d.id}">${ic("copy", 15)}Copy link</button>`}</div>`).join("") || '<p class="muted">No extra drivers.</p>') + `<button class="btn" data-adddriver style="align-self:flex-start">${ic("plus")}Add a driver</button>`);
  const ddocs = D.documents.filter((d) => d.rental_id === r.id && d.driver_id);
  if (docs.length || ddocs.length) left += card("Documents", "idcard", `<div class="docs">${docs.map(docTile).join("")}</div>${ddocs.length ? `<h3 class="h3">Extra drivers</h3><div class="docs">${ddocs.map(docTile).join("")}</div>` : ""}<p class="muted">Kept 7 years, then deleted automatically.</p>`);

  const due = r.start_date.slice(8, 10).replace(/^0/, "");
  right += card("Rent · monthly", "cash", `<p class="muted" style="font-size:14px">${money(r.monthly_rent)} a month, due on the ${due}${["", "st", "nd", "rd"][due % 10 > 3 || [11, 12, 13].includes(+due) ? 0 : due % 10] || "th"}${r.reminders ? " · email reminder 3 days before" : ""}</p>
    ${sched.map((s) => { const late = !s.full && s.due < T(); const k = s.full ? ["paid", "Paid"] : late ? ["overdue", "Overdue"] : s.due <= addDays(T(), 31) ? ["due", "Upcoming"] : ["later", "Later"];
      return `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line2)"><div style="flex:1"><b style="display:block;font-size:15px">${monthName(parse(s.period)).split(" ")[0]} rent · ${money(r.monthly_rent)}</b><small class="muted">${s.full ? `Paid ${fmt(s.paid.at(-1).paid_on)}${s.paid.at(-1).method ? " · " + esc(s.paid.at(-1).method) : ""}` : s.total ? `Part paid ${money(s.total)} · due ${fmt(s.due)}` : `Due ${fmt(s.due, true)}`}</small></div><span class="pill p-${k[0]}">${k[1]}</span>${s.full || !["signed", "active"].includes(r.status) ? "" : `<button class="btn small" data-pay="${s.period}">Mark paid</button>`}</div>`; }).join("")}
    <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line2)"><div style="flex:1"><b style="display:block;font-size:15px">Deposit · ${money(r.deposit)}</b><small class="muted">${held > 0 ? `Held ${money(held)} · returned when the keys are back` : pays.some((x) => x.kind === "deposit_return") ? "Returned" : "Not received yet"}</small></div>${held > 0 ? '<span class="pill p-held">Held</span>' : ""}${!pays.some((x) => x.kind === "deposit") && ["signed", "active"].includes(r.status) ? `<button class="btn small" data-deposit>Mark received</button>` : ""}</div>
    ${pays.filter((x) => x.kind === "charge").map((x) => `<div class="muted" style="padding:6px 0;border-top:1px solid var(--line2)">Charge · ${money(x.amount)} · ${esc(x.note)} · ${fmt(x.paid_on)}</div>`).join("")}
    ${["signed", "active", "ended"].includes(r.status) ? `<div class="chips"><button class="btn ghost" data-pay="">${ic("plus", 16)}Record a payment</button><button class="btn ghost" data-charge>${ic("plus", 16)}Add a charge</button></div>` : ""}`);
  if (["signed", "active", "ended"].includes(r.status)) right += card("Keys", "key", `<div class="f2"><div class="box">${r.keys_given_at ? `<b>${ic("check", 16)} Keys given · ${fmt(r.keys_given_at.slice(0, 10))}</b>` : `<b>Keys not given yet</b><div style="margin-top:8px"><button class="btn small" data-keysgiven>Mark keys given</button></div>`}</div>
    <div class="box">${r.keys_back_at ? `<b>${ic("check", 16)} Keys back · ${fmt(r.keys_back_at.slice(0, 10))}</b>` : `<b>Keys back · due ${fmt(r.end_date)}</b><div style="margin-top:8px"><button class="btn small" data-keysback>${r.kind === "car" ? "Mark keys back" : "Check out"}</button></div>`}</div></div>`);
  if (r.signed_at) right += card("Signed agreement", "file", `<div class="box">${kv([[r.kind === "car" ? "Car" : "Room", `${it.full} · ${it.sub}`, 1], ["Start", fmt(r.start_date, true)], ["End", `${fmt(r.end_date, true)} · ${r.months} month${r.months > 1 ? "s" : ""}`]])}</div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><img class="sig" data-sig="${esc(r.signature_path)}" alt="Signature of ${esc(p?.full_name)}"><div style="border-top:1px solid var(--ink);width:220px;padding-top:4px;font-size:13px">${esc(p?.full_name)}</div></div><small class="muted">Signed ${new Date(r.signed_at).toLocaleString()}</small></div>
    <a class="btn" href="#/print/${r.id}" style="align-self:flex-start">${ic("print", 17)}Print or save PDF</a>`);
  else right += card("Agreement", "file", `<div class="terms">${esc(r.agreement_text)}</div>${r.house_rules ? `<div class="box" style="white-space:pre-line"><b>House rules</b>\n${esc(r.house_rules)}</div>` : ""}`);
  if (p) right += `<section class="panel pad stack"><h2 class="h2">${ic("edit", 22)}Notes about ${esc(p.full_name.split(" ")[0])}</h2>${tagsBox(p)}</section>`;

  const actions = [];
  if (["invited", "signed"].includes(r.status) || state(r) === "expired") actions.push(`<button class="btn ghost danger" data-cancel>Cancel rental</button>`);
  if (["signed", "active"].includes(r.status)) actions.push(`<button class="btn" data-early>End early</button>`, `<button class="btn" data-extend>${ic("calendar", 17)}Add months</button>`, `<button class="btn primary" data-keysback>${ic("key", 17)}${r.kind === "car" ? "Keys back" : "Check out"}</button>`);
  shell("renters", `<nav aria-label="Breadcrumb" class="muted" style="font-size:14px"><a href="#/renters">Renters</a>${p ? ` / <a href="#/renters/${p.id}">${esc(p.full_name)}</a>` : ""} / ${esc(it.name)}</nav>
    <div class="title"><div><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><h1>${esc(it.full)}</h1>${statePill(r)}</div><p>${esc(it.sub)} · ${fmtRange(r.start_date, r.end_date)} · ${r.months} month${r.months > 1 ? "s" : ""}</p></div><div class="chips">${actions.join("")}</div></div>
    <div class="row"><div class="grow stack" style="flex:1 1 440px;gap:20px">${left || card("Waiting for the customer", "clock", "<p>Details and documents show here once they sign.</p>")}</div><div class="grow stack" style="flex:1 1 440px;gap:20px">${right}</div></div>`);
  wireRental(r);
  if (p) wirePerson(p, () => viewRental(r.id));
  loadDocs();
}

async function freshLink(table, id) {
  const tok = newToken();
  must(await sb.from(table).update({ token_hash: await sha256(tok), token_expires: new Date(Date.now() + 7 * 86400000).toISOString() }).eq("id", id));
  return signUrl(tok);
}
function shareDialog(url, title, phone, email, kind) {
  const text = `Hi! Here’s your Good Karma ${kind} link. Fill in your details and sign: ${url}`;
  const d = dialog(title, `<p>Send this to the customer. It works once and expires in 7 days.</p><label class="f">Link<input readonly value="${esc(url)}" id="linkfield"></label>`,
    `<a class="btn" href="sms:${esc(phone || "")}?&body=${encodeURIComponent(text)}">${ic("phone", 17)}Text it</a><a class="btn" href="mailto:${esc(email || "")}?subject=${encodeURIComponent("Your Good Karma rental")}&body=${encodeURIComponent(text)}">${ic("mail", 17)}Email it</a><button type="button" class="btn primary" data-copy>${ic("copy", 17)}Copy link</button>`);
  d.querySelector("[data-copy]").onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Link copied."); } catch { d.querySelector("#linkfield").select(); document.execCommand("copy"); toast("Link copied."); } };
}
function wireRental(r) {
  const $ = (s) => app.querySelector(s), all = (s) => app.querySelectorAll(s);
  const reload = async () => { await load(); viewRental(r.id); };
  $("[data-newlink]")?.addEventListener("click", async () => { const url = await freshLink("rentals", r.id); await load(); viewRental(r.id); shareDialog(url, "Customer link", personOf(r)?.phone, personOf(r)?.email, r.kind); });
  all("[data-dlink]").forEach((b) => (b.onclick = async () => { const d = byId(D.drivers, b.dataset.dlink); const url = await freshLink("rental_drivers", d.id); shareDialog(url, `Link for ${esc(d.full_name)}`, d.phone, "", "extra driver"); }));
  $("[data-adddriver]")?.addEventListener("click", () => {
    const d = dialog("Add a driver", `<label class="f">Full name<input name="n" required></label><label class="f">Phone<input name="ph" type="tel"></label><p class="muted">They get their own link to add their license and sign.</p>`);
    onSubmit(d, async (fd) => { if (!fd.get("n").trim()) throw new Error("Enter a name."); const row = must(await sb.from("rental_drivers").insert({ rental_id: r.id, full_name: fd.get("n").trim(), phone: fd.get("ph").trim() }).select().single()); const url = await freshLink("rental_drivers", row.id); await load(); viewRental(r.id); shareDialog(url, `Link for ${esc(row.full_name)}`, row.phone, "", "extra driver"); });
  });
  all("[data-pay]").forEach((b) => (b.onclick = () => payDialog(r, b.dataset.pay, reload)));
  $("[data-deposit]")?.addEventListener("click", () => payDialog(r, null, reload, "deposit"));
  $("[data-charge]")?.addEventListener("click", () => {
    const d = dialog("Add a charge", `<div class="f2"><label class="f">Amount<input name="a" inputmode="decimal" required></label><label class="f">Date<input name="dt" type="date" value="${T()}"></label></div><label class="f">What for<input name="n" placeholder="Tolls, late return…" required></label>`);
    onSubmit(d, async (fd) => { must(await sb.from("payments").insert({ rental_id: r.id, kind: "charge", amount: num(fd.get("a")), paid_on: fd.get("dt"), note: fd.get("n") })); d.close(); toast("Charge added."); reload(); });
  });
  $("[data-keysgiven]")?.addEventListener("click", async () => { must(await sb.from("rentals").update({ keys_given_at: new Date().toISOString(), status: "active" }).eq("id", r.id)); toast("Keys given — rental is active."); reload(); });
  all("[data-keysback]").forEach((b) => (b.onclick = () => keysBack(r, reload)));
  $("[data-extend]")?.addEventListener("click", () => extendDialog(r, reload));
  $("[data-early]")?.addEventListener("click", () => endEarly(r, reload));
  $("[data-cancel]")?.addEventListener("click", () => {
    const d = dialog("Cancel this rental", `<p class="box">${esc(itemOf(r).full)} · ${esc(who(r))}<br>${fmtRange(r.start_date, r.end_date)}</p>
      <div class="stack" style="gap:8px">${["Customer cancelled", "No-show — never picked up", "I cancelled it"].map((x, i) => `<label class="check"><input type="radio" name="why" value="${x}" ${i ? "" : "checked"}>${x}</label>`).join("")}</div>
      <p class="muted">The link stops working and the ${r.kind} shows as free again. Record any refund under Money.</p>`, `<button type="button" class="btn" data-close>Keep it</button><button class="btn primary" style="background:#982f2f">Cancel rental</button>`);
    onSubmit(d, async (fd) => { must(await sb.from("rentals").update({ status: "cancelled", token_hash: null, end_reason: fd.get("why") }).eq("id", r.id)); d.close(); toast("Rental cancelled."); reload(); });
  });
}
const num = (v) => { const n = Number(String(v).replace(/[^0-9.]/g, "")); if (!isFinite(n) || n < 0) throw new Error("Enter an amount."); return n; };
function payDialog(r, period, done, kind = "rent") {
  const sched = schedule(r, D.payments).filter((s) => !s.full);
  const opts = kind === "deposit" ? `<option value="deposit">Deposit — ${money(r.deposit)}</option>` : sched.map((s) => `<option value="${s.period}" ${s.period === period ? "selected" : ""}>${monthName(parse(s.period)).split(" ")[0]} rent — ${money(r.monthly_rent - s.total)} due ${fmt(s.due)}</option>`).join("") + `<option value="deposit">Deposit — ${money(r.deposit)}</option>`;
  const first = kind === "deposit" ? r.deposit : (sched.find((s) => s.period === period) || sched[0]) ? r.monthly_rent - (sched.find((s) => s.period === period) || sched[0]).total : r.deposit;
  const d = dialog("Record a payment", `<p class="box"><b>${esc(who(r))} · ${esc(itemOf(r).name)}</b><br>${esc(itemOf(r).sub)}</p>
    <label class="f">What is this payment for?<select name="for">${opts}</select></label>
    <div class="f2"><label class="f">Amount received<input name="a" inputmode="decimal" value="${first ?? ""}" required><small>Less than owed? It’s saved as a part payment.</small></label><label class="f">Date paid<input name="dt" type="date" value="${T()}"></label></div>
    <label class="f">How did they pay?<select name="m">${["Zelle", "Cash", "Venmo", "Card", "Check", "Other"].map((x) => `<option>${x}</option>`).join("")}</select></label>
    <label class="f">Reference or note <small>Optional</small><input name="ref" placeholder="e.g. Zelle #4821"></label>`, `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save payment</button>`);
  onSubmit(d, async (fd) => {
    const f = fd.get("for"), dep = f === "deposit";
    must(await sb.from("payments").insert({ rental_id: r.id, kind: dep ? "deposit" : "rent", period: dep ? null : f, amount: num(fd.get("a")), paid_on: fd.get("dt"), method: fd.get("m"), reference: fd.get("ref") }));
    d.close(); toast("Payment saved."); done();
  });
}
function depositFields(r) {
  const held = depositHeld(r);
  return held > 0 ? `<div class="stack box" style="background:var(--paper);border:1px solid var(--line)"><b>Deposit held · ${money(held)}</b>
    <label class="check"><input type="radio" name="dep" value="all" checked>Return all of it</label><label class="check"><input type="radio" name="dep" value="part">Keep part of it</label><label class="check"><input type="radio" name="dep" value="none">Not now</label>
    <div class="f2"><label class="f">Amount kept<input name="kept" inputmode="decimal" value="0"></label><label class="f">Reason<input name="reason" placeholder="Tolls, cleaning…"></label></div>
    <label class="f">Paid back by<select name="m">${["Zelle", "Cash", "Venmo", "Check", "Other"].map((x) => `<option>${x}</option>`).join("")}</select></label></div>` : `<p class="muted">No deposit is recorded as held.</p>`;
}
async function saveDeposit(r, fd) {
  const held = depositHeld(r); if (held <= 0 || fd.get("dep") === "none") return;
  const kept = fd.get("dep") === "part" ? Math.min(held, num(fd.get("kept") || 0)) : 0;
  if (held - kept > 0) must(await sb.from("payments").insert({ rental_id: r.id, kind: "deposit_return", amount: held - kept, method: fd.get("m"), note: kept ? `Kept ${money(kept)}: ${fd.get("reason") || ""}` : "Returned in full" }));
}
function keysBack(r, done) {
  const room = r.kind === "room";
  const d = dialog(room ? "Check out · keys back" : "Car returned · keys back", `<p class="box"><b>${esc(itemOf(r).full)} · ${esc(who(r))}</b><br>${fmtRange(r.start_date, r.end_date)}</p>
    <label class="toggle"><input type="checkbox" name="k1" checked>${room ? "Room key is back" : "All car keys are back"}</label>${room ? '<label class="toggle"><input type="checkbox" name="k2" checked>House / front-door key is back</label>' : ""}
    <label class="f">Returned on<input type="date" name="dt" value="${T()}"></label>${depositFields(r)}`, `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${room ? "Finish stay" : "Finish rental"}</button>`);
  onSubmit(d, async (fd) => {
    if (!fd.get("k1") || (room && !fd.get("k2"))) throw new Error("Tick the keys once they’re back.");
    await saveDeposit(r, fd);
    must(await sb.from("rentals").update({ keys_back_at: new Date(fd.get("dt") + "T12:00:00").toISOString(), status: "ended", end_reason: "Finished" }).eq("id", r.id));
    d.close(); toast(room ? "Checked out." : "Car is back."); done();
  });
}
function extendDialog(r, done) {
  const d = dialog("Add months", `<p class="box"><b>${esc(itemOf(r).full)} · ${esc(who(r))}</b><br>Now: ${fmtRange(r.start_date, r.end_date)} · ${r.months} months</p>
    <label class="f">Add<select name="n">${[1, 2, 3, 6, 12].map((n) => `<option value="${n}">${n} more month${n > 1 ? "s" : ""}</option>`).join("")}</select></label><p id="clash"></p>`, `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Add months</button>`);
  const check = () => {
    const n = Number(d.querySelector("[name=n]").value), end = endFor(r.start_date, r.months + n);
    const other = D.rentals.find((x) => x.id !== r.id && live(x) && x.kind === r.kind && (r.kind === "car" ? x.car_id === r.car_id : x.room_id === r.room_id) && x.start_date <= end && x.end_date > r.end_date);
    d.querySelector("#clash").outerHTML = other ? `<p id="clash" class="warn-note">${ic("bell")}<span><b>Clashes with ${esc(who(other))}</b> from ${fmt(other.start_date, true)}.</span></p>` : `<p id="clash" class="ok-note">${ic("check")}<span>Free until ${fmt(end, true)}. New end date ${fmt(end, true)}.</span></p>`;
    return other;
  };
  check(); d.querySelector("[name=n]").onchange = check;
  onSubmit(d, async (fd) => { if (check()) throw new Error("Pick fewer months — it clashes with another booking."); const n = Number(fd.get("n")); must(await sb.from("rentals").update({ months: r.months + n, end_date: endFor(r.start_date, r.months + n) }).eq("id", r.id)); d.close(); toast("Months added."); done(); });
}
function endEarly(r, done) {
  const d = dialog("End this rental early", `<p class="box"><b>${esc(itemOf(r).full)} · ${esc(who(r))}</b><br>Booked ${fmtRange(r.start_date, r.end_date)}</p>
    <label class="f">New last day<input type="date" name="last" value="${T()}" min="${r.start_date}" max="${r.end_date}"></label>
    <p class="muted">Rent months after the new last day are removed. If the last month is only partly used, record what you agreed under “Record a payment”. Keys and deposit are handled at check-out.</p>`, `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Set new end date</button>`);
  onSubmit(d, async (fd) => {
    const last = fd.get("last"); if (!last || last < r.start_date || last > r.end_date) throw new Error("Pick a day inside the rental.");
    let months = 1; while (months < r.months && addMonths(r.start_date, months) <= last) months++;
    must(await sb.from("rentals").update({ end_date: last, months }).eq("id", r.id)); d.close(); toast("End date changed."); done();
  });
}

// ---------- new rental ----------
function viewNew(kind, params) {
  const car = kind === "car";
  const cars = D.cars.filter((c) => !c.archived), houses = D.houses.filter((h) => !h.archived);
  const rooms = forRentRooms();
  const pre = params.get(car ? "car" : "room");
  const roomSel = byId(D.rooms, pre) || rooms[0];
  const house = houseOf(roomSel) || houses[0];
  const itemField = car
    ? `<label class="f">Car<select name="item" required>${cars.map((c) => `<option value="${c.id}" ${c.id === pre ? "selected" : ""}>${esc(carFull(c))}${c.plate ? " · " + esc(c.plate) : ""}</option>`).join("")}</select></label>`
    : `<div class="f2"><label class="f">House<select name="house">${houses.map((h) => `<option value="${h.id}" ${h.id === house?.id ? "selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label><label class="f">Floor<select name="floor"></select></label><label class="f">Room<select name="item" required></select></label></div>`;
  const empty = car ? !cars.length : !rooms.length;
  const pick = car ? byId(D.cars, pre) || cars[0] : roomSel;
  shell("overview", `${titleBar("New rental", "Pick what, for how many months, and the rent — then send the link.")}
    ${empty ? `<div class="panel pad"><p>Add a ${car ? "car" : "house and rooms"} in <a href="#/inventory">Inventory</a> first.</p></div>` : `<form class="panel pad form" style="max-width:720px" id="nf" novalidate>
      <div class="f"><span>What are you renting?</span><div class="seg"><a href="#/new/car" ${car ? 'aria-current="page"' : ""}>${ic("car")}A car</a><a href="#/new/room" ${car ? "" : 'aria-current="page"'}>${ic("home")}A room</a></div></div>
      <h2 class="h3 hr" style="padding-top:14px">1. ${car ? "Car" : "Room"} and months</h2>${itemField}
      <div class="f2"><label class="f">Start date<input type="date" name="start" value="${T()}" required></label><label class="f">How long<select name="months">${[1, 2, 3, 4, 5, 6, 9, 12].map((n) => `<option value="${n}">${n} month${n > 1 ? "s" : ""}</option>`).join("")}</select></label><label class="f">Ends<input name="ends" readonly></label></div>
      <p id="free"></p>
      <h2 class="h3 hr" style="padding-top:14px">2. Agreement</h2><p class="muted">Uses your ${car ? "car" : "room"} agreement from Settings${car ? "" : " plus the house rules"}. You can change it for this rental below.</p>
      <details><summary style="cursor:pointer;font-weight:700;font-size:14px">Edit wording for this rental</summary><textarea name="agreement" rows="10" style="margin-top:8px">${esc(car ? D.settings.car_agreement : D.settings.room_agreement)}</textarea></details>
      <h2 class="h3 hr" style="padding-top:14px">3. Monthly rent</h2>
      <div class="f2"><label class="f">Rent per month<input name="rent" inputmode="decimal" value="${pick?.monthly_rent ?? ""}" required><small>Due every month on the start day</small></label><label class="f">Deposit<input name="deposit" inputmode="decimal" value="${pick?.deposit ?? ""}"><small>Returned when the keys are back</small></label></div>
      <label class="toggle"><input type="checkbox" name="rem" checked><span>Email a rent reminder 3 days before each due date<small>Uses the email the customer gives.</small></span></label>
      <p class="err" role="alert"></p>
      <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:14px;border-top:1px solid var(--line)"><a class="btn" href="#/overview">Cancel</a><button class="btn primary">Create customer link</button></div></form>`}`);
  const f = app.querySelector("#nf"); if (!f) return;
  const fillRooms = () => {
    if (car) return;
    const h = byId(D.houses, f.house.value); const hr = rooms.filter((r) => r.house_id === h?.id);
    const floors = [...new Set(hr.map((r) => r.floor))].sort((a, b) => a - b);
    const cur = f.floor.value !== "" ? Number(f.floor.value) : roomSel?.house_id === h?.id ? roomSel.floor : floors[0];
    f.floor.innerHTML = floors.map((x) => `<option value="${x}" ${x === cur ? "selected" : ""}>${floorName(x)}</option>`).join("");
    const fr = hr.filter((r) => r.floor === Number(f.floor.value));
    f.item.innerHTML = fr.map((r) => `<option value="${r.id}" ${r.id === roomSel?.id ? "selected" : ""}>${esc(r.name)}${nowFor("room", r.id) ? " — taken" : " — free"}</option>`).join("");
  };
  const upd = () => {
    const end = f.start.value ? endFor(f.start.value, Number(f.months.value)) : "";
    f.ends.value = end ? fmt(end, true) : "";
    const id = f.item.value;
    const clash = D.rentals.find((x) => live(x) && x.kind === kind && (car ? x.car_id === id : x.room_id === id) && x.start_date <= end && x.end_date >= f.start.value);
    app.querySelector("#free").outerHTML = clash ? `<p id="free" class="warn-note">${ic("bell")}<span>Clashes with ${esc(who(clash))} (${fmtRange(clash.start_date, clash.end_date)}).</span></p>` : `<p id="free" class="ok-note">${ic("check")}<span>Free for the whole period.</span></p>`;
    return clash;
  };
  if (!car) { f.house.onchange = () => { f.floor.value = ""; fillRooms(); upd(); }; f.floor.onchange = () => { const save = f.floor.value; fillRooms(); f.floor.value = save; const fr = rooms.filter((r) => r.house_id === f.house.value && r.floor === Number(save)); f.item.innerHTML = fr.map((r) => `<option value="${r.id}">${esc(r.name)}${nowFor("room", r.id) ? " — taken" : " — free"}</option>`).join(""); upd(); }; fillRooms(); }
  f.item.onchange = () => { const it = car ? byId(D.cars, f.item.value) : byId(D.rooms, f.item.value); if (it?.monthly_rent != null) f.rent.value = it.monthly_rent; if (it?.deposit != null) f.deposit.value = it.deposit; upd(); };
  f.start.onchange = f.months.onchange = upd; upd();
  f.onsubmit = async (e) => {
    e.preventDefault(); const err = f.querySelector(".err"); err.textContent = ""; const btn = f.querySelector(".btn.primary"); btn.disabled = true;
    try {
      if (!f.item.value) throw new Error(`Choose a ${kind}.`);
      if (!f.start.value) throw new Error("Pick a start date.");
      if (upd()) throw new Error("Those dates clash with another booking.");
      const months = Number(f.months.value), tok = newToken();
      const rm = car ? null : byId(D.rooms, f.item.value);
      const row = must(await sb.from("rentals").insert({ kind, car_id: car ? f.item.value : null, room_id: car ? null : f.item.value, start_date: f.start.value, months, end_date: endFor(f.start.value, months), monthly_rent: num(f.rent.value), deposit: f.deposit.value ? num(f.deposit.value) : 0, agreement_text: f.agreement.value, house_rules: rm ? houseOf(rm)?.rules || "" : "", reminders: f.rem.checked, token_hash: await sha256(tok), token_expires: new Date(Date.now() + 7 * 86400000).toISOString() }).select().single());
      await load(); linkReady(row, signUrl(tok));
    } catch (x) { err.textContent = x.message; btn.disabled = false; }
  };
}
function linkReady(r, url) {
  const it = itemOf(r), room = r.kind === "room";
  const text = `Hi! Here’s your Good Karma ${r.kind} link. Fill in your details and sign: ${url}`;
  shell("overview", `<section class="panel pad stack" style="max-width:640px;background:${room ? "#473132" : "var(--dark)"};color:#fff9ee;border:0">
    <span style="width:48px;height:48px;border-radius:12px;background:rgba(255,255,255,.12);display:grid;place-items:center">${ic("check", 24)}</span>
    <h1 class="serif" style="font-weight:500;font-size:38px">Link ready</h1><p style="color:#e5ddd2">${esc(it.full)} · ${esc(it.sub)}<br>${fmtRange(r.start_date, r.end_date)} · ${r.months} month${r.months > 1 ? "s" : ""}</p>
    <p style="color:#e5ddd2">Send it to the ${room ? "tenant" : "driver"}. They fill in their details, add ${room ? "a photo ID" : "their license and insurance"}, and sign with their finger.</p>
    <label class="f" style="color:#e5ddd2">Customer link<input readonly value="${esc(url)}" id="linkfield" style="background:rgba(0,0,0,.2);color:#fff9ee;border-color:rgba(255,255,255,.3)"></label>
    <div class="chips"><button class="btn" data-copy style="background:#f3e3d1;border:0">${ic("copy", 17)}Copy link</button><a class="btn" style="background:transparent;color:#fff9ee;border-color:rgba(255,255,255,.35)" href="sms:?&body=${encodeURIComponent(text)}">${ic("phone", 17)}Text it</a><a class="btn" style="background:transparent;color:#fff9ee;border-color:rgba(255,255,255,.35)" href="mailto:?subject=${encodeURIComponent("Your Good Karma rental")}&body=${encodeURIComponent(text)}">${ic("mail", 17)}Email it</a></div>
    <p style="font-size:13px;color:#d8cfc3;border-top:1px solid rgba(255,255,255,.2);padding-top:12px">Works once and expires in 7 days. Save it now — for safety it can’t be shown again (you can make a fresh one from the rental).</p>
    <div class="chips"><a href="#/rental/${r.id}" style="color:#f3d2b9;font-weight:700">Open the rental</a><a href="#/overview" style="color:#f3d2b9;font-weight:700">Back to overview</a></div></section>`);
  app.querySelector("[data-copy]").onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Link copied."); } catch { app.querySelector("#linkfield").select(); document.execCommand("copy"); toast("Link copied."); } };
}

// ---------- inventory ----------
function viewInventory() {
  const cars = D.cars.filter((c) => !c.archived), arch = D.cars.filter((c) => c.archived);
  const st = (kind, id) => { const u = upkeepNow(kind, id), r = nowFor(kind, id), n = nextFor(kind, id); return u ? `<span class="pill p-shop">In the shop</span>` : r ? `<span class="pill p-${kind === "car" ? "out" : "taken"}">${kind === "car" ? "Out" : "Taken"} · to ${fmt(r.end_date)}</span>` : `<span class="pill p-free">Free${n ? " till " + fmt(n.start_date) : ""}</span>`; };
  const nextUp = (kind, id) => { const u = D.upkeep.filter((x) => !x.done_at && (kind === "car" ? x.car_id === id : x.room_id === id)).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9"))[0]; return u ? `<span class="muted">${ic("wrench", 14)} ${esc(u.title)}${u.due_date ? " · " + fmt(u.due_date) : ""}</span>` : '<span class="muted">—</span>'; };
  const carRows = cars.map((c) => `<tr><td><div class="item"><span class="ic">${ic("car")}</span><span><b>${esc(carFull(c))}</b><small>${esc([c.plate, c.color].filter(Boolean).join(" · "))}</small></span></div></td><td>${money(c.monthly_rent)}/mo</td><td>${st("car", c.id)}</td><td>${nextUp("car", c.id)}</td><td class="r"><button class="btn small" data-editcar="${c.id}">${ic("edit", 15)}Edit</button></td></tr>`).join("");
  const houses = D.houses.filter((h) => !h.archived).map((h) => {
    const hr = D.rooms.filter((r) => r.house_id === h.id && !r.archived);
    const floors = [...Array(h.floors).keys()].map((f) => {
      const fr = hr.filter((r) => r.floor === f);
      const rows = fr.map((rm) => `<tr><td><b>${esc(rm.name)}</b></td><td>${rm.for_rent ? money(rm.monthly_rent) + "/mo" : '<span class="muted">Not rented out</span>'}</td><td>${rm.for_rent ? st("room", rm.id) : '<span class="pill p-private">Private</span>'}</td><td>${nextUp("room", rm.id)}</td><td class="r"><button class="btn small" data-editroom="${rm.id}">${ic("edit", 15)}Edit</button></td></tr>`).join("");
      return `<details ${fr.some((r) => nowFor("room", r.id)) || f === 0 ? "open" : ""}><summary style="cursor:pointer;padding:12px 20px;border-top:1px solid var(--line2);font-size:13px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#5b5145">${floorName(f)} <span style="font-weight:600;text-transform:none;letter-spacing:0;color:var(--quiet)">· ${fr.length} room${fr.length === 1 ? "" : "s"} · ${fr.filter((r) => r.for_rent && !nowFor("room", r.id)).length} free</span></summary>
        ${fr.length ? `<div class="tw"><table class="t"><thead><tr><th style="width:30%">Room</th><th>Rent</th><th>Right now</th><th>Next upkeep</th><th class="r">Edit</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
        <div style="padding:8px 20px 12px"><button class="btn small" data-addroom="${h.id}" data-floor="${f}">${ic("plus", 15)}Add room on this floor</button></div></details>`;
    }).join("");
    return `<div style="border-top:1px solid var(--line)"><div class="panel-head" style="background:#faf6ef"><div class="item"><span class="ic" style="background:#f3e6e2;color:#6b3a35">${ic("home")}</span><span><b style="font-size:17px">${esc(h.name)}</b><small>${esc(h.address || "No address yet")} · ${h.floors} floors · ${hr.length} rooms, ${hr.filter((r) => r.for_rent).length} for rent</small></span></div><button class="btn ghost" data-edithouse="${h.id}">${ic("edit", 16)}Edit house</button></div>${floors}</div>`;
  }).join("");
  const tasks = D.upkeep.filter((u) => !u.done_at).map((u) => { const nm = u.car_id ? carName(byId(D.cars, u.car_id)) : (() => { const r = byId(D.rooms, u.room_id); return r ? `${r.name} · ${houseOf(r)?.name || ""}` : ""; })();
    return `<tr><td><div class="item">${ic(u.car_id ? "car" : "home", 17)}<span><b>${esc(u.title)}</b><small>${esc(nm)}</small></span></div></td><td>${u.due_date ? fmt(u.due_date, true) : "—"}</td><td class="muted">${esc(u.notes || "—")}</td><td class="r"><button class="btn small" data-done="${u.id}">${ic("tick", 15)}Done</button></td></tr>`; }).join("");
  const doneCount = D.upkeep.filter((u) => u.done_at).length;
  shell("inventory", `${titleBar("Inventory", "Your cars, your houses and the rooms in them, plus anything that needs fixing.")}
    <section class="panel" style="overflow:hidden"><div class="panel-head"><h2>${ic("car", 24)}Cars <span class="muted">${cars.length}</span></h2><button class="btn primary" data-editcar="">${ic("plus", 17)}Add car</button></div>
      <div class="tw"><table class="t"><thead><tr><th style="width:34%">Car</th><th>Rent</th><th>Right now</th><th>Next upkeep</th><th class="r">Edit</th></tr></thead><tbody>${carRows || '<tr><td colspan="5" class="muted">No cars yet.</td></tr>'}</tbody></table></div>
      ${arch.length ? `<p class="muted" style="padding:12px 20px;border-top:1px solid var(--line)">${ic("archive", 15)} Archived: ${arch.map((c) => `${esc(carFull(c))} <button class="btn ghost small" data-restore="${c.id}">Restore</button>`).join(" ")}</p>` : ""}</section>
    <section class="panel" style="overflow:hidden"><div class="panel-head"><h2>${ic("home", 24)}Houses &amp; rooms <span class="muted">${forRentRooms().length} rooms for rent</span></h2><button class="btn primary" data-edithouse="">${ic("plus", 17)}Add house</button></div>${houses || '<p class="muted" style="padding:0 20px 20px">No houses yet.</p>'}</section>
    <section class="panel" style="overflow:hidden"><div class="panel-head"><div><h2>${ic("wrench", 24)}Upkeep to do</h2><p class="muted">Repairs and servicing. If “block” is on, the car or room shows as busy that day.</p></div><button class="btn primary" data-task>${ic("plus", 17)}Add task</button></div>
      <div class="tw"><table class="t"><thead><tr><th style="width:40%">Task</th><th>Due</th><th>Notes</th><th class="r">Mark</th></tr></thead><tbody>${tasks || '<tr><td colspan="4" class="muted">Nothing to do.</td></tr>'}</tbody></table></div>${doneCount ? `<p class="muted" style="padding:12px 20px;border-top:1px solid var(--line)">${doneCount} finished task${doneCount > 1 ? "s" : ""}.</p>` : ""}</section>`);
  const reload = async () => { await load(); viewInventory(); };
  app.querySelectorAll("[data-editcar]").forEach((b) => (b.onclick = () => carDialog(byId(D.cars, b.dataset.editcar), reload)));
  app.querySelectorAll("[data-restore]").forEach((b) => (b.onclick = async () => { must(await sb.from("cars").update({ archived: false }).eq("id", b.dataset.restore)); reload(); }));
  app.querySelectorAll("[data-edithouse]").forEach((b) => (b.onclick = () => houseDialog(byId(D.houses, b.dataset.edithouse), reload)));
  app.querySelectorAll("[data-editroom]").forEach((b) => (b.onclick = () => roomDialog(byId(D.rooms, b.dataset.editroom), null, null, reload)));
  app.querySelectorAll("[data-addroom]").forEach((b) => (b.onclick = () => roomDialog(null, b.dataset.addroom, Number(b.dataset.floor), reload)));
  app.querySelector("[data-task]").onclick = () => taskDialog(reload);
  app.querySelectorAll("[data-done]").forEach((b) => (b.onclick = async () => { must(await sb.from("upkeep").update({ done_at: new Date().toISOString() }).eq("id", b.dataset.done)); toast("Marked done."); reload(); }));
}
const val = (fd, k) => (fd.get(k) ?? "").toString().trim();
const optNum = (v) => (v === "" ? null : num(v));
function carDialog(c, done) {
  const d = dialog(c ? "Edit car" : "Add car", `<div class="f2"><label class="f">Year<input name="year" inputmode="numeric" value="${c?.year ?? ""}"></label><label class="f">Make<input name="make" required value="${esc(c?.make)}" placeholder="Toyota"></label><label class="f">Model<input name="model" required value="${esc(c?.model)}" placeholder="Camry"></label></div>
    <div class="f2"><label class="f">Plate<input name="plate" value="${esc(c?.plate)}"></label><label class="f">Color<input name="color" value="${esc(c?.color)}"></label></div>
    <div class="f2"><label class="f">Rent per month<input name="rent" inputmode="decimal" value="${c?.monthly_rent ?? ""}"></label><label class="f">Deposit<input name="deposit" inputmode="decimal" value="${c?.deposit ?? ""}"></label></div>
    <div class="f2"><label class="f">Minimum renter age<input name="min" inputmode="numeric" value="${c?.min_age ?? 21}"><small>The customer form blocks anyone younger.</small></label><label class="f">VIN <small>Optional</small><input name="vin" value="${esc(c?.vin)}"></label></div>`,
    `${c ? `<button type="button" class="btn ghost danger" data-archive style="margin-right:auto">${ic("archive", 16)}Archive car</button>` : ""}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`);
  d.querySelector("[data-archive]")?.addEventListener("click", async () => { if (D.rentals.some((r) => r.car_id === c.id && live(r))) { d.querySelector(".err").textContent = "This car has a current or upcoming rental. Finish or cancel it first."; return; } must(await sb.from("cars").update({ archived: true }).eq("id", c.id)); d.close(); toast("Car archived. History is kept."); done(); });
  onSubmit(d, async (fd) => {
    if (!val(fd, "make") || !val(fd, "model")) throw new Error("Enter the make and model.");
    const row = { year: val(fd, "year") ? Number(val(fd, "year")) : null, make: val(fd, "make"), model: val(fd, "model"), plate: val(fd, "plate"), color: val(fd, "color"), vin: val(fd, "vin"), monthly_rent: optNum(val(fd, "rent")), deposit: optNum(val(fd, "deposit")), min_age: Number(val(fd, "min") || 21) };
    must(c ? await sb.from("cars").update(row).eq("id", c.id) : await sb.from("cars").insert(row)); d.close(); toast("Saved."); done();
  });
}
function houseDialog(h, done) {
  const perFloor = (n) => [...Array(n).keys()].map((f) => `<label class="f">${floorName(f)}<input name="f${f}" inputmode="numeric" value="${h ? D.rooms.filter((r) => r.house_id === h.id && r.floor === f).length : 3}" ${h ? "disabled" : ""}></label>`).join("");
  const d = dialog(h ? "Edit house" : "Add house", `<label class="f">House name<input name="name" required value="${esc(h?.name)}" placeholder="Maple House"></label><label class="f">Address<input name="address" value="${esc(h?.address)}"></label>
    <label class="f">How many floors?<select name="floors">${[1, 2, 3, 4, 5, 6].map((n) => `<option ${n === (h?.floors ?? 3) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    ${h ? "" : `<div class="f"><span>Rooms on each floor</span><div class="f2" id="pf">${perFloor(3)}</div><small style="font-weight:500;color:var(--quiet)">We’ll create the rooms for you to name, price or mark private.</small></div>`}
    <label class="f">House rules <small>Every tenant in this house agrees to these.</small><textarea name="rules" rows="5" placeholder="Quiet hours: …&#10;Guests: …&#10;Smoking: …">${esc(h?.rules)}</textarea></label>`);
  if (!h) d.querySelector("[name=floors]").onchange = (e) => (d.querySelector("#pf").innerHTML = perFloor(Number(e.target.value)));
  onSubmit(d, async (fd) => {
    if (!val(fd, "name")) throw new Error("Enter a house name.");
    const row = { name: val(fd, "name"), address: val(fd, "address"), floors: Number(fd.get("floors")), rules: val(fd, "rules") };
    if (h) must(await sb.from("houses").update(row).eq("id", h.id));
    else {
      const nh = must(await sb.from("houses").insert(row).select().single());
      const rooms = []; for (let f = 0; f < row.floors; f++) { const n = Math.min(12, Number(fd.get("f" + f) || 0)); for (let i = 1; i <= n; i++) rooms.push({ house_id: nh.id, floor: f, name: `Room ${f === 0 ? "G" : f}${String.fromCharCode(64 + i)}`, sort: i }); }
      if (rooms.length) must(await sb.from("rooms").insert(rooms));
    }
    d.close(); toast("Saved."); done();
  });
}
function roomDialog(rm, houseId, floor, done) {
  const h = byId(D.houses, rm?.house_id || houseId);
  const d = dialog(rm ? "Edit room" : "Add room", `<p class="muted">${esc(h?.name)} · ${floorName(rm?.floor ?? floor)}</p><label class="f">Room name<input name="name" required value="${esc(rm?.name)}"></label>
    <label class="toggle"><input type="checkbox" name="fr" ${rm?.for_rent === false ? "" : "checked"}><span>Rent this room out<small>Turn off for a room he keeps for himself.</small></span></label>
    <div class="f2"><label class="f">Rent per month<input name="rent" inputmode="decimal" value="${rm?.monthly_rent ?? ""}"></label><label class="f">Deposit<input name="deposit" inputmode="decimal" value="${rm?.deposit ?? ""}"></label></div>
    <div class="f2"><label class="f">Sleeps<input name="sleeps" inputmode="numeric" value="${rm?.sleeps ?? ""}"></label><label class="f">Minimum tenant age<input name="min" inputmode="numeric" value="${rm?.min_age ?? 18}"></label></div>`,
    `${rm ? `<button type="button" class="btn ghost danger" data-archive style="margin-right:auto">${ic("archive", 16)}Remove room</button>` : ""}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`);
  d.querySelector("[data-archive]")?.addEventListener("click", async () => { if (D.rentals.some((r) => r.room_id === rm.id && live(r))) { d.querySelector(".err").textContent = "This room has a current or upcoming rental."; return; } must(await sb.from("rooms").update({ archived: true }).eq("id", rm.id)); d.close(); done(); });
  onSubmit(d, async (fd) => {
    if (!val(fd, "name")) throw new Error("Enter a room name.");
    const row = { name: val(fd, "name"), for_rent: !!fd.get("fr"), monthly_rent: optNum(val(fd, "rent")), deposit: optNum(val(fd, "deposit")), sleeps: val(fd, "sleeps") ? Number(val(fd, "sleeps")) : null, min_age: Number(val(fd, "min") || 18) };
    must(rm ? await sb.from("rooms").update(row).eq("id", rm.id) : await sb.from("rooms").insert({ ...row, house_id: houseId, floor, sort: 99 })); d.close(); toast("Saved."); done();
  });
}
function taskDialog(done) {
  const opts = D.cars.filter((c) => !c.archived).map((c) => `<option value="car:${c.id}">${esc(carFull(c))}</option>`).join("") + D.houses.filter((h) => !h.archived).map((h) => `<optgroup label="${esc(h.name)}">${D.rooms.filter((r) => r.house_id === h.id && !r.archived).map((r) => `<option value="room:${r.id}">${esc(r.name)} · ${floorName(r.floor)}</option>`).join("")}</optgroup>`).join("");
  const d = dialog("Add upkeep task", `<label class="f">For<select name="for">${opts}</select></label><label class="f">Task<input name="title" required placeholder="Oil change"></label>
    <div class="f2"><label class="f">Date<input type="date" name="dt" value="${T()}"></label><label class="f">Cost <small>Optional</small><input name="cost" inputmode="decimal"></label></div>
    <label class="toggle"><input type="checkbox" name="block" checked><span>Block bookings that day</span></label><label class="f">Notes<textarea name="notes" rows="2"></textarea></label>`);
  onSubmit(d, async (fd) => {
    const [k, id] = String(fd.get("for")).split(":"); if (!id) throw new Error("Choose a car or room."); if (!val(fd, "title")) throw new Error("Enter the task.");
    must(await sb.from("upkeep").insert({ car_id: k === "car" ? id : null, room_id: k === "room" ? id : null, title: val(fd, "title"), due_date: fd.get("dt") || null, cost: optNum(val(fd, "cost")), block: !!fd.get("block"), notes: val(fd, "notes") }));
    d.close(); toast("Task added."); done();
  });
}

// ---------- money ----------
function viewMoney(ym) {
  const base = ym && /^\d{4}-\d{2}$/.test(ym) ? parse(ym + "-01") : parse(T().slice(0, 8) + "01");
  const period = iso(base), nextP = iso(new Date(base.getFullYear(), base.getMonth() + 1, 1));
  const act = D.rentals.filter((r) => ["signed", "active", "ended"].includes(r.status));
  const thisMonth = []; let collected = 0, due = 0, expectedNext = 0;
  for (const r of act) for (const s of schedule(r, D.payments)) {
    if (s.period === period) { thisMonth.push({ r, s }); collected += s.total; if (!s.full) due += Number(r.monthly_rent) - s.total; }
    if (s.period === nextP && ["signed", "active"].includes(r.status)) expectedNext += Number(r.monthly_rent);
  }
  const held = act.reduce((n, r) => n + Math.max(0, depositHeld(r)), 0), heldList = act.filter((r) => depositHeld(r) > 0);
  const stat = (v, l, sub, icon, bg, fg) => `<div class="stat"><span class="ic" style="background:${bg};color:${fg}">${ic(icon, 19)}</span><div><strong>${v}</strong><small>${l}</small><small class="muted" style="display:block;font-weight:500">${sub}</small></div></div>`;
  const rows = thisMonth.sort((a, b) => a.s.due.localeCompare(b.s.due)).map(({ r, s }) => { const late = !s.full && s.due < T();
    return `<tr><th scope="row"><a href="#/rental/${r.id}" style="color:var(--ink);font-weight:700;text-decoration:none">${esc(who(r))}</a></th><td><div class="item">${ic(itemOf(r).icon, 16)}${esc(itemOf(r).name)}</div></td><td>${fmt(s.due)}</td><td class="r">${money(r.monthly_rent)}</td><td><span class="pill p-${s.full ? "paid" : late ? "overdue" : "due"}">${s.full ? "Paid " + fmt(s.paid.at(-1).paid_on) : s.total ? "Part paid" : late ? "Overdue" : "Due"}</span></td><td class="r">${s.full ? "" : `<button class="btn small" data-pay="${r.id}|${s.period}">Mark paid</button>`}</td></tr>`; }).join("");
  const year = String(base.getFullYear());
  const inc = {}; for (const p of D.payments.filter((p) => ["rent", "charge"].includes(p.kind))) { const r = byId(D.rentals, p.rental_id); if (!r) continue; const key = r.kind === "car" ? "car:" + r.car_id : "house:" + byId(D.rooms, r.room_id)?.house_id; inc[key] ??= { m: 0, y: 0 }; if (p.paid_on.slice(0, 7) === period.slice(0, 7)) inc[key].m += Number(p.amount); if (p.paid_on.slice(0, 4) === year) inc[key].y += Number(p.amount); }
  const incRows = [...D.cars.map((c) => ["car:" + c.id, carFull(c), "car"]), ...D.houses.map((h) => ["house:" + h.id, h.name, "home"])].map(([k, n, i]) => `<tr><th scope="row"><div class="item">${ic(i, 16)}${esc(n)}</div></th><td class="r">${money(inc[k]?.m || 0)}</td><td class="r">${money(inc[k]?.y || 0)}</td></tr>`).join("");
  const tot = Object.values(inc).reduce((a, x) => [a[0] + x.m, a[1] + x.y], [0, 0]);
  const prev = iso(new Date(base.getFullYear(), base.getMonth() - 1, 1)).slice(0, 7), next = nextP.slice(0, 7);
  shell("money", `${titleBar("Money", "Monthly rent coming in, what’s still due, deposits you hold, and income for taxes.", `<a class="btn icon-only" href="#/money/${prev}" aria-label="Previous month">${ic("left")}</a><b class="serif" style="font-size:20px;align-self:center">${monthName(base)}</b><a class="btn icon-only" href="#/money/${next}" aria-label="Next month">${ic("right")}</a>`)}
    <div class="stats">${stat(money(collected), `Collected in ${monthName(base).split(" ")[0]}`, `${thisMonth.filter((x) => x.s.full).length} of ${thisMonth.length} rents paid`, "cash", "#e7ece4", "#245348")}${stat(money(due), "Still due this month", `${thisMonth.filter((x) => !x.s.full).length} rents`, "calendar", "#f8e9dc", "#874a34")}${stat(money(held), "Deposits you’re holding", `${heldList.length} deposits`, "lock", "#e6edf1", "#35566a")}${stat(money(expectedNext), "Expected next month", "from current rentals", "calendar", "#eee9f0", "#63516a")}</div>
    <section class="panel" style="overflow:hidden"><div class="panel-head"><h2>Rent this month</h2></div><div class="tw"><table class="t"><thead><tr><th style="width:20%">Renter</th><th style="width:26%">Car or room</th><th>Due</th><th class="r">Amount</th><th>Status</th><th class="r">Action</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">No rent due this month.</td></tr>'}</tbody></table></div></section>
    <div class="row"><section class="panel grow" style="overflow:hidden"><div class="panel-head"><h2>Income by car &amp; house</h2><button class="btn" data-csv>${ic("download", 16)}Export for taxes</button></div><div class="tw"><table class="t"><thead><tr><th style="width:50%">Car or house</th><th class="r">${monthName(base).split(" ")[0]}</th><th class="r">${year} total</th></tr></thead><tbody>${incRows || '<tr><td colspan="3" class="muted">Nothing yet.</td></tr>'}</tbody><tfoot><tr><th scope="row" style="padding:12px 20px">Total</th><td class="r" style="padding:12px;font-weight:800">${money(tot[0])}</td><td class="r" style="padding:12px 20px;font-weight:800">${money(tot[1])}</td></tr></tfoot></table></div></section>
    <section class="panel side pad"><h2 class="h2">Deposits held</h2><ul class="list">${heldList.map((r) => `<li style="display:flex;justify-content:space-between;gap:10px;padding:11px 0;border-top:1px solid var(--line2)"><a href="#/rental/${r.id}" style="color:var(--ink);text-decoration:none"><b style="font-size:14px">${esc(who(r))} · ${esc(itemOf(r).name)}</b><small class="muted" style="display:block">${r.status === "ended" ? "Ended — return deposit" : "Keys due " + fmt(r.end_date)}</small></a><b>${money(depositHeld(r))}</b></li>`).join("") || '<li class="muted" style="padding:10px 0">None.</li>'}</ul></section></div>`);
  app.querySelectorAll("[data-pay]").forEach((b) => (b.onclick = () => { const [id, p] = b.dataset.pay.split("|"); payDialog(byId(D.rentals, id), p, async () => { await load(); viewMoney(ym); }); }));
  app.querySelector("[data-csv]").onclick = () => {
    const lines = [["Date", "Type", "Amount", "Method", "Reference", "Renter", "Car or room", "Note"]];
    for (const p of D.payments.filter((p) => p.paid_on.slice(0, 4) === year)) { const r = byId(D.rentals, p.rental_id); lines.push([p.paid_on, p.kind, p.amount, p.method, p.reference, r ? who(r) : "", r ? itemOf(r).full + " " + itemOf(r).sub : "", p.note]); }
    const csv = lines.map((l) => l.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: `good-karma-payments-${year}.csv` }); document.body.append(a); a.click(); a.remove();
  };
}

// ---------- settings ----------
function viewSettings() {
  const s = D.settings, n = s.notify || {};
  const tog = (k, l, h) => `<label class="toggle"><input type="checkbox" name="n_${k}" ${n[k] !== false ? "checked" : ""}><span>${l}<small>${h}</small></span></label>`;
  shell("settings", `${titleBar("Settings", "Agreement wording, notifications, business details and who can sign in.")}
    <form class="row" id="sf" novalidate>
      <div class="grow stack" style="flex:1 1 520px;gap:20px">
        <section class="panel pad form"><h2 class="h2">${ic("file", 22)}Agreements</h2><p class="muted">Every new rental starts from this wording. Signed agreements keep the exact text that was signed. House rules are set per house in Inventory.</p>
          <div class="warn-note">${ic("bell")}<span>This started as a generic draft. Have someone who knows local rental law review it before real customers sign.</span></div>
          <label class="f">Car rental agreement<textarea name="car" rows="12">${esc(s.car_agreement)}</textarea></label><label class="f">Room rental agreement<textarea name="room" rows="12">${esc(s.room_agreement)}</textarea></label></section></div>
      <div class="side stack" style="gap:20px">
        <section class="panel pad form"><h2 class="h2">${ic("bell", 22)}Email notifications</h2><p class="muted">Sent to the owner emails below${s.reply_email ? " and " + esc(s.reply_email) : ""}. Emails need a Resend key set in Supabase (see the README).</p>
          ${tog("signed", "Customer signed", "As soon as a driver or tenant signs.")}${tog("rent_reminders", "Rent reminders to renters", "3 days before each monthly due date.")}${tog("rent_unpaid", "Rent not paid", "In the daily email, when rent is past due.")}${tog("day_before", "Day-before reminders", "Pickups, check-ins and keys back tomorrow.")}</section>
        <section class="panel pad form"><h2 class="h2">${ic("idcard", 22)}Business details</h2><label class="f">Name on agreements<input name="biz" value="${esc(s.business_name)}"></label><label class="f">Phone customers can text<input name="phone" type="tel" value="${esc(s.phone)}"></label><label class="f">Also email<input name="reply" type="email" value="${esc(s.reply_email)}"></label></section>
        <section class="panel pad form"><h2 class="h2">${ic("lock", 22)}Who can sign in</h2><ul class="list">${D.owners.map((o) => `<li style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid var(--line2)"><span>${esc(o.email)}</span>${D.owners.length > 1 ? `<button type="button" class="btn ghost small danger" data-rmowner="${esc(o.email)}">Remove</button>` : ""}</li>`).join("")}</ul>
          <div class="f2"><input name="newowner" type="email" placeholder="friend@example.com" aria-label="Add an owner email"><button type="button" class="btn" data-addowner style="flex:0 0 auto">Add</button></div><small class="muted">They also need a login: create it in Supabase → Authentication → Add user.</small>
          <div class="chips"><button type="button" class="btn" data-pw>${ic("lock", 16)}Change password</button><button type="button" class="btn ghost" data-out>Sign out</button></div></section>
      </div>
      <div style="flex:1 1 100%;display:flex;justify-content:flex-end;gap:8px"><p class="err" role="alert" style="margin-right:auto"></p><button class="btn primary">Save settings</button></div>
    </form>`);
  const f = app.querySelector("#sf");
  f.onsubmit = async (e) => {
    e.preventDefault(); const fd = new FormData(f); const err = f.querySelector(".err"); err.textContent = "";
    try {
      const notify = { ...n }; for (const k of ["signed", "rent_reminders", "rent_unpaid", "day_before"]) notify[k] = !!fd.get("n_" + k);
      must(await sb.from("settings").update({ car_agreement: fd.get("car"), room_agreement: fd.get("room"), business_name: val(fd, "biz") || "Good Karma Cars LLC", phone: val(fd, "phone"), reply_email: val(fd, "reply"), notify, updated_at: new Date().toISOString() }).eq("id", 1));
      await load(); toast("Settings saved.");
    } catch (x) { err.textContent = x.message; }
  };
  f.querySelector("[data-addowner]").onclick = async () => { const e = f.newowner.value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return toast("Enter an email."); const r = await sb.from("owners").insert({ email: e }); if (r.error) return toast(r.error.message); await load(); viewSettings(); toast("Added."); };
  f.querySelectorAll("[data-rmowner]").forEach((b) => (b.onclick = async () => { await sb.from("owners").delete().eq("email", b.dataset.rmowner); await load(); viewSettings(); }));
  f.querySelector("[data-out]").onclick = async () => { await sb.auth.signOut(); location.hash = ""; route(); };
  f.querySelector("[data-pw]").onclick = () => { const d = dialog("Change password", `<label class="f">New password<input type="password" name="p" minlength="10" autocomplete="new-password" required><small>At least 10 characters.</small></label>`); onSubmit(d, async (fd) => { if (String(fd.get("p")).length < 10) throw new Error("Use at least 10 characters."); must(await sb.auth.updateUser({ password: fd.get("p") })); d.close(); toast("Password changed."); }); };
}

// ---------- printable agreement ----------
async function viewPrint(id) {
  const r = byId(D.rentals, id); if (!r) return;
  const p = personOf(r), it = itemOf(r);
  const due = Number(r.start_date.slice(8, 10));
  const rows = [[r.kind === "car" ? "Renter" : "Tenant", p?.full_name], ["Phone", p?.phone], ["Email", p?.email], ["Date of birth", p?.dob && fmt(p.dob, true)], [r.kind === "car" ? "Car" : "Room", `${it.full} · ${it.sub}`], ["Period", `${fmtRange(r.start_date, r.end_date)} · ${r.months} month(s)`], ["Rent", `${money(r.monthly_rent)} a month, due on day ${due}`], ["Deposit", `${money(r.deposit)}, returned when the keys are back`]];
  app.innerHTML = `<div class="noprint" style="display:flex;gap:8px;justify-content:center;padding:14px"><a class="btn" href="#/rental/${r.id}">${ic("left")}Back</a><button class="btn primary" onclick="window.print()">${ic("print")}Print or save as PDF</button></div>
    <div class="paper"><div style="display:flex;justify-content:space-between;border-bottom:2px solid #1b1f24;padding-bottom:12px"><b class="serif" style="font-size:20px">${esc(D.settings.business_name)}</b><span class="muted">Agreement ${r.id.slice(0, 8).toUpperCase()}</span></div>
    <h1>${r.kind === "car" ? "Car" : "Room"} rental agreement</h1><p style="color:#444;font-size:14px">Signed electronically ${r.signed_at ? new Date(r.signed_at).toLocaleString() : "—"}</p>
    <dl class="kv" style="margin:16px 0;padding:14px 0;border-top:1px solid #999;border-bottom:1px solid #999">${rows.filter((x) => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <div class="terms-p">${esc(r.agreement_text)}</div>${r.house_rules ? `<h3>House rules</h3><div class="terms-p">${esc(r.house_rules)}</div>` : ""}
    <h3 style="margin-top:24px">Signature</h3><p>The ${r.kind === "car" ? "renter" : "tenant"} read these terms, agreed to them and consented to sign electronically.</p>${r.signature_path ? `<img class="sig" data-sig="${esc(r.signature_path)}" alt="Signature">` : ""}<div style="border-top:1.5px solid #1b1f24;width:300px;padding-top:6px">${esc(p?.full_name || "")}</div></div>`;
  await loadDocs();
}

// ---------- sign in ----------
function viewLogin(msg = "") {
  app.innerHTML = `<div class="center"><div class="card"><div style="display:flex;align-items:center;gap:11px;justify-content:center"><span class="mark" style="width:44px;height:44px">${ic("logo", 26)}</span><b class="serif" style="font-size:24px">Good Karma</b></div>
    <form class="panel pad form" id="lf" novalidate><h1 class="serif" style="font-weight:500;font-size:30px">Owner sign-in</h1><p class="muted">Only for running the business. Customers never need an account — they use the link you send.</p>
    <label class="f">Email<input name="email" type="email" autocomplete="username" required></label><label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert">${esc(msg)}</p><button class="btn primary" style="min-height:48px;font-size:16px">${ic("lock", 17)}Sign in</button><button type="button" class="btn ghost" data-forgot>Forgot password?</button></form></div></div>`;
  const f = app.querySelector("#lf");
  f.onsubmit = async (e) => { e.preventDefault(); const fd = new FormData(f); const err = f.querySelector(".err"); err.textContent = "";
    const { error } = await sb.auth.signInWithPassword({ email: fd.get("email").trim(), password: fd.get("password") });
    if (error) { err.textContent = "Check your email and password."; return; } start(); };
  f.querySelector("[data-forgot]").onclick = async () => { const em = f.email.value.trim(); if (!em) return (f.querySelector(".err").textContent = "Enter your email first."); await sb.auth.resetPasswordForEmail(em, { redirectTo: location.href.split("#")[0] + "#/settings" }); f.querySelector(".err").textContent = "If that email can sign in, a reset link is on its way."; };
}

// ---------- router ----------
function route() {
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
  const [page, a] = path.split("/"); const params = new URLSearchParams(qs || "");
  window.scrollTo(0, 0);
  ({ overview: () => viewOverview(), "": () => viewOverview(), calendar: () => viewCalendar(a), renters: () => viewRenters(a), rental: () => viewRental(a), new: () => viewNew(a === "room" ? "room" : "car", params), inventory: () => viewInventory(), money: () => viewMoney(a), settings: () => viewSettings(), print: () => viewPrint(a) }[page] || viewOverview)();
}
async function start() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return viewLogin();
  try { await load(); } catch (x) { return viewLogin("Couldn’t load: " + x.message); }
  const own = await sb.from("owners").select("email");
  if (!own.data?.length) { await sb.auth.signOut(); return viewLogin("This account isn’t an owner. Ask the owner to add your email in Settings."); }
  route();
}
window.addEventListener("hashchange", async () => { const { data } = await sb.auth.getSession(); if (data.session) route(); });
sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") { location.hash = "#/settings"; } });
start();
