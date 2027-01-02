import { shrink } from "./store.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const SEL = "*, stores!inner(slug,name,published,suspended,country_code,delivery_areas,delivery_fee,delivery_time,countries(currency))";
const src = (db, p) => esc(db.storage.from("store-images").getPublicUrl(p).data.publicUrl);
const money = p => `${esc(p.stores.countries?.currency)} ${p.sale_price != null ? `<s>${p.price}</s> <strong>${p.sale_price}</strong>` : `<strong>${p.price}</strong>`}`;
const card = (db, p) => `<div class="card pcard"><a href="#product/${p.id}">${p.images[0] ? `<img alt="" loading="lazy" src="${src(db, p.images[0])}">` : `<span class="noimg"></span>`}${p.sale_price != null ? `<span class="off">-${Math.round(100 - p.sale_price / p.price * 100)}%</span>` : ""}${esc(p.name)}<br>${money(p)}<br><small>${esc(p.stores.name)}</small></a><button class="btn" data-add="${p.id}" data-stock="${p.stock}" data-opt="${esc(p.variations)}" ${p.stock ? "" : "disabled"}>${p.stock ? (p.variations ? "Choose options" : "Add to Cart") : "Out of stock"}</button></div>`;
const grid = (db, list) => list.length ? `<div class="grid products">${list.map(p => card(db, p)).join("")}</div>` : "<p>No products found.</p>";
const visible = db => db.from("products").select(SEL).eq("available", true).eq("removed", false).eq("stores.published", true).eq("stores.suspended", false);
const cats = async db => ok(await db.from("categories").select("id,name").order("id"));
const options = (list, value, key = "id") => list.map(o => `<option value="${esc(o[key])}" ${o[key] == value ? "selected" : ""}>${esc(o.name)}</option>`).join("");

export async function manage(el, db, user) {
  const store = ok(await db.from("stores").select("id").eq("owner_id", user.id).maybeSingle());
  if (!store) return void (el.innerHTML = `<main><p>Save your store first. <a href="#mystore">Go to My store</a></p></main>`);
  const list = ok(await db.from("products").select("*").eq("store_id", store.id).order("created_at", { ascending: false }));
  const categories = await cats(db);
  el.innerHTML = `<h2>Products (${list.length})</h2><p><button class="btn" id="addp">+ Add product</button></p>
    <form class="card" hidden></form><input id="find" placeholder="Search my products" aria-label="Search my products"><div id="items" class="grid products"></div>`;
  const form = el.querySelector("form"), items = el.querySelector("#items");
  const edit = (p = {}) => {
    const input = (label, n, extra) => `<label>${label}<input name="${n}" value="${esc(p[n])}" ${extra}></label>`;
    form.innerHTML = `<h2>${p.id ? "Edit product" : "Add a product"}</h2>
      ${input("Name", "name", "required minlength=2 maxlength=120")}
      <label>Description<textarea name="description" rows="3" maxlength="2000">${esc(p.description)}</textarea></label>
      <label>Category<select name="category_id">${options(categories, p.category_id)}</select></label>
      ${input("Price", "price", "required type=number min=0.01 step=0.01")}
      ${input("Promotional price (optional)", "sale_price", "type=number min=0.01 step=0.01")}
      ${input("Stock quantity", "stock", "required type=number min=0 step=1")}
      ${input("Variations, separated by commas (size, colour, model)", "variations", "maxlength=300")}
      <label>Photos (up to 5${p.id ? "; choosing new ones replaces the old" : ""})<input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp"></label>
      <label>Availability<select name="available">${options([{ id: true, name: "Available" }, { id: false, name: "Unavailable (hidden)" }], p.available ?? true)}</select></label>
      <button class="btn">Save product</button> <button type="button" class="btn alt" id="clear">Cancel</button><p class="msg" role="status"></p>`;
    form.querySelector("#clear").onclick = () => { form.hidden = true; };
    form.onsubmit = async e => {
      e.preventDefault();
      const data = new FormData(form), msg = form.querySelector(".msg"), button = form.querySelector(".btn");
      const row = Object.fromEntries([...data].filter(([k]) => k !== "photos"));
      row.sale_price ||= null;
      const files = data.getAll("photos").filter(f => f.size);
      button.disabled = true; msg.textContent = "Saving…";
      try {
        if (row.sale_price && +row.sale_price >= +row.price) throw new Error("The promotional price must be lower than the price.");
        if (files.length > 5) throw new Error("Choose no more than 5 photos.");
        if (files.length) {
          row.images = [];
          for (const f of files) {
            const path = `${user.id}/p-${crypto.randomUUID()}`;
            ok(await db.storage.from("store-images").upload(path, await shrink(f), { contentType: "image/jpeg" }));
            row.images.push(path);
          }
        }
        ok(p.id ? await db.from("products").update(row).eq("id", p.id) : await db.from("products").insert({ ...row, store_id: store.id }));
        await manage(el, db, user);
      } catch (err) { msg.textContent = err.message; button.disabled = false; }
    };
  };
  const show = (q = "") => {
    items.innerHTML = list.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).map(p =>
      `<div class="card pcard">${p.images[0] ? `<img alt="" src="${src(db, p.images[0])}">` : `<span class="noimg"></span>`}<a href="#product/${p.id}">${esc(p.name)}<br><strong>${Number(p.sale_price ?? p.price).toLocaleString()}</strong><br><small>Stock ${p.stock}${p.available ? "" : " · hidden"}</small></a><button class="btn" data-edit="${p.id}">Edit</button><button class="btn alt" data-del="${p.id}">Delete</button></div>`).join("");
    items.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { edit(list.find(p => p.id == b.dataset.edit)); form.hidden = false; form.scrollIntoView(); });
    items.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      if (!(await ask("Delete this product?"))) return;
      try { ok(await db.from("products").delete().eq("id", b.dataset.del)); await manage(el, db, user); }
      catch (err) { alert(err.message); }
    });
  };
  el.querySelector("#find").oninput = e => show(e.target.value);
  edit(); show();
  el.querySelector("#addp").onclick = () => { edit(); form.hidden = false; form.scrollIntoView(); };
}

