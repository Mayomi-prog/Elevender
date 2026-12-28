const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const stars = n => "★".repeat(n) + "☆".repeat(5 - n);

export async function reviews(el, db, id, user, roles) {
  el.querySelector("#reviews")?.remove();
  const list = ok(await db.from("reviews").select("id,rating,comment,name,created_at").eq("product_id", id).order("id", { ascending: false }).limit(200));
  const bought = user && ok(await db.from("orders").select("id, order_items!inner(product_id)").eq("shopper_id", user.id).eq("status", "Delivered").eq("order_items.product_id", id).limit(1)).length;
  const moderator = roles.some(r => ["super_admin", "platform_admin", "moderator"].includes(r));
  const average = list.reduce((t, r) => t + r.rating, 0) / list.length;
  el.insertAdjacentHTML("beforeend", `<div id="reviews"><h2>Reviews</h2><p>${list.length ? `<strong>${average.toFixed(1)} out of 5</strong> from ${list.length} review(s)` : "No reviews yet."}</p>
    ${bought ? `<form class="card"><label>Your rating<select name="rating">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${stars(n)}</option>`).join("")}</select></label>
      <label>Comment (optional)<textarea name="comment" rows="3" maxlength="1000"></textarea></label><button class="btn">Save review</button></form>` : "<p><small>You can review this product after your order is delivered.</small></p>"}
    ${list.map(r => `<div class="card">${stars(r.rating)}<br>${esc(r.comment)}<br><small>${esc(r.name)}, ${new Date(r.created_at).toLocaleDateString()}</small>${moderator ? `<br><button class="btn alt" data-review="${r.id}">Remove</button>` : ""}</div>`).join("")}</div>`);
  const box = el.querySelector("#reviews"), form = box.querySelector("form");
  const act = async fn => { try { ok(await fn()); await reviews(el, db, id, user, roles); } catch (e) { alert(e.message); } };
  if (form) form.onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    act(() => db.rpc("add_review", { p_product: +id, p_rating: +v.rating, p_comment: v.comment }));
  };
  box.querySelectorAll("[data-review]").forEach(b => b.onclick = async () => {
    if (await ask("Remove this review?")) act(() => db.from("reviews").delete().eq("id", b.dataset.review));
  });
}
