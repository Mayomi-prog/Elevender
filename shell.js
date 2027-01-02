import { toast } from "./ui.js";
document.head.insertAdjacentHTML("beforeend", `<link rel="stylesheet" href="theme.css">`);
const P = { home: "M3 11l9-8 9 8v10h-6v-6H9v6H3z", search: "M11 4a7 7 0 100 14 7 7 0 000-14zm5 12l5 5", cart: "M3 4h3l2 11h10l3-8H7M9 20h.1M17 20h.1", bag: "M5 8h14l-1 13H6zM9 8a3 3 0 016 0", user: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-5 15-5 16 0", box: "M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8", store: "M4 10v11h16V10M3 10l2-6h14l2 6z", menu: "M4 6h16M4 12h16M4 18h16", bell: "M6 17V10a6 6 0 0112 0v7l2 1H4zM10 21h4" };
export const icon = n => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const cart = () => { try { return JSON.parse(localStorage.getItem("cart")) || []; } catch { return []; } };
let mode, ctx;

function badges() {
  const n = cart().reduce((t, i) => t + i.qty, 0);
  document.querySelectorAll("[data-cart]").forEach(a => n ? a.dataset.n = n : delete a.dataset.n);
}
const link = ([href, ic, label]) => `<a href="#${href}" class="${location.hash === "#" + href ? "on" : ""}">${icon(ic)}${label}</a>`;

export const menu = () => {
  const has = (...r) => ctx.roles.some(x => r.includes(x));
  const items = mode === "merchant" ? [["finance", "bag", "Finance"], ["subscription", "cart", "Subscription"]] : [];
  items.push(["help", "user", "Help & support"]);
  if (has("super_admin", "platform_admin", "moderator", "merchant_support")) items.push(["admin", "box", "Admin"]);
  if (has("super_admin", "finance_admin")) items.push(["billing", "bag", "Billing"], ["revenue", "bag", "Platform finance"]);
  return items.map(link).join("");
};

export function shell(nav, options) {
  ctx = options;
  const { user, roles, page, logout, choose } = ctx;
  if (/^(merchant|sales|products|mystore|subscription|finance)$/.test(page)) mode = "merchant";
  else if (/^(shopper|explore|cart|orders|product\/|store\/)/.test(page) || !mode) mode = /^(shopper|explore|cart|orders|product\/|store\/)/.test(page) || !roles.includes("merchant") ? "shopper" : "merchant";
  document.body.classList.toggle("app", !!user);
  document.getElementById("menu")?.remove(); document.getElementById("tabs")?.remove(); document.getElementById("drawer")?.remove(); document.getElementById("mode")?.remove();
  const logo = document.querySelector("header .logo");
  logo.href = user ? `#${mode}` : "#home";
  if (!user) {
    nav.innerHTML = `<a class="ib" href="#cart" data-cart aria-label="Cart">${icon("cart")}</a><a href="#login">Log in</a><a class="btn" href="#signup">Sign up</a>`;
    return badges();
  }
  const other = mode === "merchant" ? "shopper" : "merchant";
  nav.innerHTML = `<button class="btn alt" data-switch>${mode === "merchant" ? "Shop" : "Sell"}</button>`;
  nav.querySelector("[data-switch]").onclick = () => choose(other);
  logo.insertAdjacentHTML("beforebegin", `<button class="ib" id="menu" aria-label="Menu">${icon("menu")}</button>`);
  if (mode === "merchant") logo.insertAdjacentHTML("beforeend", `<small id="mode">Merchant</small>`);
  document.body.insertAdjacentHTML("beforeend", `<div id="tabs">${(mode === "merchant"
    ? [["merchant", "home", "Dashboard"], ["sales", "bag", "Orders"], ["mystore", "store", "My store"], ["account", "user", "Account"]]
    : [["shopper", "home", "Home"], ["explore", "search", "Explore"], ["cart", "cart", "Cart"], ["orders", "bag", "Orders"], ["account", "user", "Account"]]).map(link).join("")}</div><dialog id="drawer">${menu()}<div class="menu"><button data-out>Log out</button></div></dialog>`);
  document.querySelector('#tabs a[href="#cart"]')?.setAttribute("data-cart", "");
  const drawer = document.getElementById("drawer");
  document.getElementById("menu").onclick = () => drawer.showModal();
  drawer.onclick = e => { if (e.target === drawer || e.target.closest("a")) drawer.close(); };
  drawer.querySelector("[data-out]").onclick = () => { drawer.close(); logout(); };
  badges();
}

addEventListener("click", e => {
  const b = e.target.closest?.("[data-add]");
  if (b) {
    const add = variation => {
      const list = cart(), id = +b.dataset.add, item = list.find(i => i.id === id && i.variation === variation);
      if (item) item.qty = Math.min(item.qty + 1, +b.dataset.stock); else list.push({ id, qty: 1, variation });
      try { localStorage.setItem("cart", JSON.stringify(list)); toast("Added to your cart"); } catch { toast("Your browser blocked the cart."); }
      badges();
    };
    const options = b.dataset.opt.split(",").map(v => v.trim()).filter(Boolean);
    if (!options.length) return add("");
    const d = document.createElement("dialog");
    d.append("Choose an option");
    [...options, "Cancel"].forEach((v, i) => d.append(Object.assign(document.createElement("button"), { type: "button", className: "pick", textContent: v, onclick: () => { d.remove(); if (i < options.length) add(v); } })));
    d.oncancel = () => d.remove();
    document.body.append(d); d.showModal();
  }
  setTimeout(badges);
});
