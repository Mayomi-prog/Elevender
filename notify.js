import { icon } from "./shell.js";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export async function bell(nav, db) {
  nav.querySelector("#bell")?.remove();
  nav.insertAdjacentHTML("afterbegin", `<a id="bell" class="ib" href="#alerts" aria-label="Alerts">${icon("bell")}</a>`);
  const link = nav.querySelector("#bell");
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("read", false);
  if (count) link.dataset.n = count;
}

export async function alertsPage(el, db) {
  const { data, error } = await db.from("notifications").select("*").order("id", { ascending: false }).limit(50);
  if (error) throw error;
  el.innerHTML = `<main><h1>Alerts</h1>${data.map(n => `<p class="card">${n.read ? "" : "<strong>New: </strong>"}<a href="#" data-go="${esc(n.link)}">${esc(n.message)}</a><br><small>${when(n.created_at)}</small></p>`).join("") || "<p>No alerts yet.</p>"}</main>`;
  el.querySelectorAll("[data-go]").forEach(a => a.onclick = e => { e.preventDefault(); openAlert(a.dataset.go); });
  const unread = data.filter(n => !n.read).map(n => n.id);
  if (unread.length) await db.from("notifications").update({ read: true }).in("id", unread);
  const bellLink = document.getElementById("bell");
  if (bellLink) delete bellLink.dataset.n;
}