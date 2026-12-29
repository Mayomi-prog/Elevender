const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
let mail = "", last = "overview";
const TABS = ["overview", "users", "stores", "products", "orders", "tickets", "categories", "countries", "log"];
const LABEL = { users: ["Suspend", "Reactivate"], stores: ["Suspend", "Reactivate"], products: ["Remove", "Restore"], categories: ["Disable", "Enable"], countries: ["Disable", "Enable"], tickets: ["Reply and resolve", ""] };

export async function adminPage(el, db, roles, tab = last, q = "") {
  tab = window.adminTab || tab;
  window.adminTab = null;
  last = tab;
  let rows, error;
  try { rows = ok(await db.rpc("admin_data", { p_tab: tab, p_q: q })); } catch (e) { rows = []; error = e.message; }
  if (tab === "tickets") {
    const times = (await db.rpc("ticket_times")).data ?? [];
    rows = rows.map(r => ({ ...r, title: `${r.title} · ${when(times.find(t => t.id == r.id)?.created_at)}` }));
  }
  const redraw = (t = tab, s = q) => adminPage(el, db, roles, t, s);
  el.innerHTML = `<main><h1>Admin</h1><p>${TABS.map(t => `<button class="btn ${t === tab ? "" : "alt"}" data-tab="${t}">${t}</button>`).join(" ")}</p>
    <form id="find"><input name="q" value="${esc(q)}" placeholder="Search ${tab}" aria-label="Search"></form>
    ${tab === "categories" ? `<form id="new"><input name="name" required placeholder="New category name"> <button class="btn">Add category</button></form>` : ""}
    ${tab === "users" && roles.includes("super_admin") ? `<form id="role" class="card"><input name="email" type="email" required placeholder="User email"><select name="role">${["platform_admin", "merchant_support", "moderator", "finance_admin"].map(r => `<option>${r}</option>`).join("")}</select><select name="on"><option value="1">Give role</option><option value="">Remove role</option></select> <button class="btn">Apply</button></form>` : ""}
    ${error ? `<p>${esc(error)}</p>` : ""}${tab === "tickets" ? `<p><strong>Note:</strong> Do not close a ticket before the problem is solved. Use “Reply and keep open” until then.</p>${mail ? `<p><a class="btn" href="${esc(mail)}">Email this reply to the user</a></p>` : ""}` : ""}${rows.map(r => `<div class="card"><strong>${esc(r.title)}</strong><br>${esc(r.info)}
      ${LABEL[tab] && (tab !== "tickets" || r.active) ? `<br><button class="btn alt" data-id="${esc(r.id)}" data-on="${r.active ? "" : "1"}">${LABEL[tab][r.active ? 0 : 1]}</button>` : ""}${tab === "tickets" && r.active ? ` <button class="btn" data-keep="${esc(r.id)}">Reply and keep open</button>` : ""}</div>`).join("") || "<p>Nothing to show.</p>"}</main>`;
  const call = async (fn, args) => { try { ok(await db.rpc(fn, args)); await redraw(); } catch (e) { alert(e.message); } };
  el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => redraw(b.dataset.tab, ""));
  const on = (id, fn) => { const f = el.querySelector(id); if (f) f.onsubmit = e => { e.preventDefault(); fn(Object.fromEntries(new FormData(f))); }; };
  on("#find", v => redraw(tab, v.q));
  on("#new", v => call("admin_set", { p_tab: "new_category", p_id: v.name, p_on: true }));
  on("#role", v => call("set_role", { p_email: v.email, p_role: v.role, p_on: !!v.on }));
  const reply = async (b, id, close) => {
    const note = await askText("Your reply");
    if (!note || (close && !(await ask("Is the problem solved? This closes the ticket.")))) return;
    const to = b.closest(".card").textContent.match(/[^\s·]+@[^\s·]+/)?.[0] ?? "";
    try {
      ok(await db.rpc("reply_ticket", { p_id: +id, p_note: `${note} (${when(Date.now())})`, p_close: close }));
      mail = `mailto:${to}?subject=${encodeURIComponent("Elevender support, ticket #" + id)}&body=${encodeURIComponent(note)}`;
      await redraw();
    } catch (e) { alert(e.message); }
  };
  el.querySelectorAll("[data-keep]").forEach(b => b.onclick = () => reply(b, b.dataset.keep, false));
  el.querySelectorAll("[data-id]").forEach(b => b.onclick = async () => {
    if (tab === "tickets") return reply(b, b.dataset.id, true);
    if (await ask(b.textContent + "?")) call("admin_set", { p_tab: tab, p_id: b.dataset.id, p_on: !!b.dataset.on });
  });
}

export async function helpPage(el, db, user) {
  const list = ok(await db.from("tickets").select("*").eq("user_id", user.id).order("id", { ascending: false }));
  el.innerHTML = `<main><h1>Help and complaints</h1><form class="card">
    <label>Problem<select name="topic">${["Fraud", "Fake product", "Non-delivery", "Wrong description", "Abusive merchant", "Abusive shopper", "Account problem", "Subscription problem"].map(t => `<option>${t}</option>`).join("")}</select></label>
    <label>What happened? Include order or store names.<textarea name="message" rows="4" required maxlength="2000"></textarea></label><button class="btn">Send</button></form>
    ${list.map(t => `<div class="card">#${t.id} ${esc(t.topic)}, ${when(t.created_at)}: <strong>${t.status}</strong><br>${esc(t.message)}${t.reply ? `<br><strong>Reply:</strong> ${esc(t.reply)}` : ""}</div>`).join("")}</main>`;
  el.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    try { ok(await db.from("tickets").insert(Object.fromEntries(new FormData(e.target)))); await helpPage(el, db, user); }
    catch (err) { alert(err.message); }
  };
}
