const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const read = () => { try { return JSON.parse(localStorage.getItem("cart")) || []; } catch { return []; } };
const write = c => { try { localStorage.setItem("cart", JSON.stringify(c)); } catch { alert("Your browser blocked the cart."); } };

export async function cartButtons(el, db, id) {
  const p = ok(await db.from("products").select("stock,available,variations").eq("id", id).maybeSingle());
  if (!p?.available || !p.stock) return;
  const list = (p.variations || "").split(",").map(v => v.trim()).filter(Boolean);
  el.insertAdjacentHTML("beforeend", `<div class="card">${list.length ? `<label>Option<select id="var">${list.map(v => `<option>${esc(v)}</option>`).join("")}</select></label>` : ""}
    <button class="btn alt" id="add">Add to Cart</button> <button class="btn" id="now">Order Now</button><p class="msg" role="status"></p></div>`);
  const add = () => {
    const cart = read(), variation = el.querySelector("#var")?.value || "";
    const item = cart.find(i => i.id == id && i.variation === variation);
    if (item) item.qty = Math.min(item.qty + 1, p.stock); else cart.push({ id: +id, qty: 1, variation });
    write(cart);
  };
  el.querySelector("#add").onclick = () => { add(); el.querySelector(".msg").textContent = "Added to your cart."; };
  el.querySelector("#now").onclick = () => { add(); location.hash = "cart"; };
}

export async function cartPage(el, db, user, profile) {
  const cart = read();
  const products = cart.length ? ok(await db.from("products").select("id,name,effective_price,stock,available,store_id,stores(name,delivery_fee,delivery_areas,delivery_time,countries(currency))").in("id", cart.map(i => i.id))) : [];
  const groups = {};
  cart.forEach((item, n) => {
    const p = products.find(x => x.id === item.id && x.available && x.stores);
    if (p) (groups[p.store_id] ??= []).push({ ...item, n, p });
  });
  const input = (label, n, value = "") => `<label>${label}<input name="${n}" required maxlength="200" value="${esc(value)}"></label>`;
  el.innerHTML = `<main><h1>Cart</h1>${Object.entries(groups).map(([store, items]) => {
    const s = items[0].p.stores, cur = esc(s.countries?.currency);
    const sum = items.reduce((t, i) => t + i.qty * i.p.effective_price, 0);
    return `<form class="card" data-store="${store}"><h2>${esc(s.name)}</h2>
      ${items.map(i => `<p>${esc(i.p.name)} ${esc(i.variation)}<br>${cur} ${Number(i.p.effective_price).toLocaleString()} × <input type="number" min="1" max="${i.p.stock}" value="${i.qty}" data-qty="${i.n}" aria-label="Quantity" style="width:90px"> <button type="button" class="btn alt" data-remove="${i.n}">Remove</button></p>`).join("")}
      <p>Items: ${cur} <span data-sum>${sum.toLocaleString()}</span><br>Delivery: ${s.delivery_fee == null ? "to be agreed with the merchant" : `${cur} ${s.delivery_fee}`}<br><strong>Total: ${cur} <span data-total>${(sum + Number(s.delivery_fee || 0)).toLocaleString()}</span></strong><br>Areas: ${esc(s.delivery_areas)}. Time: ${esc(s.delivery_time || "ask the merchant")}</p>
      ${input("Your name", "name", profile?.full_name)}${input("Contact number", "phone", profile?.phone)}${input("Delivery location", "location")}
      <label>Instructions (optional)<textarea name="instructions" rows="2" maxlength="500"></textarea></label>
      <label>Payment to the merchant<select name="payment"><option value="cod">Cash on Delivery</option><option value="direct">Direct payment (arrange with merchant)</option></select></label>
      <button class="btn">${user ? "Place order" : "Log in to order"}</button><p class="msg" role="status"></p></form>`;
  }).join("") || "<p>Your cart is empty. <a href='#explore'>Explore products</a></p>"}</main>`;
  const redraw = () => cartPage(el, db, user, profile);
  el.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => { cart.splice(+b.dataset.remove, 1); write(cart); redraw(); });
  el.querySelectorAll("[data-qty]").forEach(q => q.oninput = () => {
    const f = q.closest("form"), items = groups[f.dataset.store], item = items.find(i => i.n == q.dataset.qty);
    item.qty = cart[item.n].qty = Math.max(1, Math.floor(+q.value) || 1);
    write(cart);
    const sum = items.reduce((t, i) => t + i.qty * i.p.effective_price, 0);
    f.querySelector("[data-sum]").textContent = sum.toLocaleString();
    f.querySelector("[data-total]").textContent = (sum + Number(items[0].p.stores.delivery_fee || 0)).toLocaleString();
  });
  el.querySelectorAll("form").forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    if (!user) return void (location.hash = "login");
    const v = Object.fromEntries(new FormData(f)), items = groups[f.dataset.store];
    const button = f.querySelector(".btn:not(.alt)"), msg = f.querySelector(".msg");
    button.disabled = true; msg.textContent = "Placing order…";
    try {
      ok(await db.rpc("place_order", { p_store: +f.dataset.store, p_items: items.map(({ id, qty, variation }) => ({ id, qty, variation })), p_name: v.name, p_phone: v.phone, p_location: v.location, p_instructions: v.instructions, p_payment: v.payment }));
      write(read().filter(i => !items.some(x => x.id === i.id && x.variation === i.variation)));
      location.hash = "orders";
    } catch (err) { msg.textContent = err.message; button.disabled = false; }
  });
}

