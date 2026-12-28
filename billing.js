const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const num = n => Number(n).toLocaleString();
const day = d => new Date(d).toLocaleDateString();
const myStore = async (db, user) => ok(await db.from("stores").select("id").eq("owner_id", user.id).maybeSingle());

export async function expiryNotice(el, db, user) {
  el.innerHTML = `<a href="#subscription">Subscription</a>`;
  const store = await myStore(db, user);
  const sub = store && ok(await db.from("subscriptions").select("expires_at").eq("store_id", store.id).maybeSingle());
  if (!sub) return;
  const days = Math.ceil((new Date(sub.expires_at) - Date.now()) / 864e5);
  if (days <= 7) el.insertAdjacentHTML("beforeend", ` <strong>${days > 0 ? `Your plan expires in ${days} day(s).` : "Your plan has expired. Please renew."}</strong>`);
}

async function act(el, fn, redraw) {
  try { ok(await fn()); await redraw(); } catch (err) { alert(err.message); }
}

export async function subscriptionPage(el, db, user) {
  const store = await myStore(db, user);
  if (!store) return void (el.innerHTML = "<main><p>Save your store first.</p></main>");
  const plans = ok(await db.from("plans").select("*").eq("active", true).order("product_limit"));
  const sub = ok(await db.from("subscriptions").select("*").eq("store_id", store.id).maybeSingle());
  const bill = ok(await db.from("billing").select("*").single());
  const invoices = ok(await db.from("invoices").select("*").eq("store_id", store.id).order("id", { ascending: false }));
  el.innerHTML = `<main><h1>Subscription</h1><p>${sub ? `Plan: <strong>${esc(sub.plan_id)}</strong>, ${new Date(sub.expires_at) > new Date() ? "active until" : "expired on"} ${day(sub.expires_at)}` : `No paid plan. You can list up to ${bill.free_limit} products.`}</p>
    <div class="grid">${plans.map(p => `<div class="card"><h2>${esc(p.name)}</h2><p>${esc(p.features)}</p><p>Up to ${p.product_limit} products</p>
      ${[[1, p.monthly, "month"], [12, p.annual, "year"]].map(([m, price, word]) => price == null ? "" : `<p><button class="btn" data-plan="${p.id}" data-months="${m}">${esc(p.currency)} ${num(price)} per ${word}</button></p>`).join("")}
      ${p.monthly == null && p.annual == null ? "<p>Price not set yet.</p>" : ""}</div>`).join("")}</div>
    <h2>How to pay</h2><p>${esc(bill.instructions) || "Payment instructions are not set yet."}</p>
    <p>Changing plans starts the new plan when payment is confirmed. Unused time on the old plan is not carried over.</p>
    <h2>Invoices</h2>${invoices.map(i => `<div class="card">#${i.id} ${esc(i.plan_id)}, ${i.months} month(s): ${esc(i.currency)} ${num(i.amount)}<br>Status: <strong>${i.status}</strong>${i.reference ? `<br>Reference: ${esc(i.reference)} (waiting for confirmation or decided)` : ""}
      ${i.status === "unpaid" ? `<br><button class="btn alt" data-ref="${i.id}">Send payment reference</button>` : ""}</div>`).join("") || "<p>No invoices.</p>"}</main>`;
  const redraw = () => subscriptionPage(el, db, user);
  el.querySelectorAll("[data-plan]").forEach(b => b.onclick = () => act(el, () => db.rpc("request_plan", { p_plan: b.dataset.plan, p_months: +b.dataset.months }), redraw));
  el.querySelectorAll("[data-ref]").forEach(b => b.onclick = async () => {
    const ref = await askText("Enter the transaction number of your payment");
    if (ref) act(el, () => db.rpc("submit_reference", { p_invoice: +b.dataset.ref, p_ref: ref }), redraw);
  });
}

export async function billingAdmin(el, db) {
  const plans = ok(await db.from("plans").select("*").order("product_limit"));
  const bill = ok(await db.from("billing").select("*").single());
  const invoices = ok(await db.from("invoices").select("*, stores(name)").order("id", { ascending: false }).limit(100));
  const input = (label, n, v, type = "number") => `<label>${label}<input name="${n}" type="${type}" step="any" value="${esc(v)}"></label>`;
  const revenue = {};
  invoices.filter(i => i.status === "paid").forEach(i => revenue[i.currency] = (revenue[i.currency] || 0) + Number(i.amount));
  el.innerHTML = `<main><h1>Billing admin</h1><p>Confirmed revenue (last 100 invoices): ${Object.entries(revenue).map(([c, v]) => `${esc(c)} ${num(v)}`).join(", ") || "none"}</p>
    <div class="grid">${plans.map(p => `<form class="card" data-id="${p.id}"><h2>${esc(p.name)}</h2>${input("Currency", "currency", p.currency, "text")}${input("Monthly price", "monthly", p.monthly)}${input("Annual price", "annual", p.annual)}${input("Product limit", "product_limit", p.product_limit)}<button class="btn">Save</button></form>`).join("")}
    <form class="card" data-id="billing"><h2>Rules</h2>${input("Free product limit", "free_limit", bill.free_limit)}${input("Grace days", "grace_days", bill.grace_days)}<label>Payment instructions<textarea name="instructions" rows="3">${esc(bill.instructions)}</textarea></label><button class="btn">Save</button></form></div>
    <h2>Invoices</h2>${invoices.map(i => `<div class="card">#${i.id} ${esc(i.stores?.name)}: ${esc(i.plan_id)}, ${i.months} month(s), ${esc(i.currency)} ${num(i.amount)}<br>${i.status}${i.reference ? `, reference ${esc(i.reference)}` : ""}
      ${i.status === "unpaid" ? `<br><button class="btn" data-pay="${i.id}" data-ok="true">Confirm payment received</button> <button class="btn alt" data-pay="${i.id}" data-ok="">Void</button>` : ""}</div>`).join("") || "<p>No invoices.</p>"}</main>`;
  const redraw = () => billingAdmin(el, db);
  el.querySelectorAll("form").forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const row = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v === "" && k !== "instructions" ? null : v]));
    const id = f.dataset.id;
    act(el, () => id === "billing" ? db.from("billing").update(row).eq("id", 1) : db.from("plans").update(row).eq("id", id), async () => { await redraw(); alert("Saved."); });
  });
  el.querySelectorAll("[data-pay]").forEach(b => b.onclick = async () => {
    if (await ask(b.dataset.ok ? "Have you checked that the money arrived?" : "Void this invoice?"))
      act(el, () => db.rpc("decide_invoice", { p_invoice: +b.dataset.pay, p_paid: !!b.dataset.ok }), redraw);
  });
}
