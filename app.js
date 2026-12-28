import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, CONTACT_EMAIL } from "./config.js";

import { storeForm, storeList, publicStore } from "./store.js";

import { manage, explore, storeProducts, productPage } from "./products.js";

import { cartButtons, cartPage, ordersPage } from "./orders.js";

import { expiryNotice, subscriptionPage, billingAdmin } from "./billing.js";

import { adminPage, helpPage } from "./admin.js";

import { bell, alertsPage } from "./notify.js";

import { legalPage } from "./legal.js";

import { reviews } from "./reviews.js";

import { live } from "./ui.js";

const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const app = document.getElementById("app");
const nav = document.getElementById("nav");
const contact = document.getElementById("contact");
CONTACT_EMAIL ? contact.href = "mailto:" + CONTACT_EMAIL : contact.remove();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let user = null, roles = [], profile = null, recovering = false;

const go = h => location.hash === "#" + h ? render() : (location.hash = h);
const say = text => { const m = document.querySelector(".msg"); if (m) m.textContent = text; };
const field = (label, name, type = "text", extra = "") =>
  `<label>${label}<input name="${name}" type="${type}" required ${extra}></label>`;
const form = (title, body, button, after = "") =>
  `<main><form class="card form"><h2>${title}</h2>${body}<button class="btn">${button}</button><p class="msg" role="status"></p>${after}</form></main>`;

function onSubmit(handler) {
  const f = app.querySelector("form");
  f.onsubmit = async e => {
    e.preventDefault();
    const button = f.querySelector("button");
    button.disabled = true; say("Please wait…");
    try { await handler(Object.fromEntries(new FormData(f))); }
    catch (err) { say(err.message); }
    button.disabled = false;
  };
}
const check = ({ data, error }) => { if (error) throw error; return data; };

async function load(session) {
  user = session?.user ?? null; roles = []; profile = null;
  if (!user) return;
  profile = check(await db.from("profiles").select("*").single());
  roles = check(await db.from("user_roles").select("role")).map(r => r.role);
}

async function choose(role) {
  if (!roles.includes(role)) {
    check(await db.from("user_roles").insert({ user_id: user.id, role }));
    roles.push(role);
  }
  go(role);
}

async function landing() {
  const cats = check(await db.from("categories").select("name").order("id"));
  app.innerHTML = `
  <section class="hero"><h1>Elevate your <span>business.</span></h1>
    <p>Open your own shop on Elevender without building a website, or discover merchants and order from them directly.</p>
    <nav><button class="btn" data-start="merchant">Start Selling</button><button class="btn alt" data-start="shopper">Start Shopping</button></nav>
    <div class="address"><label>See your shop’s address<input id="shop" placeholder="Type your shop name"></label><output id="url">${esc(location.host)}/#store/your-shop</output></div>
  </section>
  <section><h2>How it works</h2><ol><li>Create one account.</li><li>Choose to sell or shop. You can do both.</li><li>Merchants list products; shoppers order and pay the merchant directly.</li></ol>
    <div class="grid"><div class="card"><h3>For merchants</h3><p>Your own store page, your prices, and your own delivery terms.</p></div>
    <div class="card"><h3>For shoppers</h3><p>See delivery fees and times before ordering, and deal with the merchant directly.</p></div></div></section>
  <section><h2>Popular categories</h2><ul class="tags">${cats.map(c => `<li>${esc(c.name)}</li>`).join("")}</ul>
    <h2>New stores</h2><div id="stores"></div>
    <h2>Questions</h2>
    <details><summary>Does Elevender deliver orders?</summary><p>No. Each merchant arranges their own delivery.</p></details>
    <details><summary>Who receives my payment?</summary><p>The merchant. Elevender does not collect purchase money.</p></details>
    <details><summary>Can one account sell and shop?</summary><p>Yes. Switch at any time without logging out.</p></details></section>`;
  storeList(app.querySelector("#stores"), db).catch(console.error);
  app.querySelector("#shop").oninput = e => {
    const slug = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    app.querySelector("#url").textContent = `${location.host}/#store/${slug || "your-shop"}`;
  };
  app.querySelectorAll("[data-start]").forEach(b => b.onclick = () =>
    user ? choose(b.dataset.start).catch(e => alert(e.message)) : go("signup"));
}

