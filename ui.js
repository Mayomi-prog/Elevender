document.head.insertAdjacentHTML("beforeend", `<style>select{display:none}.pick{display:block;width:100%;text-align:left;font:inherit;padding:11px;background:#fff;color:#172033;border:1px solid #cbd3e1;border-radius:8px}
dialog{border:0;border-radius:16px;padding:16px;width:min(92vw,420px);max-height:80vh}dialog::backdrop{background:#101c3599}dialog button{margin:4px 4px 0 0}
#toasts{position:fixed;top:12px;left:12px;right:12px;z-index:50}.toast{background:#101C35;color:#fff;border-left:5px solid #19A77A;border-radius:10px;padding:12px;margin:0 auto 8px;max-width:420px}</style>`);
document.body.insertAdjacentHTML("beforeend", `<div id="toasts" popover="manual" role="status" style="border:0;background:none;padding:0;margin:0;width:auto;bottom:auto"></div>`);
const toasts = document.getElementById("toasts");
window.openAlert = link => {
  if (link === "admin") window.adminTab = "tickets";
  if (location.hash === "#" + link) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = link;
};
addEventListener("click", e => {
  if (e.target.closest?.('a[href^="#"]')?.hash === location.hash && location.hash) dispatchEvent(new HashChangeEvent("hashchange"));
});
export function toast(text, link) {
  const t = Object.assign(document.createElement("div"), { className: "toast", textContent: text });
  if (typeof link === "string") t.onclick = () => openAlert(link);
  toasts.append(t); toasts.showPopover?.();
  setTimeout(() => { t.remove(); if (!toasts.children.length) toasts.hidePopover?.(); }, 5000);
}
window.alert = toast;
window.when = d => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function box(title, build) {
  return new Promise(done => {
    const d = document.createElement("dialog");
    d.append(Object.assign(document.createElement("p"), { textContent: title }));
    const close = value => { d.close(); d.remove(); done(value); };
    build(d, close);
    d.oncancel = () => close(null);
    document.body.append(d); d.showModal();
  });
}
const button = (parent, text, fn, cls = "btn alt") => parent.append(Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: text, onclick: fn }));
window.ask = title => box(title, (d, close) => { button(d, "Yes", () => close(true), "btn"); button(d, "No", () => close(false)); });
window.askText = title => box(title, (d, close) => {
  const input = document.createElement("textarea"); input.rows = 3; input.style.width = "100%"; d.append(input);
  button(d, "Send", () => close(input.value.trim()), "btn"); button(d, "Cancel", () => close(null));
});

function enhance(select) {
  if (select.dataset.done) return;
  select.dataset.done = 1;
  const b = document.createElement("button"); b.type = "button"; b.className = "pick";
  const show = () => b.textContent = (select.selectedOptions[0]?.textContent ?? "Choose") + " ▾";
  b.onclick = () => box("Choose one", (d, close) => [...select.options].forEach(o => button(d, o.textContent, () => {
    select.value = o.value; show(); select.dispatchEvent(new Event("change", { bubbles: true })); close();
  }, "pick")));
  show(); select.after(b);
}
new MutationObserver(() => document.querySelectorAll("select").forEach(enhance)).observe(document.body, { childList: true, subtree: true });

let dirty = false, channel, current, timer, poll;
addEventListener("input", () => dirty = true);
addEventListener("change", () => dirty = true);
addEventListener("submit", () => dirty = false, true);
addEventListener("hashchange", () => dirty = false);

export function live(db, userId, refresh) {
  if (userId === current) return;
  current = userId;
  if (channel) db.removeChannel(channel);
  channel = null;
  clearInterval(poll);
  if (!userId) return;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(!dirty && !document.querySelector("dialog[open]") && !document.activeElement?.matches("input,textarea")), 500);
  };
  let seen = null;
  const check = async () => {
    if (document.hidden || current !== userId) return;
    const { data } = await db.from("notifications").select("id,message,link").order("id", { ascending: false }).limit(5);
    if (!data) return;
    const fresh = seen === null ? [] : data.filter(n => n.id > seen);
    seen = Math.max(seen ?? 0, ...data.map(n => n.id));
    fresh.forEach(n => toast(n.message, n.link));
    if (fresh.length) changed();
  };
  check();
  poll = setInterval(check, 8000);
  db.auth.getSession().then(({ data: auth }) => {
  if (current !== userId) return;
  db.realtime.setAuth(auth.session?.access_token);
  channel = db.channel("live").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, check);
  ["orders", "tickets", "stores", "products", "invoices", "subscriptions", "reviews"].forEach(table => channel.on("postgres_changes", { event: "*", schema: "public", table }, changed));
  channel.subscribe();
  });
}
