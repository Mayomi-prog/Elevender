import { storeForm, publicStore } from "./store.js";
import { manage } from "./products.js";

export async function myStorePage(el, db, user) {
  const load = async () => {
    const { data, error } = await db.from("stores").select("slug").eq("owner_id", user.id).maybeSingle();
    if (error) throw error;
    return data;
  };
  let store = await load();
  el.innerHTML = `<main><p><button class="btn" id="settings">Store settings</button> <a class="btn alt" id="view">View as shopper</a></p>
    <div id="form" class="card" hidden></div><div id="preview"></div><div id="products"></div></main>`;
  const $ = id => el.querySelector("#" + id);
  const show = async () => {
    store = await load();
    $("view").hidden = !store;
    if (!store) return;
    $("view").href = "#store/" + store.slug;
    await publicStore($("preview"), db, store.slug);
    await manage($("products"), db, user);
  };
  const open = async () => {
    $("form").hidden = false;
    $("settings").textContent = "Done";
    await storeForm($("form"), db, user);
  };
  $("settings").onclick = async () => {
    if ($("form").hidden) return open();
    $("form").hidden = true;
    $("settings").textContent = "Store settings";
    await show();
  };
  await show();
  if (!store) await open();
}