async function signup() {
  const countries = check(await db.from("countries").select("*").order("name"));
  app.innerHTML = form("Create your account",
    field("Full name", "full_name", "text", "maxlength=120") + field("Email", "email", "email") +
    `<label>Country<select name="country_code">${countries.map(c => `<option value="${esc(c.code)}">${esc(c.name)} (${esc(c.dial_code)})</option>`).join("")}</select></label>` +
    field("Phone, with country code", "phone", "tel", 'pattern="\\+[0-9 ]{8,18}" placeholder="+211 …"') +
    field("Password (10 characters or more)", "password", "password", "minlength=10") +
    field("Confirm password", "confirm", "password", "minlength=10") +
    `<label><input type="checkbox" name="accept" required style="width:auto"> I accept the <a href="#terms" target="_blank">Terms</a> and <a href="#privacy" target="_blank">Privacy Policy</a></label>`,
    "Create account", `<a href="#login">I already have an account</a>`);
  onSubmit(async ({ email, password, confirm, accept, ...data }) => {
    data.accepted_terms_at = new Date().toISOString();
    if (password !== confirm) throw new Error("The passwords do not match.");
    check(await db.auth.signUp({ email, password, options: { data, emailRedirectTo: location.origin + location.pathname } }));
    say("Check your email and open the link to activate your account.");
  });
}

function login() {
  app.innerHTML = form("Log in", field("Email", "email", "email") + field("Password", "password", "password"), "Log in",
    `<button type="button" class="btn alt" id="forgot">Reset password</button> <a href="#signup">Create account</a>`);
  onSubmit(async v => {
    const { session } = check(await db.auth.signInWithPassword(v));
    await load(session);
    go(roles.includes("merchant") ? "merchant" : roles.includes("shopper") ? "shopper" : "roles");
  });
  app.querySelector("#forgot").onclick = async () => {
    const email = app.querySelector("[name=email]").value;
    if (!email) return say("Enter your email above, then choose Reset password.");
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    say(error ? error.message : "If that email has an account, a reset link is on its way.");
  };
}

function reset() {
  app.innerHTML = form("Set a new password", field("New password", "password", "password", "minlength=10"), "Save password");
  onSubmit(async v => { check(await db.auth.updateUser(v)); recovering = false; go("roles"); });
}

function rolePage() {
  const card = (role, title, text, button) =>
    `<div class="card"><h2>${title}</h2><p>${text}</p><button class="btn" data-role="${role}">${button}</button></div>`;
  app.innerHTML = `<main><h1>What brings you to Elevender?</h1><div class="grid">
    ${card("merchant", "I want to sell", "Create your online store, showcase your products, reach more customers, and grow your business.", "Start Selling")}
    ${card("shopper", "I want to shop", "Discover amazing products, explore businesses, and shop from merchants around you.", "Start Shopping")}
  </div><p class="msg" role="status"></p></main>`;
  app.querySelectorAll("[data-role]").forEach(b => b.onclick = () => choose(b.dataset.role).catch(e => say(e.message)));
}

function dashboard(role) {
  const other = role === "merchant" ? "shopper" : "merchant";
  const label = other === "shopper" ? "Switch to Shopping" : roles.includes("merchant") ? "Switch to Merchant Dashboard" : "Become a Merchant";
  app.innerHTML = `<main><h1>${role === "merchant" ? "Merchant" : "Shopper"} dashboard</h1>
    <div class="card"><p>Welcome, ${esc(profile.full_name)}.</p>
    <button class="btn" id="switch">${label}</button><p class="msg" role="status"></p></div><p><a class="btn" href="#${role === "merchant" ? "products" : "explore"}">${role === "merchant" ? "My products" : "Explore products"}</a> <a class="btn alt" href="#${role === "merchant" ? "sales" : "orders"}">${role === "merchant" ? "Orders received" : "My orders"}</a></p><p id="sub"></p><div id="area">Loading…</div></main>`;
  const area = app.querySelector("#area");
  if (role === "merchant") expiryNotice(app.querySelector("#sub"), db, user).catch(console.error);
  (role === "merchant" ? storeForm(area, db, user) : storeList(area, db)).catch(e => area.textContent = e.message);
  app.querySelector("#switch").onclick = () => choose(other).catch(e => say(e.message));
}

