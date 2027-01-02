import { homeProducts } from "./products.js";
import { storeList } from "./store.js";
import { expiryNotice } from "./billing.js";
import { menu } from "./shell.js";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const EMOJI = { Electronics: "💻", "Fashion and Clothing": "👗", "Phones and Accessories": "📱", "Beauty and Personal Care": "💄", "Food and Groceries": "🧺", "Home and Furniture": "🛋️", Automotive: "🚗", Agriculture: "🌾", "Construction Materials": "🧱", "Health and Wellness": "💊", "Sports and Fitness": "⚽", "Books and Education": "📚", Services: "🛠️" };

export async function shopperHome(el, db) {
  const cats = ok(await db.from("categories").select("id,name").order("id"));
  el.innerHTML = `<main><form id="s"><input name="q" type="search" placeholder="Search products" aria-label="Search products"></form>
    <div class="banner"><h2>Shop smarter on <b>Elevender</b></h2><p>Order directly from merchants.</p><a class="btn" href="#explore">Shop now</a></div>
    <h2>Categories</h2><div class="tiles">${cats.map(c => `<button data-cat="${c.id}"><span>${EMOJI[c.name] || "🛍️"}</span>${esc(c.name)}</button>`).join("")}</div>
    <h2>New products</h2><div id="new"></div><h2>Stores</h2><div id="stores"></div></main>`;
  const find = preset => { window.preset = preset; location.hash = "explore"; };
  el.querySelector("#s").onsubmit = e => { e.preventDefault(); find({ q: e.target.q.value }); };
  el.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => find({ cat: b.dataset.cat }));
  await Promise.all([homeProducts(el.querySelector("#new"), db), storeList(el.querySelector("#stores"), db)]);
}

export async function merchantHome(el, db, user) {
  const store = ok(await db.from("stores").select("*, countries(currency)").eq("owner_id", user.id).maybeSingle());
  if (!store) return void (el.innerHTML = `<main><div class="banner"><h2>Set up your store</h2><p>Add your details to start selling.</p><a class="btn" href="#mystore">Start</a></div></main>`);
  const orders = ok(await db.from("orders").select("status,total").eq("store_id", store.id));
  const products = ok(await db.from("products").select("id").eq("store_id", store.id));
  const ratings = products.length ? ok(await db.from("reviews").select("rating").in("product_id", products.map(p => p.id))) : [];
  const sales = orders.filter(o => o.status === "Delivered").reduce((t, o) => t + Number(o.total), 0);
  const pending = orders.filter(o => o.status === "Pending").length;
  const logo = store.logo_path ? db.storage.from("store-images").getPublicUrl(store.logo_path).data.publicUrl : "icon.png";
  el.innerHTML = `<main><a class="card row" href="#store/${esc(store.slug)}"><img class="avatar" alt="" src="${esc(logo)}"><span><strong>${esc(store.name)}</strong><br><small>${store.suspended ? "Suspended" : store.published ? "Live · view storefront" : "Draft"}</small></span></a>
    <div class="stats"><div><strong>${esc(store.countries?.currency)} ${sales.toLocaleString()}</strong>Delivered sales</div><div><strong>${orders.length}</strong>Total orders</div>
    <div><strong>${products.length}</strong>Products</div><div><strong>${ratings.length ? (ratings.reduce((t, r) => t + r.rating, 0) / ratings.length).toFixed(1) + " ★" : "–"}</strong>Rating</div></div>
    <p id="sub"></p><div class="card menu">${menu()}</div></main>`;
  if (pending) { const tab = document.querySelector('#tabs a[href="#sales"]'); if (tab) tab.dataset.n = pending; }
  await expiryNotice(el.querySelector("#sub"), db, user);
}

export function accountPage(el, user, profile, logout) {
  el.innerHTML = `<main><h1>Account</h1><div class="card"><strong>${esc(profile.full_name)}</strong><br>${esc(user.email)}<br>${esc(profile.phone)}</div>
    <div class="card menu">${menu()}<a href="#terms">Terms</a><a href="#privacy">Privacy</a><button>Log out</button></div></main>`;
  el.querySelector("button").onclick = logout;
}