const NEXT = { Pending: ["Accepted", "Rejected"], Accepted: ["Processing", "Cancelled"], Processing: ["Ready for Delivery", "Cancelled"], "Ready for Delivery": ["Dispatched", "Cancelled"], Dispatched: ["Delivered", "Cancelled"] };

export async function ordersPage(el, db, user, selling) {
  let query = db.from("orders").select("*, order_items(name,price,qty,variation), stores!inner(name,phone,owner_id)").order("created_at", { ascending: false }).limit(50);
  query = selling ? query.eq("stores.owner_id", user.id) : query.eq("shopper_id", user.id);
  const list = ok(await query);
  el.innerHTML = `<main><h1>${selling ? "Orders received" : "My orders"}</h1><p><button class="btn alt" id="refresh">Refresh</button></p>${list.map(o => {
    const actions = selling ? NEXT[o.status] || [] : o.status === "Pending" ? ["Cancelled"] : [];
    const phone = selling ? o.phone : o.stores.phone;
    return `<div class="card"><h3>Order #${o.id}: ${esc(o.status)}</h3><p>${when(o.created_at)}<br>${selling ? `${esc(o.name)}, ${esc(o.location)}<br>${esc(o.instructions)}` : esc(o.stores.name)}</p>
      <ul>${o.order_items.map(i => `<li>${i.qty} × ${esc(i.name)} ${esc(i.variation)} at ${Number(i.price).toLocaleString()}</li>`).join("")}</ul>
      <p>Total: ${esc(o.currency)} ${Number(o.total).toLocaleString()}${o.delivery_fee == null ? " plus delivery (to be agreed)" : ""}<br>${o.payment === "cod" ? "Cash on Delivery" : "Direct payment to merchant"}${o.reason ? `<br>Reason: ${esc(o.reason)}` : ""}</p>
      <p><a href="tel:${esc(phone)}">Call ${selling ? "shopper" : "merchant"}</a></p>
      ${actions.map(a => `<button class="btn alt" data-id="${o.id}" data-to="${a}">${a === "Cancelled" ? "Cancel order" : "Mark " + a}</button> `).join("")}</div>`;
  }).join("") || "<p>No orders yet.</p>"}</main>`;
  const redraw = () => ordersPage(el, db, user, selling);
  el.querySelector("#refresh").onclick = redraw;
  el.querySelectorAll("[data-to]").forEach(b => b.onclick = async () => {
    const to = b.dataset.to;
    const reason = to === "Rejected" ? await askText("Why are you rejecting this order?") : null;
    if (to === "Rejected" && !reason) return;
    if (to === "Cancelled" && !(await ask("Cancel this order?"))) return;
    try { ok(await db.rpc("set_order_status", { p_order: +b.dataset.id, p_status: to, p_reason: reason })); await redraw(); }
    catch (err) { alert(err.message); }
  });
}
