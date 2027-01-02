const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const url = (db, p) => p ? db.storage.from("store-images").getPublicUrl(p).data.publicUrl : "";
document.head.insertAdjacentHTML("beforeend", "<style>textarea{width:100%;font:inherit;padding:11px;border:1px solid #cbd3e1;border-radius:8px}.cover{width:100%;height:160px;object-fit:cover;border-radius:12px}.pic{width:80px;height:80px;object-fit:cover;border-radius:12px}</style>");

export async function shrink(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("Could not read that photo.")), "image/jpeg", 0.82));
}

export async function storeForm(el, db, user) {
  const s = ok(await db.from("stores").select("*").eq("owner_id", user.id).maybeSingle()) || {};
  const cats = ok(await db.from("categories").select("id,name").order("id"));
  const countries = ok(await db.from("countries").select("code,name,currency").order("name"));
  const input = (label, n, extra = "maxlength=200") => `<label>${label}<input name="${n}" value="${esc(s[n])}" ${extra}></label>`;
  const area = (label, n) => `<label>${label}<textarea name="${n}" rows="3" maxlength="1000">${esc(s[n])}</textarea></label>`;
  const select = (label, n, list, key) => `<label>${label}<select name="${n}">${list.map(o => `<option value="${esc(o[key])}" ${o[key] == s[n] ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label>`;
  const file = (label, n) => `<label>${label} (JPG, PNG or WebP)<input type="file" name="${n}" accept="image/jpeg,image/png,image/webp"></label>`;
  el.innerHTML = `<h2>Store settings</h2>
    <p>${s.suspended ? "Your store is suspended." : s.published ? `Live: <a href="#store/${esc(s.slug)}">view your store</a>` : "Not published yet. Save a draft and continue any time."}</p>
    <form>${input("Store name", "name", "required minlength=2 maxlength=80")}${area("Business description", "description")}
    ${select("Category", "category_id", cats, "id")}${select("Country", "country_code", countries, "code")}
    ${input("City or town", "city")}${input("Business address or area", "address")}
    ${input("Public phone", "phone", "type=tel maxlength=30")}${input("Public email", "email", "type=email maxlength=200")}
    ${input("Opening hours", "hours")}${area("Delivery areas", "delivery_areas")}
    ${input("Delivery fee, in your country’s currency", "delivery_fee", "type=number min=0 step=0.01")}
    ${input("Delivery time", "delivery_time")}${area("Delivery policy", "delivery_policy")}
    ${file("Logo", "logo")}${file("Cover image", "cover")}
    <button class="btn alt" value="draft">Save draft</button> <button class="btn" value="publish">Save and publish</button>
    <p class="msg" role="status"></p></form>`;
  const form = el.querySelector("form"), msg = form.querySelector(".msg");
  form.onsubmit = async e => {
    e.preventDefault();
    const data = new FormData(form), publish = e.submitter?.value === "publish";
    const row = { published: publish };
    for (const [k, v] of data) if (!(v instanceof File)) row[k] = v.trim() || null;
    row.description ??= "";
    msg.textContent = "Saving…";
    try {
      if (publish && !(row.description && row.city && row.phone && row.delivery_areas))
        throw new Error("To publish, add a description, city, phone and delivery areas.");
      for (const n of ["logo", "cover"]) {
        const f = data.get(n);
        if (!f?.size) continue;
        const path = `${user.id}/${n}-${Date.now()}`;
        ok(await db.storage.from("store-images").upload(path, await shrink(f), { contentType: "image/jpeg" }));
        row[n + "_path"] = path;
      }
      if (s.id) ok(await db.from("stores").update(row).eq("id", s.id));
      else {
        row.slug = row.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50).replace(/^-|-$/g, "") || "shop-" + Date.now();
        ok(await db.from("stores").insert(row));
      }
      await storeForm(el, db, user);
      el.querySelector(".msg").textContent = publish ? "Published." : "Draft saved.";
    } catch (err) {
      msg.textContent = err.code === "23505" ? "That store name is already taken." : err.message;
    }
  };
}

export async function storeList(el, db) {
  const list = ok(await db.from("stores").select("slug,name,city").eq("published", true).eq("suspended", false).order("created_at", { ascending: false }).limit(12));
  el.innerHTML = list.length ? `<div class="grid">${list.map(s => `<a class="card" href="#store/${esc(s.slug)}"><strong>${esc(s.name)}</strong><br>${esc(s.city)}</a>`).join("")}</div>` : "<p>No stores are published yet.</p>";
}

export async function publicStore(el, db, slug) {
  const s = ok(await db.from("stores").select("*, categories(name), countries(name,currency)").eq("slug", slug).maybeSingle());
  if (!s) return void (el.innerHTML = "<main><h1>Store not found</h1></main>");
  const line = (label, v) => v === null || v === "" ? "" : `<p><strong>${label}:</strong> ${esc(v)}</p>`;
  el.innerHTML = `<main>${s.published ? "" : "<p><strong>Preview: only you can see this.</strong></p>"}
    ${s.cover_path ? `<img class="cover" alt="" src="${esc(url(db, s.cover_path))}">` : `<div class="cover banner"></div>`}
    <img class="pic" alt="" src="${s.logo_path ? esc(url(db, s.logo_path)) : "icon.png"}">
    <h1>${esc(s.name)}</h1><p>${esc([s.categories?.name, s.city, s.countries?.name].filter(Boolean).join(" · "))}</p><p>${esc(s.description)}</p>
    ${s.phone ? `<p><a class="btn" href="tel:${esc(s.phone)}">Call store</a></p>` : ""}
    <details class="card"><summary>Delivery and store information</summary>${line("Address", s.address)}${line("Phone", s.phone)}${line("Email", s.email)}${line("Hours", s.hours)}
    ${line("Delivery areas", s.delivery_areas)}${line("Delivery fee", s.delivery_fee === null ? "" : `${s.countries?.currency ?? ""} ${s.delivery_fee}`)}${line("Delivery time", s.delivery_time)}${line("Policy", s.delivery_policy)}</details></main>`;
}
