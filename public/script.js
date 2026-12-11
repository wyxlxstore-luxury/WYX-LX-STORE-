const SUPABASE_URL = "https://soufkkqduftaqgmbhlau.supabase.co";
const SUPABASE_PUBLIC_KEY = "sb_publishable_u2r4YcY3FWpX4ce0-x-8xw_wERA4ySI";

const demoProducts = [
  { id: "demo-1", name: "Écouteurs Nova X", category: "TECHNOLOGIE", price: 85, icon: "🎧", image: "" },
  { id: "demo-2", name: "Sneakers Galaxy", category: "MODE & STYLE", price: 120, icon: "👟", image: "" },
  { id: "demo-3", name: "Montre Éclipse", category: "ACCESSOIRES", price: 160, icon: "⌚", image: "" },
  { id: "demo-4", name: "Parfum Étoile", category: "BEAUTÉ", price: 95, icon: "🧴", image: "" },
  { id: "demo-5", name: "Sac Orion", category: "MODE & STYLE", price: 110, icon: "👜", image: "" },
  { id: "demo-6", name: "Lampe Aurora", category: "MAISON", price: 70, icon: "💡", image: "" }
];

let storeCurrency = "HTG";
let activeProducts = [...demoProducts];
let cart = [];

const money = (n) => `${Number(n || 0).toLocaleString("fr-FR")} ${storeCurrency}`;
const grid = document.getElementById("productGrid");

function isSafeImageUrl(url) {
  if (!url || typeof url !== "string") return false;
  return url.startsWith("https://") || url.startsWith("http://") || url.startsWith("/");
}

function renderProducts() {
  if (!grid) return;
  grid.textContent = "";

  for (const p of activeProducts) {
    const card = document.createElement("article");
    card.className = "product-card";

    const visual = document.createElement("div");
    visual.className = "product-visual";
    if (isSafeImageUrl(p.image)) {
      const img = document.createElement("img");
      img.src = p.image;
      img.alt = p.name;
      img.referrerPolicy = "no-referrer";
      visual.appendChild(img);
    } else {
      visual.textContent = p.icon || "✦";
    }

    const info = document.createElement("div");
    info.className = "product-info";

    const cat = document.createElement("small");
    cat.textContent = p.category;

    const title = document.createElement("h3");
    title.textContent = p.name;

    const row = document.createElement("div");
    row.className = "product-row";

    const price = document.createElement("strong");
    price.textContent = money(p.price);

    const btn = document.createElement("button");
    btn.className = "add-button";
    btn.dataset.add = String(p.id);
    btn.textContent = "+ AJOUTER";

    row.appendChild(price);
    row.appendChild(btn);
    info.appendChild(cat);
    info.appendChild(title);
    info.appendChild(row);
    card.appendChild(visual);
    card.appendChild(info);
    grid.appendChild(card);
  }
}

function renderCart() {
  document.getElementById("cartCount").textContent = cart.reduce((s, p) => s + p.qty, 0);
  const itemsEl = document.getElementById("cartItems");
  itemsEl.textContent = "";

  if (!cart.length) {
    const empty = document.createElement("p");
    empty.className = "empty-cart";
    empty.textContent = "Votre panier est encore vide.";
    itemsEl.appendChild(empty);
  } else {
    for (const p of cart) {
      const line = document.createElement("div");
      line.className = "cart-line";

      const label = document.createElement("span");
      label.textContent = `${p.name} × ${p.qty}`;

      const total = document.createElement("strong");
      total.textContent = money(p.price * p.qty);

      const removeBtn = document.createElement("button");
      removeBtn.dataset.remove = String(p.id);
      removeBtn.textContent = "Retirer";

      line.appendChild(label);
      line.appendChild(total);
      line.appendChild(removeBtn);
      itemsEl.appendChild(line);
    }
  }

  document.getElementById("cartTotal").textContent = money(
    cart.reduce((s, p) => s + p.price * p.qty, 0)
  );
}

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2200);
}