async function render() {
  const page = location.hash.slice(1);
  live(db, user?.id, async safe => {
    bell(nav, db).catch(console.error);
    if (!safe || !/^#(orders|sales|help|alerts|admin|billing|subscription|explore|product\/|store\/)/.test(location.hash)) return;
    const y = scrollY; await render(); scrollTo(0, y);
  });
  nav.innerHTML = `<a href="#explore">Explore</a><a href="#cart">Cart</a>` + (user
    ? `<a href="#home">Home</a><a href="#help">Help</a>${roles.some(r => ["super_admin", "platform_admin", "moderator", "merchant_support"].includes(r)) ? `<a href="#admin">Admin</a>` : ""}${roles.some(r => r === "super_admin" || r === "finance_admin") ? `<a href="#billing">Billing</a>` : ""}<a href="#roles">Sell or shop</a><button class="btn alt" id="out">Log out</button>`
    : `<a href="#login">Log in</a><a class="btn" href="#signup">Sign up</a>`);
  if (user) bell(nav, db).catch(console.error);
  const out = document.getElementById("out");
  if (out) out.onclick = async () => { await db.auth.signOut(); await load(null); go("home"); };
  try {
    if (recovering) return reset();
    if (page === "terms" || page === "privacy")
      return legalPage(app, page);
    if (page.startsWith("store/")) {
      await publicStore(app, db, page.slice(6));
      const main = app.querySelector("main");
      return await storeProducts(main, db, page.slice(6));
    }
    if (page.startsWith("product/")) {
      await productPage(app, db, page.slice(8));
      const main = app.querySelector("main");
      await cartButtons(main, db, page.slice(8));
      return await reviews(main, db, page.slice(8), user, roles);
    }
    if (page === "subscription" || page === "billing") {
      if (!user || profile.status !== "active") return go("login");
      return await (page === "billing" ? billingAdmin(app, db) : subscriptionPage(app, db, user));
    }
    if (page === "admin" || page === "help") {
      if (!user) return go("login");
      return await (page === "admin" ? adminPage(app, db, roles) : helpPage(app, db, user));
    }
    if (page === "alerts") {
      if (!user) return go("login");
      return await alertsPage(app, db);
    }
    if (page === "cart") return await cartPage(app, db, user, profile);
    if (page === "orders" || page === "sales") {
      if (!user) return go("login");
      return await ordersPage(app, db, user, page === "sales");
    }
    if (page === "explore") return await explore(app, db);
    if (page === "products") {
      if (!user || !roles.includes("merchant") || profile.status !== "active") return go("roles");
      return await manage(app, db, user);
    }
    if (user && (page === "signup" || page === "login"))
      return location.replace(roles.includes("merchant") ? "#merchant" : roles.includes("shopper") ? "#shopper" : "#roles");
    if (page === "signup") return await signup();
    if (page === "login") return login();
    if (["roles", "merchant", "shopper"].includes(page)) {
      if (!user) return go("login");
      if (profile.status !== "active") return void (app.innerHTML = `<main><h1>This account is ${esc(profile.status)}</h1><p>Contact support for help.</p></main>`);
      return page !== "roles" && roles.includes(page) ? dashboard(page) : rolePage();
    }
    await landing();
  } catch (err) {
    app.innerHTML = `<main><h1>Elevender could not load this page</h1><p>${esc(err.message)}. Check config.js and your connection, then reload.</p></main>`;
  }
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") recovering = true;
  if (event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY")
    setTimeout(async () => { await load(session).catch(console.error); render(); });
});
addEventListener("hashchange", render);