export async function explore(el, db) {
  const categories = await cats(db);
  const countries = ok(await db.from("countries").select("code,name").order("name"));
  el.innerHTML = `<main><h1>Explore</h1><form>
    <label>Search<input name="q" placeholder="Product name or description"></label>
    <details><summary>Filters and sorting</summary><label>Category<select name="cat"><option value="">All</option>${options(categories)}</select></label>
    <label>Country<select name="country"><option value="">All</option>${options(countries, null, "code")}</select></label>
    <label>Highest price (choose a country first)<input name="max" type="number" min="0"></label>
    <label>Sort<select name="sort"><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select></label></details>
    <button class="btn">Search</button></form><div id="results"></div></main>`;
  const form = el.querySelector("form"), results = el.querySelector("#results");
  const search = async () => {
    const v = Object.fromEntries(new FormData(form));
    let query = visible(db).limit(48);
    const text = v.q.replace(/[,()%*\\"]/g, " ").trim();
    if (text) query = query.or(`name.ilike.%${text}%,description.ilike.%${text}%`);
    if (v.cat) query = query.eq("category_id", v.cat);
    if (v.country) query = query.eq("stores.country_code", v.country);
    if (v.country && v.max) query = query.lte("effective_price", v.max);
    query = v.sort === "new" ? query.order("created_at", { ascending: false }) : query.order("effective_price", { ascending: v.sort === "low" });
    try { results.innerHTML = grid(db, ok(await query)); }
    catch (err) { results.textContent = err.message; }
  };
  form.onsubmit = e => { e.preventDefault(); search(); };
  if (window.preset) { form.elements.q.value = window.preset.q || ""; form.elements.cat.value = window.preset.cat || ""; window.preset = null; }
  await search();
}

export async function homeProducts(el, db) {
  el.innerHTML = grid(db, ok(await visible(db).order("created_at", { ascending: false }).limit(8)));
}

export async function storeProducts(el, db, slug) {
  el.insertAdjacentHTML("beforeend", `<h2>Products</h2>${grid(db, ok(await visible(db).eq("stores.slug", slug)))}`);
}

export async function productPage(el, db, id) {
  const p = ok(await db.from("products").select(SEL).eq("id", id).maybeSingle());
  if (!p) return void (el.innerHTML = "<main><h1>Product not found</h1></main>");
  const s = p.stores;
  el.innerHTML = `<main><div class="grid">${p.images.map(i => `<img class="cover" alt="${esc(p.name)}" src="${src(db, i)}">`).join("")}</div>
    <h1>${esc(p.name)}</h1><p>${money(p)}</p><p>${p.available && p.stock ? `In stock: ${p.stock}` : "Not available"}</p>
    <p>${esc(p.description)}</p>${p.variations ? `<p><strong>Options:</strong> ${esc(p.variations)}</p>` : ""}
    <p>Sold by <a href="#store/${esc(s.slug)}">${esc(s.name)}</a></p>
    <div class="card"><strong>Delivery by the merchant</strong><br>Areas: ${esc(s.delivery_areas)}<br>Fee: ${esc(s.delivery_fee ?? "Ask the merchant")}<br>Time: ${esc(s.delivery_time || "Ask the merchant")}</div></main>`;
}