async function syncStorefrontFromSupabase() {
  try {
    const apiRes = await fetch("/api/storefront", { cache: "no-store" });
    if (apiRes.ok) {
      const payload = await apiRes.json();
      if (payload && typeof payload.currency === "string" && payload.currency) {
        storeCurrency = payload.currency;
      }
      if (Array.isArray(payload?.products) && payload.products.length > 0) {
        activeProducts = payload.products.map((r) => ({
          id: String(r.id),
          name: String(r.name || "Produit WYX LX"),
          category: String(r.category || "TECHNOLOGIE"),
          price: Number(r.price ?? 0),
          icon: "✦",
          image: String(
            (Array.isArray(r.images) && r.images[0]) || r.image || ""
          ),
        }));
        renderProducts();
        renderCart();
        return;
      }
    }
  } catch {
    // Fallback to direct public Supabase REST below
  }

  const headers = {
    apikey: SUPABASE_PUBLIC_KEY,
    Authorization: `Bearer ${SUPABASE_PUBLIC_KEY}`,
  };

  try {
    const settingsRes = await fetch(
      `${SUPABASE_URL}/rest/v1/store_settings?id=eq.default&select=currency`,
      { headers }
    );
    if (settingsRes.ok) {
      const rows = await settingsRes.json();
      if (Array.isArray(rows) && rows[0]?.currency) {
        storeCurrency = String(rows[0].currency);
      }
    }
  } catch {
    // Keep default HTG currency
  }

  const endpoints = [
    `${SUPABASE_URL}/rest/v1/products?status=eq.active&select=id,name,category,price,image_url,images&order=updated_at.desc`,
    `${SUPABASE_URL}/rest/v1/product?select=*`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) continue;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        activeProducts = rows
          .filter((r) => !r.status || r.status === "active")
          .map((r) => ({
            id: String(r.id),
            name: String(r.name || r.title || "Produit WYX LX"),
            category: String(r.category || r.categorie || "TECHNOLOGIE"),
            price: Number(r.price ?? r.prix ?? 0),
            icon: "✦",
            image: String(
              (Array.isArray(r.images) && r.images[0]) ||
                r.image_url ||
                r.image ||
                ""
            ),
          }));
        if (activeProducts.length > 0) {
          renderProducts();
          renderCart();
        }
        return;
      }
    } catch {
      // Fallback gracefully
    }
  }
}

grid.addEventListener("click", (e) => {
  const id = e.target?.dataset?.add;
  if (!id) return;
  const p = activeProducts.find((x) => String(x.id) === String(id));
  if (!p) return;
  const existing = cart.find((x) => String(x.id) === String(id));
  existing ? existing.qty++ : cart.push({ ...p, qty: 1 });
  renderCart();
  toast(`${p.name} ajouté au panier`);
});

document.getElementById("cartItems").addEventListener("click", (e) => {
  const id = e.target?.dataset?.remove;
  if (!id) return;
  cart = cart.filter((p) => String(p.id) !== String(id));
  renderCart();
});

const drawer = document.getElementById("cartDrawer");
const overlay = document.getElementById("overlay");
function openCart() {
  drawer.classList.add("open");
  overlay.classList.add("show");
  drawer.setAttribute("aria-hidden", "false");
}
function closeCart() {
  drawer.classList.remove("open");
  overlay.classList.remove("show");
  drawer.setAttribute("aria-hidden", "true");
}
document.getElementById("cartOpen").addEventListener("click", openCart);
document.getElementById("cartClose").addEventListener("click", closeCart);
overlay.addEventListener("click", closeCart);
document
  .getElementById("checkout")
  .addEventListener("click", () =>
    toast("Le paiement sera configuré lors de la prochaine étape.")
  );

renderProducts();
renderCart();
syncStorefrontFromSupabase();

// Ambient star field
const canvas = document.getElementById("stars"),
  ctx = canvas.getContext("2d");
let stars = [];
function resize() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  stars = Array.from(
    { length: Math.min(110, Math.floor(innerWidth / 8)) },
    () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: Math.random() * 1.4 + 0.2,
      a: Math.random(),
      s: Math.random() * 0.008 + 0.002,
    })
  );
}
function draw() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const p of stars) {
    p.a += p.s;
    if (p.a > 1 || p.a < 0.15) p.s *= -1;
    ctx.fillStyle = `rgba(200,220,255,${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  requestAnimationFrame(draw);
}
addEventListener("resize", resize);
resize();
draw();

// Seasonal digital snow
const snow = document.getElementById("snow");
for (let i = 0; i < 32; i++) {
  const f = document.createElement("span");
  f.className = "flake";
  f.textContent = Math.random() > 0.5 ? "✦" : "❄";
  f.style.left = Math.random() * 100 + "%";
  f.style.fontSize = 8 + Math.random() * 12 + "px";
  f.style.animationDuration = 9 + Math.random() * 15 + "s";
  f.style.animationDelay = -Math.random() * 20 + "s";
  snow.appendChild(f);
}
