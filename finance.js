const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };

function chart(title, rows) {
  const now = new Date();
  const months = [5, 4, 3, 2, 1, 0].map(i => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
  const currencies = [...new Set(rows.map(r => r.currency))];
  return `<h2>${title}</h2>` + (currencies.map(c => {
    const mine = rows.filter(r => r.currency === c);
    const values = months.map(m => mine.filter(r => r.month === m.toISOString().slice(0, 7)).reduce((t, r) => t + Number(r.total), 0));
    const max = Math.max(...values, 1);
    return `<div class="card"><small>${esc(c)}, all time</small><br><strong>${mine.reduce((t, r) => t + Number(r.total), 0).toLocaleString()}</strong>
      <div class="bars">${values.map((v, i) => `<div><small>${v ? v.toLocaleString("en", { notation: "compact" }) : ""}</small><i style="height:${v / max * 100}px"></i><span>${months[i].toLocaleString("en", { month: "short", timeZone: "UTC" })}</span></div>`).join("")}</div></div>`;
  }).join("") || "<p class='card'>Nothing recorded yet.</p>");
}

export async function financePage(el, db, user, platform) {
  let html;
  if (platform) {
    const rows = ok(await db.rpc("finance_report"));
    html = chart("Subscription income", rows.filter(r => r.kind === "billing")) + chart("Delivered sales by all merchants", rows.filter(r => r.kind === "sales"));
  } else {
    const store = ok(await db.from("stores").select("id").eq("owner_id", user.id).maybeSingle());
    const orders = store ? ok(await db.from("orders").select("currency,total,created_at").eq("store_id", store.id).eq("status", "Delivered")) : [];
    html = chart("Delivered sales", orders.map(o => ({ ...o, month: o.created_at.slice(0, 7) })));
  }
  el.innerHTML = `<main><h1>${platform ? "Platform finance" : "Finance"}</h1><p><small>Last 6 months by order or payment date. Sales include delivery fees.</small></p>${html}</main>`;
}
