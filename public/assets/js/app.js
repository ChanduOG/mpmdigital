/* ==========================================================================
   MPM Digital — home retail storefront (no build step)
   Single items at everyday prices (incl. VAT), delivered nationwide.
   Built for conversion: fast search, clear trust signals, free-delivery
   nudges, sticky add to cart, one-page checkout, and ad conversion tracking
   (Meta, Google, TikTok) that loads only after the shopper accepts cookies.
   ========================================================================== */
(() => {
  "use strict";

  const PR = window.MPMPricing;          // shared with the server (assets/js/pricing.js)
  const ICONS = window.MPM_ICONS || {};
  const { VAT_RATE } = PR;
  let CATEGORIES = [], PRODUCTS = [], SETTINGS = { paymentMethods: [], tracking: {}, offer: {}, store: {} };
  let user = null;                        // signed-in customer (or null)

  /* ---------- API ---------- */
  async function api(path, { method = "GET", body } = {}) {
    const res = await fetch(path, {
      method, credentials: "same-origin",
      headers: { "Accept": "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(method !== "GET" ? { "X-Requested-With": "mpm" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch { /* non-JSON */ }
    if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; throw e; }
    return data;
  }

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const money = (n) => "R" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/,/g, " ");
  const money0 = (n) => "R" + Math.round(n).toLocaleString("en-US").replace(/,/g, " ");
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + "s"}`;
  const FREE_AT = () => PR.HOME_FREE_DELIVERY;              // incl. VAT

  const byId = (id) => PRODUCTS.find((p) => p.id === id);
  const catOf = (p) => CATEGORIES.find((c) => c.id === p.cat) || { name: "", id: "", tone: "pink" };
  const tone = (p) => catOf(p).tone || "pink";
  const art = (p, cls = "", eager = false) => `<div class="art t-${tone(p)} ${cls}">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : ICONS[p.icon] || ""}</div>`;
  const inStock = (p) => p.stock !== "out";
  const newest = () => [...PRODUCTS].sort((a, b) => (b.sort || 0) - (a.sort || 0));
  const bestSellers = () => { const b = PRODUCTS.filter((p) => p.badge && inStock(p)); return (b.length >= 8 ? b : b.concat(PRODUCTS.filter((p) => !p.badge && inStock(p)))); };

  const svg = {
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    truck: '<svg viewBox="0 0 24 24"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9H3z"/><path d="M9 20v-6h6v6"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    wallet: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
    filter: '<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    bank: '<svg viewBox="0 0 24 24"><path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>',
    card: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 3 5 14h6l-1 7 8-11h-6z"/></svg>',
    returns: '<svg viewBox="0 0 24 24"><path d="M4 9h11a5 5 0 0 1 0 10H8"/><path d="M8 5 4 9l4 4"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-11.7 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8S10 3 7.5 4.5 9 8 12 8zm0 0s2-5 4.5-3.5S15 8 12 8z"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  };

  /* ===================================================================
     Conversion tracking (Meta Pixel, Google Analytics 4 / Google Ads, TikTok)
     IDs are set in Admin → Settings → Marketing & tracking. Nothing loads
     until the shopper accepts cookies (POPIA-friendly).
     =================================================================== */
  const consent = () => store.get("mpm_consent", null);           // "yes" | "no" | null
  const Ads = {
    on: false,
    cfg() { return SETTINGS.tracking || {}; },
    any() { const c = this.cfg(); return !!(c.metaPixelId || c.ga4Id || c.googleAdsId || c.tiktokPixelId); },
    load(src) { const s = document.createElement("script"); s.async = true; s.src = src; document.head.appendChild(s); },
    start() {
      if (this.on || !this.any() || consent() !== "yes") return;
      this.on = true;
      const c = this.cfg();
      if (c.metaPixelId) {
        const n = (window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); });
        if (!window._fbq) window._fbq = n;
        n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
        this.load("https://connect.facebook.net/en_US/fbevents.js");
        window.fbq("init", c.metaPixelId);
      }
      if (c.ga4Id || c.googleAdsId) {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        this.load("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(c.ga4Id || c.googleAdsId));
        window.gtag("js", new Date());
        if (c.ga4Id) window.gtag("config", c.ga4Id, { send_page_view: false });
        if (c.googleAdsId) window.gtag("config", c.googleAdsId);
      }
      if (c.tiktokPixelId) {
        const t = (window.ttq = window.ttq || []);
        t.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie"];
        t.setAndDefer = (o, m) => { o[m] = function () { o.push([m].concat([].slice.call(arguments, 0))); }; };
        t.methods.forEach((m) => t.setAndDefer(t, m));
        this.load("https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=" + encodeURIComponent(c.tiktokPixelId) + "&lib=ttq");
      }
      this.event("page_view");
    },
    items(list) { return list.map(({ p, qty }) => ({ item_id: p.sku || p.id, item_name: p.name, item_category: catOf(p).name, price: p.rrp, quantity: qty })); },
    event(name, d = {}) {
      if (!this.on) return;
      const c = this.cfg();
      const lines = d.lines || [];
      const ids = lines.map(({ p }) => p.sku || p.id);
      const value = Math.round((d.value ?? lines.reduce((a, { p, qty }) => a + p.rrp * qty, 0)) * 100) / 100;
      const cur = "ZAR";
      const fb = (ev, x, opt) => { try { if (window.fbq) window.fbq("track", ev, x, opt); } catch { /* ignore */ } };
      const ga = (ev, x) => { try { if (window.gtag) window.gtag("event", ev, x); } catch { /* ignore */ } };
      const tt = (ev, x) => { try { if (window.ttq) window.ttq.track(ev, x); } catch { /* ignore */ } };
      const ttContents = lines.map(({ p, qty }) => ({ content_id: p.sku || p.id, content_name: p.name, price: p.rrp, quantity: qty, content_type: "product" }));
      switch (name) {
        case "page_view":
          fb("PageView");
          if (c.ga4Id) ga("page_view", { page_location: location.href, page_title: document.title, send_to: c.ga4Id });
          try { if (window.ttq) window.ttq.page(); } catch { /* ignore */ }
          break;
        case "view_item":
          fb("ViewContent", { content_ids: ids, content_type: "product", content_name: lines[0]?.p.name, value, currency: cur });
          ga("view_item", { currency: cur, value, items: this.items(lines) });
          tt("ViewContent", { contents: ttContents, value, currency: cur });
          break;
        case "add_to_cart":
          fb("AddToCart", { content_ids: ids, content_type: "product", value, currency: cur });
          ga("add_to_cart", { currency: cur, value, items: this.items(lines) });
          tt("AddToCart", { contents: ttContents, value, currency: cur });
          break;
        case "begin_checkout":
          fb("InitiateCheckout", { content_ids: ids, content_type: "product", num_items: lines.reduce((a, l) => a + l.qty, 0), value, currency: cur });
          ga("begin_checkout", { currency: cur, value, items: this.items(lines) });
          tt("InitiateCheckout", { contents: ttContents, value, currency: cur });
          break;
        case "add_payment_info":
          fb("AddPaymentInfo", { value, currency: cur });
          ga("add_payment_info", { currency: cur, value, payment_type: d.method, items: this.items(lines) });
          tt("AddPaymentInfo", { value, currency: cur });
          break;
        case "purchase":
          fb("Purchase", { content_ids: ids, content_type: "product", value, currency: cur, num_items: lines.reduce((a, l) => a + l.qty, 0) }, { eventID: d.ref });
          ga("purchase", { transaction_id: d.ref, currency: cur, value, shipping: d.shipping || 0, tax: d.tax || 0, items: this.items(lines) });
          if (c.googleAdsId && c.googleAdsLabel) ga("conversion", { send_to: `${c.googleAdsId}/${c.googleAdsLabel}`, value, currency: cur, transaction_id: d.ref });
          tt("CompletePayment", { contents: ttContents, value, currency: cur });
          break;
        case "search":
          fb("Search", { search_string: d.q });
          ga("search", { search_term: d.q });
          tt("Search", { query: d.q });
          break;
        case "lead":
          fb("Lead"); ga("generate_lead", {}); tt("Subscribe");
          break;
      }
    },
  };

  // Anonymous, cookie-free analytics for the back-office dashboard (see server/analytics.js).
  let firstView = true;
  function track(type, extra = {}) {
    try {
      fetch("/api/track", {
        method: "POST", keepalive: true, credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-Requested-With": "mpm" },
        body: JSON.stringify({ type, mode: "home", ...extra }),
      }).catch(() => {});
    } catch { /* ignore */ }
  }

  async function loadCatalog() {
    const c = await api("/api/catalog");
    PRODUCTS = c.products; SETTINGS = { tracking: {}, offer: {}, store: {}, ...c.settings };
    CATEGORIES = c.categories.filter((cat) => PRODUCTS.some((p) => p.cat === cat.id));   // hide empty categories
    PR.configure({ ...SETTINGS, tiers: c.tiers });
    const ann = $(".announce-track");
    if (ann && Array.isArray(SETTINGS.announcement) && SETTINGS.announcement.length) {
      const items = SETTINGS.announcement.map((t) => `<span>${esc(t)}</span><i></i>`).join("");
      ann.innerHTML = items + items;
    }
    const chips = $(".pay-chips");
    if (chips) chips.innerHTML = payLabels().map((l) => `<span>${esc(l)}</span>`).join("");
    const fc = $("#footCats");
    if (fc) fc.innerHTML = `<a href="#/shop">All products</a>` + CATEGORIES.slice(0, 7).map((x) => `<a href="#/shop/${x.id}">${esc(x.name)}</a>`).join("");
  }
  const payLabels = () => {
    const out = [];
    for (const m of SETTINGS.paymentMethods || []) {
      if (m.id === "payfast") out.push("Card", "Instant EFT", "SnapScan");
      else if (m.id === "eft") out.push("EFT");
      else if (m.id !== "account") out.push(m.label);
    }
    return [...new Set(out)];
  };
  const payWords = () => {
    const l = payLabels();
    return l.length ? "Pay by " + (l.length > 1 ? l.slice(0, -1).join(", ") + " or " + l[l.length - 1] : l[0]) : "Secure checkout";
  };
  const waNumber = () => {
    let d = String((SETTINGS.store || {}).whatsapp || "").replace(/\D/g, "");
    if (d.startsWith("0")) d = "27" + d.slice(1);
    return d.length >= 10 ? d : "";
  };
  const waLink = (text) => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;

  // Delivery estimate in business days (skips weekends).
  function addBusinessDays(n) {
    const d = new Date(); let added = 0;
    while (added < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) added++; }
    return d;
  }
  const fmtDay = (d) => d.toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" });
  const etaText = () => `${fmtDay(addBusinessDays(2))} – ${fmtDay(addBusinessDays(4))}`;

  /* ---------- smooth scroll (Lenis, optional) ---------- */
  let lenis = null;
  if (window.Lenis && !reduced) {
    lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  const scrollToTop = () => { window.scrollTo(0, 0); if (lenis) { lenis.resize(); lenis.scrollTo(0, { immediate: true, force: true }); } };
  const scrollToEl = (el) => (lenis ? lenis.scrollTo(el, { offset: -96, duration: 1.2 }) : el.scrollIntoView({ behavior: "smooth" }));
  let locks = 0;
  const lockScroll = (on) => { locks = Math.max(0, locks + (on ? 1 : -1)); const l = locks > 0; document.body.style.overflow = l ? "hidden" : ""; if (lenis) l ? lenis.stop() : lenis.start(); };

  /* ---------- cart ---------- */
  let cart = store.get("mpm_cart", [])
    .filter((l) => l && l.id && l.qty > 0 && l.kind !== "case")
    .map((l) => ({ id: l.id, kind: "each", qty: l.qty }));
  const keyOf = (l) => `${l.id}:${l.kind}`;
  const saveCart = () => { store.set("mpm_cart", cart); renderCart(); window.dispatchEvent(new Event("mpm:cart")); };
  const itemCount = () => cart.reduce((a, l) => a + l.qty, 0);
  const cartValue = () => cart.reduce((a, l) => { const p = byId(l.id); return a + (p ? p.rrp * l.qty : 0); }, 0);
  const cartLines = () => cart.map((l) => ({ p: byId(l.id), qty: l.qty })).filter((x) => x.p);
  const totals = (opts) => PR.totals(cart, byId, opts);

  function addToCart(id, qty = 1, { open = true, silent = false } = {}) {
    const p = byId(id); if (!p) return;
    if (!inStock(p)) { toast(p, `${p.name} is sold out right now`); return; }
    qty = Math.max(1, qty || 1);
    const line = cart.find((l) => l.id === id);
    if (line) line.qty = Math.min(999, line.qty + qty); else cart.push({ id, kind: "each", qty });
    saveCart();
    const c = $("#cartCount"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump");
    track("add_to_cart", { productId: p.id, path: location.hash.replace(/^#/, "").split("?")[0] || "/" });
    Ads.event("add_to_cart", { lines: [{ p, qty }] });
    if (open) openCart(); else if (!silent) toast(p, `Added to cart · ${p.name}`);
  }
  function setQty(key, qty) {
    const line = cart.find((l) => keyOf(l) === key); if (!line) return;
    if (qty < 1) cart = cart.filter((l) => l !== line); else line.qty = Math.min(999, qty);
    saveCart();
  }

  /* ---------- toast ---------- */
  let toastTimer;
  function toast(p, msg) {
    const t = $("#toast");
    t.innerHTML = `${p ? art(p) : ""}<span>${esc(msg)}</span>${p ? '<button type="button" data-open-cart>View cart</button>' : ""}`;
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("on"), 3200);
  }

  /* ---------- cart drawer ---------- */
  function openCart() {
    const d = $("#drawer"), s = $("#scrim");
    if (d.classList.contains("on")) { renderCart(); return; }
    $("#toast").classList.remove("on");
    s.hidden = false; requestAnimationFrame(() => { s.classList.add("on"); d.classList.add("on"); });
    d.setAttribute("aria-hidden", "false"); lockScroll(true);
    setTimeout(() => $("#drawerClose").focus(), 300);
  }
  function closeCart() {
    const d = $("#drawer"), s = $("#scrim");
    if (!d.classList.contains("on")) return;
    s.classList.remove("on"); d.classList.remove("on"); d.setAttribute("aria-hidden", "true"); lockScroll(false);
    setTimeout(() => { s.hidden = true; }, 300);
  }

  // Suggest add-ons: items that close the free-delivery gap first, otherwise popular cheap extras.
  function suggestions(n = 3) {
    const inCart = new Set(cart.map((l) => l.id));
    const left = Math.max(0, FREE_AT() - cartValue());
    const cats = new Set(cart.map((l) => (byId(l.id) || {}).cat));
    const pool = PRODUCTS.filter((p) => !inCart.has(p.id) && inStock(p) && p.image);
    const top = Math.max(...cart.map((l) => (byId(l.id) || {}).rrp || 0), 150);
    let list = [];
    // small gap: show items that unlock free delivery; big gap: affordable extras from the same rooms
    if (left > 0 && left <= 350) list = pool.filter((p) => p.rrp >= left && p.rrp <= left + 200).sort((a, b) => (cats.has(b.cat) - cats.has(a.cat)) || a.rrp - b.rrp);
    if (list.length < n) list = list.concat(pool.filter((p) => cats.has(p.cat) && p.rrp <= top).sort((a, b) => b.rrp - a.rrp));
    if (list.length < n) list = list.concat(pool.filter((p) => p.rrp <= 150).sort((a, b) => a.rrp - b.rrp));
    return [...new Map(list.map((p) => [p.id, p])).values()].slice(0, n);
  }

  function freeMeter(value) {
    const left = Math.max(0, FREE_AT() - value);
    return `<div class="ship-meter">${left > 0.005 ? `${svg.truck}<span>You're <b>${money(left)}</b> away from <b>free delivery</b></span>` : `${svg.truck}<span><b>You've unlocked free delivery</b> 🎉</span>`}
      <div class="meter"><i style="width:${Math.min(100, (value / FREE_AT()) * 100)}%"></i></div></div>`;
  }

  function renderCart() {
    $("#cartCount").textContent = itemCount();
    $("#cartCount").hidden = !itemCount();
    $("#drawerSub").textContent = cart.length ? `${plural(itemCount(), "item")} · prices incl. VAT` : "Nothing here yet";
    const body = $("#drawerBody"), foot = $("#drawerFoot");
    if (!cart.length) {
      const picks = bestSellers().slice(0, 4);
      body.innerHTML = `<div class="drawer-empty"><div class="de-ico">${svg.cart}</div><h3>Your cart is empty</h3><p>Fill it with something lovely for your home.</p><a href="#/shop" class="btn btn-primary" data-close-cart>Start shopping ${svg.arrow}</a></div>
        ${picks.length ? `<div class="xsell"><h4>Popular right now</h4>${picks.map(xsellRow).join("")}</div>` : ""}`;
      foot.innerHTML = ""; foot.hidden = true; return;
    }
    foot.hidden = false;
    const value = cartValue(), t = totals();
    const sug = suggestions();
    body.innerHTML = `${freeMeter(value)}
      ${cart.map((l) => {
        const p = byId(l.id); if (!p) return "";
        const k = keyOf(l);
        return `<div class="line-item">${art(p)}<div>
          <div class="li-top"><a href="#/product/${p.id}" data-close-cart><strong>${esc(p.name)}</strong></a><button class="li-remove" type="button" data-remove="${k}">Remove</button></div>
          <div class="li-meta">${money(p.rrp)} each${p.stock === "low" ? ' · <span class="low">Only a few left</span>' : ""}</div>
          <div class="li-bottom">
            <div class="stepper sm"><button type="button" data-step="${k}" data-d="-1" aria-label="Decrease">−</button><input type="number" inputmode="numeric" min="0" value="${l.qty}" data-qty="${k}" aria-label="Quantity"><button type="button" data-step="${k}" data-d="1" aria-label="Increase">+</button></div>
            <b>${money(p.rrp * l.qty)}</b>
          </div></div></div>`;
      }).join("")}
      ${sug.length ? `<div class="xsell"><h4>${value < FREE_AT() && FREE_AT() - value <= 350 ? "Add one of these for free delivery" : "Goes well with your order"}</h4>${sug.map(xsellRow).join("")}</div>` : ""}`;
    foot.innerHTML = `
      <div class="totals">
        <div><span>Subtotal</span><b>${money(value)}</b></div>
        <div><span>Delivery</span><b>${t.delivery ? money(t.delivery * (1 + VAT_RATE)) : "Free"}</b></div>
        <div class="grand"><span>Total</span><span>${money(t.total)}</span></div>
        <div class="vat-note"><span>Includes VAT of ${money(t.vat)}${SETTINGS.offer && SETTINGS.offer.enabled ? " · discount codes at checkout" : ""}</span></div>
      </div>
      <a href="#/checkout" class="btn btn-primary btn-block co-cta" data-close-cart>${svg.lock} Checkout securely · ${money(t.total)}</a>
      <div class="pay-row">${payLabels().map((l) => `<span>${esc(l)}</span>`).join("")}</div>`;
  }
  const xsellRow = (p) => `<div class="xs-row">${art(p)}<div><a href="#/product/${p.id}" data-close-cart>${esc(p.name)}</a><b>${money(p.rrp)}</b></div><button type="button" class="btn btn-ghost btn-sm" data-add="${p.id}" data-stay="1">Add</button></div>`;

  /* ---------- shared fragments ---------- */
  function card(p, i = 0) {
    const c = catOf(p);
    const badge = !inStock(p) ? ["Sold out", "out"] : p.badge ? [p.badge, p.badge === "Hot" ? "hot" : p.badge === "New" ? "new" : ""] : p.stock === "low" ? ["Almost gone", "hot"] : null;
    return `<article class="card reveal" style="--d:${(i % 4) * 0.05}s">
      <a href="#/product/${p.id}" class="card-media" aria-label="${esc(p.name)}">${art(p)}
        ${badge ? `<span class="badge ${badge[1]}">${esc(badge[0])}</span>` : ""}
        ${inStock(p) ? `<span class="card-quick" data-add="${p.id}" role="button" tabindex="0" aria-label="Add ${esc(p.name)} to cart">${svg.plus} Quick add</span>` : ""}</a>
      <div class="card-body">
        <div class="card-meta"><span>${esc(c.name)}</span></div>
        <h3><a href="#/product/${p.id}">${esc(p.name)}</a></h3>
        <div class="card-price"><div class="price"><strong>${money(p.rrp)}</strong></div>
          ${inStock(p) ? `<button class="add-btn" type="button" data-add="${p.id}" aria-label="Add ${esc(p.name)} to cart">${svg.plus}</button>` : '<span class="sold-out">Sold out</span>'}
        </div>
      </div></article>`;
  }

  const mqCard = (p) => `<a class="mq-card" href="#/product/${p.id}">${art(p)}<div class="mq-info"><h4>${esc(p.name)}</h4>
      <div class="mq-price">${esc(catOf(p).name)}</div>
      <div class="mq-stats"><div><strong>${money(p.rrp)}</strong><small>incl. VAT</small></div><span class="up">${p.stock === "low" ? "Few left" : "In stock"}</span></div></div></a>`;

  const words = (text) => text.split(" ").map((w) => `<span class="w">${w}</span>`).join(" ");
  const uspBar = () => `<div class="usp"><div class="container">
      <div>${svg.truck}<span><b>Free delivery</b> over ${money0(FREE_AT())}</span></div>
      <div>${svg.clock}<span><b>Dispatched</b> within 48 hours</span></div>
      <div>${svg.lock}<span><b>Secure checkout</b> ${esc(payLabels().slice(0, 3).join(" · ") || "Encrypted payments")}</span></div>
      <div>${svg.returns}<span><b>Easy returns</b> within 14 days</span></div>
    </div></div>`;
  const rail = (id, title, sub, list, link) => `
    <section class="section rail-sec" id="${id}">
      <div class="container">
        <div class="section-head reveal"><div><span class="eyebrow">${sub}</span><h2>${title}</h2></div>${link ? `<a href="${link}" class="btn btn-ghost btn-sm">View all ${svg.arrow}</a>` : ""}</div>
        <div class="rail" data-lenis-prevent-wheel>${list.map((p, i) => card(p, i)).join("")}</div>
      </div>
    </section>`;

  /* ---------- views ---------- */
  const views = {};

  views.home = () => {
    const pics = PRODUCTS.filter((p) => p.image);
    const half = Math.ceil(Math.min(pics.length, 40) / 2);
    const rowA = pics.slice(0, half), rowB = pics.slice(half, half * 2);
    const counts = (id) => PRODUCTS.filter((p) => p.cat === id).length;
    const under = PRODUCTS.filter((p) => p.rrp <= 100 && inStock(p) && p.image).sort((a, b) => a.rrp - b.rrp);
    return `
    <section class="hero" id="hero">
      <div class="orb orb-1" data-par="0.25"></div><div class="orb orb-2" data-par="-0.15"></div><div class="orb orb-3" data-par="0.4"></div>
      <div class="hero-badge" aria-hidden="true" data-par="-0.3">
        <svg viewBox="0 0 200 200"><defs><path id="circ" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0"/></defs>
          <text><textPath href="#circ">HOME ✦ KITCHEN ✦ DÉCOR ✦ DELIVERED NATIONWIDE ✦ </textPath></text></svg>
        <span class="logo-mark"><svg viewBox="0 0 64 64"><path d="M14 48V27L32 13l18 14v21M22 48V33l10 8 10-8v15"/></svg></span>
      </div>
      <div class="container hero-inner" id="heroInner">
        <span class="chip reveal"><b>New</b> ${PRODUCTS.length}+ home essentials, delivered to your door</span>
        <h1 class="reveal" style="--d:.08s">Everything for the <span class="serif">home.</span><br><span class="grad-text">Priced for everyone.</span></h1>
        <p class="hero-sub reveal" style="--d:.14s">Cookware, serveware, décor, storage and more, straight from trusted suppliers at everyday prices. Free delivery on orders over ${money0(FREE_AT())}.</p>
        <div class="hero-ctas reveal" style="--d:.2s">
          <a href="#/shop" class="btn btn-primary">Shop all products ${svg.arrow}</a>
          <a href="#/#categories" class="btn btn-ghost">Shop by category</a>
        </div>
        <div class="hero-proof reveal" style="--d:.26s"><span>${svg.check}Free delivery over ${money0(FREE_AT())}</span><span>${svg.check}${esc(payWords())}</span><span>${svg.check}Easy 14-day returns</span></div>
      </div>
      <div class="marquee reveal" style="--d:.32s" aria-label="Featured products">
        <div class="mq-shift" data-shift="-0.3"><div class="marquee-row">${rowA.map(mqCard).join("")}${rowA.map(mqCard).join("")}</div></div>
        <div class="mq-shift" data-shift="0.3"><div class="marquee-row rev">${rowB.map(mqCard).join("")}${rowB.map(mqCard).join("")}</div></div>
      </div>
    </section>

    ${uspBar()}

    <section class="section" id="categories" style="padding-top:72px">
      <div class="container">
        <div class="section-head reveal"><div><span class="eyebrow">Categories</span><h2>Shop every <span class="serif">room</span></h2></div><a href="#/shop" class="btn btn-ghost btn-sm">All ${PRODUCTS.length} products ${svg.arrow}</a></div>
        <div class="cats">${CATEGORIES.map((c, i) => {
          const ph = PRODUCTS.find((p) => p.cat === c.id && p.image && p.badge) || PRODUCTS.find((p) => p.cat === c.id && p.image);
          return `<a href="#/shop/${c.id}" class="cat-tile t-${c.tone} reveal ${i < 2 ? "big" : ""}" style="--d:${(i % 6) * 0.04}s">
            <div class="ct-img">${ph ? `<img src="${esc(ph.image)}" alt="" loading="lazy" decoding="async">` : ICONS[c.icon] || ""}</div>
            <div class="ct-body"><h3>${esc(c.name)}</h3><span>${plural(counts(c.id), "product")} ${svg.arrow}</span></div></a>`;
        }).join("")}</div>
      </div>
    </section>

    <section class="section" style="padding-top:40px">
      <div class="container">
        <div class="section-head reveal"><div><span class="eyebrow">Best sellers</span><h2>Loved in homes <span class="serif">everywhere</span></h2></div>
          <div class="tabs" id="homeTabs"><button class="tab on" data-tab="all">All</button>${CATEGORIES.slice(0, 5).map((c) => `<button class="tab" data-tab="${c.id}">${esc(c.name.split(/[ ,&]/)[0])}</button>`).join("")}</div></div>
        <div class="grid" id="homeGrid"></div>
        <div style="text-align:center;margin-top:36px"><a href="#/shop" class="btn btn-primary">Shop all ${PRODUCTS.length} products ${svg.arrow}</a></div>
      </div>
    </section>

    <section class="container promo-wrap">
      <div class="promo reveal">
        <div class="promo-copy"><span class="eyebrow light">Free delivery</span><h2>Spend ${money0(FREE_AT())}, <span class="serif">we deliver free.</span></h2>
          <p>Nationwide, tracked delivery to your door. ${esc(payWords())}, all through secure checkout.</p>
          <a href="#/shop" class="btn btn-light">Start shopping ${svg.arrow}</a></div>
        <div class="promo-art">${pics.slice(3, 6).map((p) => `<a href="#/product/${p.id}" class="pa">${art(p)}</a>`).join("")}</div>
      </div>
    </section>

    ${rail("new", 'New <span class="serif">arrivals</span>', "Just landed", newest().filter((p) => p.image && inStock(p)).slice(0, 10), "#/shop?sort=new")}
    ${under.length >= 4 ? rail("deals", 'Under <span class="serif">R100</span>', "Little luxuries", under.slice(0, 10), "#/shop?max=100&sort=low") : ""}

    <section class="statement" data-words>
      <div class="container">
        <span class="eyebrow">Our promise</span>
        <p class="statement-text">${words("Quality household products straight from trusted suppliers, at prices that make sense, delivered to your door anywhere in South Africa.")}</p>
      </div>
    </section>

    <section class="section" id="how">
      <div class="container how">
        <div class="how-head">
          <span class="eyebrow">How it works</span>
          <h2 class="h2">From our suppliers <span class="serif">to your door</span></h2>
          <p class="lead">Shopping with us takes a couple of minutes.</p>
          <a href="#/shop" class="btn btn-primary" style="margin-top:24px">Start shopping ${svg.arrow}</a>
        </div>
        <div class="stack">${[
          [svg.heart, "Pick what you love", `Browse ${PRODUCTS.length}+ products across ${CATEGORIES.length} categories, from cookware to cushions.`],
          [svg.lock, "Check out securely", `${payWords()}. No account needed, and your details stay private.`],
          [svg.truck, "Delivered to your door", `We dispatch within 48 hours. Delivery is free on orders over ${money0(FREE_AT())}, anywhere in South Africa.`],
        ].map(([ic, h, p], i) => `<div class="step" style="--i:${i}"><span class="ico">${ic}</span><h3>${h}</h3><p>${p}</p></div>`).join("")}</div>
      </div>
    </section>

    <section class="section" id="faq" style="padding-top:56px">
      <div class="container faq-wrap">
        <div class="reveal"><span class="eyebrow">FAQ</span><h2 class="h2">Questions, <span class="serif">answered.</span></h2><p class="lead" style="margin-top:16px">Can't find what you need? We reply within one business day.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:24px">${waNumber() ? `<a href="${waLink("Hi MPM Digital, I have a question")}" target="_blank" rel="noopener" class="btn btn-primary">${svg.chat} WhatsApp us</a>` : ""}<a href="#/contact" class="btn btn-ghost">Send a message</a></div></div>
        <div class="faq reveal" style="--d:.08s">
          <details open><summary>How much is delivery?</summary><p>Delivery is free on orders over ${money(FREE_AT())}. Below that it's a flat ${money(PR.HOME_DELIVERY_FEE)} anywhere in South Africa.${SETTINGS.delivery && SETTINGS.delivery.collectEnabled ? " You can also collect for free." : ""}</p></details>
          <details><summary>How long does delivery take?</summary><p>We dispatch within 48 hours. ${esc((SETTINGS.delivery && SETTINGS.delivery.eta) || "Main centres usually receive orders in 2–4 business days, and regional areas in 3–6.")}</p></details>
          <details><summary>How can I pay?</summary><p>${esc(payWords())}. Every payment goes through secure checkout, and you'll get an order reference straight away.</p></details>
          <details><summary>Do I need an account?</summary><p>No. You can check out as a guest. Creating an account lets you track orders and check out faster next time.</p></details>
          <details><summary>Can I return something?</summary><p>Unused items in their original packaging can be returned within 14 days. Damaged or faulty goods are replaced free of charge if reported within 7 days of delivery.</p></details>
        </div>
      </div>
    </section>

    <section class="container" style="padding-bottom:96px">
      <div class="cta reveal">
        <div><h2>Your home, <span class="serif">sorted.</span></h2><p>${SETTINGS.offer && SETTINGS.offer.enabled && SETTINGS.offer.code ? esc(SETTINGS.offer.headline || "Get a welcome discount") + " when you join our list." : "New products arrive every month. Join our list for new drops and deals."}</p></div>
        <form class="cta-news" id="ctaNews"><label for="ctaEmail" class="sr">Email address</label><input class="input" id="ctaEmail" type="email" placeholder="Your email address" required autocomplete="email"><button class="btn btn-light" type="submit">${SETTINGS.offer && SETTINGS.offer.enabled && SETTINGS.offer.code ? "Get my code" : "Subscribe"}</button></form>
      </div>
    </section>`;
  };

  views.shop = ({ cat, params }) => {
    const c = CATEGORIES.find((x) => x.id === cat);
    const maxP = Math.ceil(Math.max(100, ...PRODUCTS.map((p) => p.rrp)) / 50) * 50;
    const q = params.get("q") || "";
    return `
    <section class="page-head"><div class="orb orb-2"></div><div class="container">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="#/">Home</a><span><a href="#/shop">Shop</a></span>${c ? `<span>${esc(c.name)}</span>` : ""}</nav>
      <h1>${c ? esc(c.name) : q ? `Results for <span class="serif">“${esc(q)}”</span>` : 'Shop <span class="serif">everything</span>'}</h1>
      <p>${c ? esc(c.blurb) : `Everyday household essentials at fair prices, all incl. VAT. Free delivery over ${money0(FREE_AT())}.`}</p>
      <div class="cat-chips" data-lenis-prevent-wheel><a href="#/shop" class="${!c ? "on" : ""}">All</a>${CATEGORIES.map((x) => `<a href="#/shop/${x.id}" class="${c && c.id === x.id ? "on" : ""}">${esc(x.name)}</a>`).join("")}</div>
    </div></section>
    <div class="container shop">
      <aside class="filters" id="filters">
        <div class="filters-head"><h3>Filters</h3><button type="button" class="icon-btn" id="filterClose" aria-label="Close filters">${svg.close}</button></div>
        <div><h4>Category</h4><div class="cat-filter">
          <button type="button" data-cat="" class="${!c ? "on" : ""}">All products <span>${PRODUCTS.length}</span></button>
          ${CATEGORIES.map((x) => `<button type="button" data-cat="${x.id}" class="${c && c.id === x.id ? "on" : ""}">${esc(x.name)} <span>${PRODUCTS.filter((p) => p.cat === x.id).length}</span></button>`).join("")}
        </div></div>
        <div><h4>Price</h4><input type="range" class="range" id="fPrice" min="50" max="${maxP}" step="50" value="${Math.min(maxP, +params.get("max") || maxP)}"><div class="calc-ticks" style="color:var(--muted)"><span>R50</span><span id="fPriceVal"></span></div></div>
        <div><h4>Availability</h4><label class="check"><input type="checkbox" id="fStock"> In stock only</label></div>
      </aside>
      <div>
        <div class="shop-bar">
          <button class="btn btn-ghost btn-sm filter-toggle" type="button" id="filterToggle">${svg.filter} Filters</button>
          <div class="search">${svg.search}<input class="input" id="q" type="search" placeholder="Search products…" value="${esc(q)}" aria-label="Search products"></div>
          <select class="select" id="sort" aria-label="Sort"><option value="pop">Most popular</option><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="az">Name A–Z</option></select>
        </div>
        <p class="result-count" id="resultCount"></p>
        <div class="grid" id="shopGrid"></div>
        <div class="more-wrap" id="moreWrap" hidden><p id="moreInfo"></p><button type="button" class="btn btn-ghost" id="moreBtn">Show more products</button></div>
      </div>
    </div>`;
  };

  views.product = ({ id }) => {
    const p = byId(id);
    if (!p) return views.notFound();
    const c = catOf(p);
    const related = PRODUCTS.filter((x) => x.cat === p.cat && x.id !== p.id && inStock(x)).slice(0, 8);
    const recent = store.get("mpm_recent", []).filter((x) => x !== p.id).map(byId).filter(Boolean).slice(0, 8);
    const left = Math.max(0, FREE_AT() - cartValue());
    const specs = Object.entries(p.specs || {});
    return `
    <section class="page-head pdp-head"><div class="container">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="#/">Home</a><span><a href="#/shop">Shop</a></span><span><a href="#/shop/${c.id}">${esc(c.name)}</a></span><span>${esc(p.name)}</span></nav>
    </div></section>
    <div class="container pdp">
      <div class="pdp-media">
        <div class="pdp-main" id="pdpMain">${art(p, "", true)}${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ""}</div>
      </div>
      <div class="pdp-info">
        <div class="tags"><a class="tag" href="#/shop/${c.id}">${esc(c.name)}</a><span class="tag stock-tag ${p.stock}">${p.stock === "out" ? "Sold out" : p.stock === "low" ? "Only a few left" : "In stock, ready to ship"}</span></div>
        <h1>${esc(p.name)}</h1>
        <div class="pdp-price"><strong>${money(p.rrp)}</strong><span>incl. VAT</span></div>
        <p class="pdp-desc">${esc(p.desc)}</p>
        <div class="pdp-box">
          <div class="eta">${svg.truck}<div><b>Order today, delivered ${etaText()}</b><small>Main centres. ${left > 0.005 ? `Add ${money(left)} more for free delivery.` : "Your order qualifies for free delivery."}</small></div></div>
          <div class="buy-row" id="buyRow">
            <div class="stepper"><button type="button" id="pdpMinus" aria-label="One fewer">−</button><input id="pdpQty" type="number" inputmode="numeric" min="1" value="1" aria-label="Quantity"><button type="button" id="pdpPlus" aria-label="One more">+</button></div>
            <button class="btn btn-primary" type="button" id="pdpAdd" ${inStock(p) ? "" : "disabled"}>${svg.cart} ${inStock(p) ? "Add to cart" : "Sold out"}</button>
          </div>
          ${inStock(p) ? `<button class="btn btn-pink btn-block buy-now" type="button" id="pdpBuy">Buy it now ${svg.arrow}</button>` : ""}
          <div class="pay-row">${svg.lock}${payLabels().map((l) => `<span>${esc(l)}</span>`).join("")}</div>
        </div>
        <div class="assure"><div>${svg.clock}Dispatched in 48h</div><div>${svg.returns}14-day returns</div><div>${svg.shield}Secure checkout</div></div>
        ${waNumber() ? `<a class="wa-ask" href="${waLink(`Hi MPM Digital, I have a question about ${p.name} (${p.sku})`)}" target="_blank" rel="noopener">${svg.chat}<span><b>Questions about this product?</b> Chat to us on WhatsApp</span>${svg.arrow}</a>` : ""}
        <div class="pdp-acc">
          ${specs.length ? `<details open><summary>Details</summary><div class="specs">${specs.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("")}<div><small>Item code</small><b>${esc(p.sku)}</b></div></div></details>` : `<details><summary>Details</summary><div class="specs"><div><small>Item code</small><b>${esc(p.sku)}</b></div><div><small>Category</small><b>${esc(c.name)}</b></div></div></details>`}
          <details><summary>Delivery</summary><p>Dispatched within 48 hours. ${esc((SETTINGS.delivery && SETTINGS.delivery.eta) || "")}. Free delivery on orders over ${money(FREE_AT())}, otherwise ${money(PR.HOME_DELIVERY_FEE)}.</p></details>
          <details><summary>Returns</summary><p>Changed your mind? Return unused items in their original packaging within 14 days. Damaged or faulty goods are replaced free of charge if reported within 7 days of delivery.</p></details>
        </div>
      </div>
    </div>
    ${related.length ? rail("related", 'You might <span class="serif">also like</span>', "More " + esc(c.name.toLowerCase()), related, `#/shop/${c.id}`) : ""}
    ${recent.length ? rail("recent", 'Recently <span class="serif">viewed</span>', "Pick up where you left off", recent, "") : ""}
    <div style="height:64px"></div>
    <div class="sticky-buy" id="stickyBuy" aria-hidden="true">${art(p)}<div><strong>${esc(p.name)}</strong><b>${money(p.rrp)}</b></div>
      <button class="btn btn-primary btn-sm" type="button" data-add="${p.id}" ${inStock(p) ? "" : "disabled"}>${inStock(p) ? "Add to cart" : "Sold out"}</button></div>`;
  };

  views.checkout = ({ params }) => {
    const D = SETTINGS.delivery || {};
    const provinces = ["Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga", "North West", "Northern Cape", "Western Cape"];
    const payIcon = { eft: svg.bank, payfast: svg.card, card: svg.card, "instant-eft": svg.bolt };
    const payNote = { payfast: "Visa, Mastercard, Instant EFT, SnapScan and more. You'll pay on PayFast's secure page." };
    const methods = (SETTINGS.paymentMethods || []).filter((m) => m.id !== "account");
    return `
    <section class="co">
      <div class="orb orb-1"></div><div class="orb orb-2"></div>
      <div class="container">
        <header class="co-top">
          <a href="#/shop" class="co-back">${svg.back} Continue shopping</a>
          <ol class="co-steps" aria-label="Checkout progress"><li class="ok"><i>${svg.check}</i>Cart</li><li class="on" id="stDetails"><i>2</i>Details</li><li id="stPay"><i>3</i>Payment</li><li><i>4</i>Done</li></ol>
          <span class="co-secure">${svg.lock} Secure checkout</span>
        </header>
        <h1 class="co-title">Check<span class="serif">out</span></h1>
        ${SETTINGS.preview ? `<div class="mode-banner" style="margin:0 0 20px">${svg.clock}<span><b>Online ordering opens soon.</b> Checkout isn't switched on yet. Please check back shortly.</span></div>` : ""}
        ${params.get("cancelled") ? `<div class="mode-banner warn" style="margin:0 0 20px">${svg.card}<span>Your payment wasn't completed, so you haven't been charged. You can try again below.</span></div>` : ""}
        <div class="co-grid">
          <form id="checkoutForm" class="co-form" novalidate>
            <section class="co-sec">
              <header><span class="n">1</span><div><h2>Contact</h2><small>${user ? `Signed in as <b>${esc(user.email)}</b>` : `Checking out as a guest. <a href="#/account?next=checkout">Sign in</a> for faster checkout.`}</small></div></header>
              <div class="fields">
                <div class="field full"><label for="f5">Email</label><input class="input" id="f5" name="email" type="email" required autocomplete="email" placeholder="you@example.co.za"><small class="field-hint">We'll send your order confirmation here.</small></div>
                <div class="field"><label for="f3">Full name</label><input class="input" id="f3" name="name" required autocomplete="name"></div>
                <div class="field"><label for="f4">Mobile number</label><input class="input" id="f4" name="phone" type="tel" required autocomplete="tel" placeholder="082 123 4567"></div>
              </div>
            </section>

            <section class="co-sec" id="shipSec">
              <header><span class="n">2</span><div><h2>Delivery</h2><small>Arrives ${etaText()} in main centres</small></div></header>
              <div class="co-options" role="radiogroup" aria-label="Delivery method">
                <label class="co-opt"><input type="radio" name="ship" value="courier" checked><span class="co-opt-ico">${svg.truck}</span><span class="co-opt-txt"><strong>Courier to your door</strong><small id="shipFeeNote">Nationwide, tracked delivery</small></span><b class="co-opt-price" id="shipFee">–</b></label>
                ${D.collectEnabled ? `<label class="co-opt"><input type="radio" name="ship" value="collect"><span class="co-opt-ico">${svg.home}</span><span class="co-opt-txt"><strong>Collect</strong><small>${esc(D.collectAddress || "From our warehouse")}</small></span><b class="co-opt-price">Free</b></label>` : ""}
              </div>
              <div class="fields" id="addrFields">
                <div class="field full"><label for="f6">Street address</label><input class="input" id="f6" name="street" required autocomplete="address-line1" placeholder="12 Jacaranda Avenue"></div>
                <div class="field"><label for="f6b">Suburb <em>(optional)</em></label><input class="input" id="f6b" name="suburb" autocomplete="address-line2"></div>
                <div class="field"><label for="f7">City / town</label><input class="input" id="f7" name="city" required autocomplete="address-level2"></div>
                <div class="field"><label for="f8">Province</label><select class="select" id="f8" name="province" style="width:100%" required><option value="">Select…</option>${provinces.map((x) => `<option>${x}</option>`).join("")}</select></div>
                <div class="field"><label for="f9">Postal code</label><input class="input" id="f9" name="postal" inputmode="numeric" maxlength="4" required autocomplete="postal-code"></div>
                <div class="field full"><label for="f10">Delivery notes <em>(optional)</em></label><input class="input" id="f10" name="notes" placeholder="Gate code, complex name, best time…"></div>
              </div>
              <p class="co-collect-note" id="collectNote" hidden>${svg.clock} ${esc(D.collectNote || "We'll let you know when it's ready.")}</p>
            </section>

            <section class="co-sec" id="payCard">
              <header><span class="n">3</span><div><h2>Payment</h2><small>All transactions are secure and encrypted.</small></div></header>
              <div class="co-options">
                ${methods.map((m, i) => `<label class="co-opt"><input type="radio" name="pay" value="${esc(m.id)}" ${i === 0 ? "checked" : ""}><span class="co-opt-ico">${payIcon[m.id] || svg.wallet}</span><span class="co-opt-txt"><strong>${esc(m.label)}</strong><small>${esc(payNote[m.id] || m.note)}</small></span>${m.id === "payfast" ? '<span class="co-opt-badge">Fastest</span>' : ""}</label>`).join("") || `<p class="form-hint">No payment methods are available right now. Please contact us.</p>`}
              </div>
            </section>

            <div class="co-submit">
              <button class="btn btn-primary btn-block co-pay" type="submit" id="submitBtn">Place order ${svg.arrow}</button>
              <p class="co-legal">By placing your order you agree to our terms and returns policy.</p>
              <div class="co-trust"><span>${svg.truck}Dispatched in 48h</span><span>${svg.returns}14-day returns</span><span>${svg.lock}Secure checkout</span></div>
            </div>
          </form>

          <aside class="co-sum" id="summary" aria-label="Order summary"></aside>
        </div>
      </div>
    </section>`;
  };

  views.contact = () => `
    <section class="page-head"><div class="orb orb-1"></div><div class="container">
      <nav class="crumbs"><a href="#/">Home</a><span>Contact</span></nav>
      <h1>Get in <span class="serif">touch</span></h1>
      <p>Questions about a product or an order? We reply within one business day.</p>
    </div></section>
    <div class="container two-col" style="padding-bottom:96px">
      <form id="contactForm" class="form-card" novalidate>
        <h3>Send us a message</h3>
        <div class="fields">
          <div class="field"><label for="c1">Name</label><input class="input" id="c1" name="name" required autocomplete="name" value="${esc(user ? user.name : "")}"></div>
          <div class="field"><label for="c2">Mobile number</label><input class="input" id="c2" name="phone" type="tel" required autocomplete="tel" value="${esc(user ? user.phone || "" : "")}"></div>
          <div class="field full"><label for="c3">Email</label><input class="input" id="c3" name="email" type="email" required autocomplete="email" value="${esc(user ? user.email : "")}"></div>
          <div class="field full"><label for="c4">Message</label><textarea class="textarea" id="c4" name="message" required placeholder="Product questions, an existing order…"></textarea></div>
        </div>
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:18px">Send message ${svg.arrow}</button>
      </form>
      <aside class="side-dark">
        <h3>Prefer to <span class="serif">chat?</span></h3>
        <p>We're here to help you choose and to sort out anything after delivery.</p>
        <div class="perks">
          ${waNumber() ? `<a class="perk" href="${waLink("Hi MPM Digital")}" target="_blank" rel="noopener"><span class="ico">${svg.chat}</span><div><strong>WhatsApp</strong><small>${esc(SETTINGS.store.whatsapp)}</small></div></a>` : ""}
          ${SETTINGS.store.email ? `<a class="perk" href="mailto:${esc(SETTINGS.store.email)}"><span class="ico">${svg.user}</span><div><strong>Email</strong><small>${esc(SETTINGS.store.email)}</small></div></a>` : ""}
          ${SETTINGS.store.phone ? `<a class="perk" href="tel:${esc(SETTINGS.store.phone)}"><span class="ico">${svg.clock}</span><div><strong>Phone</strong><small>${esc(SETTINGS.store.phone)}</small></div></a>` : ""}
          <div class="perk"><span class="ico">${svg.truck}</span><div><strong>Delivery</strong><small>${esc((SETTINGS.delivery && SETTINGS.delivery.eta) || "Dispatched within 48 hours")}</small></div></div>
        </div>
      </aside>
    </div>`;

  views.done = ({ id, params }) => {
    const t = params.get("t");
    let o = null; try { o = JSON.parse(sessionStorage.getItem("mpm_last_order") || "null"); } catch { /* ignore */ }
    if (o && o.ref !== id) o = null;
    const pay = (o && o.payment) || {};
    const pf = params.get("pf");
    const copy = t === "contact" ? ["Message sent", "Thank you for getting in touch. We'll reply within one business day."]
      : pf === "return" ? ["Thank you for your order!", "Your payment is being confirmed by PayFast. You'll find your order details below; we'll be in touch to confirm delivery."]
      : pay.type === "instructions" ? ["Order received. One last step", "Your order is reserved. Pay by EFT using the details below and we'll dispatch as soon as it clears."]
      : ["Thank you for your order!", "We've received your order. Keep your reference handy; we'll contact you to confirm delivery."];
    return `<div class="container"><div class="done">
      <div class="tick">${svg.check}</div>
      <h1>${copy[0]}</h1><p>${copy[1]}</p>
      <span class="ref">REF ${esc(id)}</span>
      ${o && o.type === "order" ? `<div class="receipt">${o.items.map((i) => `<div><span>${esc(i.name)} <small>× ${i.qty}</small></span><b>${money(i.lineInc)}</b></div>`).join("")}
          ${o.totals.discount > 0.005 ? `<div><span>Discount</span><b>−${money(o.totals.discount * 1.15)}</b></div>` : ""}
          <div><span>${o.deliveryMethod === "collect" ? "Collection" : "Delivery"}</span><b>${o.totals.delivery ? money(o.totals.delivery * 1.15) : "Free"}</b></div>
          <div class="r-total"><span>Total incl. VAT</span><b>${money(o.totals.total)}</b></div></div>` : ""}
      ${pay.type === "instructions" ? `<div class="pay-box"><h3>${esc(pay.title)}</h3>${pay.lines.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}<p>${esc(pay.footer)}</p></div>` : ""}
      ${pay.collect ? `<div class="pay-box light"><h3>Collection</h3><p>${esc(pay.collect.address || "")}</p><p>${esc(pay.collect.note || "")}</p></div>` : ""}
      ${user ? `<p class="form-hint">You can follow this order under <a href="#/account">My account</a>.</p>` : ""}
      ${waNumber() ? `<p class="form-hint">Questions? <a href="${waLink(`Hi MPM Digital, about my order ${id}`)}" target="_blank" rel="noopener">WhatsApp us</a> with your reference.</p>` : ""}
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><a href="#/shop" class="btn btn-primary">Continue shopping ${svg.arrow}</a><a href="#/" class="btn btn-ghost">Back home</a></div>
    </div></div>`;
  };

  views.notFound = () => `<div class="container"><div class="done"><h1>Page not found</h1><p>That page doesn't exist, or it may have moved.</p><a href="#/shop" class="btn btn-primary" style="margin-top:16px">Go to the shop</a></div></div>`;

  /* ---------- view behaviours ---------- */
  function wireNewsForm(form, input) {
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit]", form); btn.disabled = true;
      try {
        await api("/api/subscribe", { method: "POST", body: { email: input.value } });
        Ads.event("lead"); form.reset();
        const o = SETTINGS.offer || {};
        if (o.enabled && o.code) { store.set("mpm_code", o.code); showOfferCode(); }
        else toast(null, "You're on the list. Look out for our next drop.");
      } catch (err) { toast(null, err.message); }
      btn.disabled = false;
    });
  }

  function mountHome() {
    const grid = $("#homeGrid");
    const fill = (cat) => {
      const list = (cat === "all" ? bestSellers() : PRODUCTS.filter((p) => p.cat === cat && inStock(p))).slice(0, 8);
      grid.innerHTML = list.map(card).join(""); observe();
    };
    fill("all");
    $("#homeTabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tab]"); if (!b) return;
      $$(".tab", e.currentTarget).forEach((t) => t.classList.toggle("on", t === b)); fill(b.dataset.tab);
    });
    wireNewsForm($("#ctaNews"), $("#ctaEmail"));
  }

  function mountShop({ cat, params }) {
    const PAGE = 24;
    const state = { cat: cat || "", q: params.get("q") || "", sort: params.get("sort") || "pop", stock: false, max: +$("#fPrice").value, shown: PAGE };
    $("#sort").value = state.sort;
    const grid = $("#shopGrid");
    let searchT;
    const draw = (keep) => {
      const q = state.q.trim().toLowerCase();
      const words = q.split(/\s+/).filter(Boolean);
      let list = PRODUCTS.filter((p) => {
        const hay = (p.name + " " + p.sku + " " + p.desc + " " + catOf(p).name).toLowerCase();
        return (!state.cat || p.cat === state.cat) && (!words.length || words.every((w) => hay.includes(w))) && (!state.stock || inStock(p)) && p.rrp <= state.max;
      });
      const sorters = {
        low: (a, b) => a.rrp - b.rrp, high: (a, b) => b.rrp - a.rrp, az: (a, b) => a.name.localeCompare(b.name),
        new: (a, b) => (b.sort || 0) - (a.sort || 0),
        pop: (a, b) => (inStock(b) - inStock(a)) || ((b.badge ? 1 : 0) - (a.badge ? 1 : 0)) || ((b.image ? 1 : 0) - (a.image ? 1 : 0)) || (a.sort || 0) - (b.sort || 0),
      };
      list = list.sort(sorters[state.sort] || sorters.pop);
      if (!keep) state.shown = PAGE;
      const vis = list.slice(0, state.shown);
      $("#resultCount").textContent = `${plural(list.length, "product")}${state.cat ? " in " + catOf({ cat: state.cat }).name : ""} · prices incl. VAT`;
      $("#fPriceVal").textContent = state.max >= +$("#fPrice").max ? "Any price" : "Up to R" + state.max;
      grid.innerHTML = list.length ? vis.map(card).join("") : `<div class="empty"><h3>No products match</h3><p>Try a different search term, or clear your filters.</p><a href="#/shop" class="btn btn-primary btn-sm" style="margin-top:14px">Clear filters</a></div>`;
      $("#moreWrap").hidden = list.length <= state.shown;
      $("#moreInfo").textContent = `Showing ${vis.length} of ${list.length}`;
      observe(); refreshScroll();
    };
    draw();
    $("#q").addEventListener("input", (e) => {
      state.q = e.target.value; draw();
      clearTimeout(searchT); searchT = setTimeout(() => { if (state.q.trim().length > 2) { Ads.event("search", { q: state.q.trim() }); track("search", { path: "/shop" }); } }, 1200);
    });
    $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; draw(); });
    $("#fStock").addEventListener("change", (e) => { state.stock = e.target.checked; draw(); });
    const fp = $("#fPrice");
    const paint = () => fp.style.setProperty("--p", ((state.max - +fp.min) / (+fp.max - +fp.min)) * 100 + "%");
    paint();
    fp.addEventListener("input", () => { state.max = +fp.value; paint(); draw(); });
    $(".cat-filter").addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]"); if (!b) return;
      location.hash = b.dataset.cat ? `#/shop/${b.dataset.cat}` : "#/shop";
    });
    $("#moreBtn").addEventListener("click", () => { state.shown += PAGE; draw(true); });
    const filters = $("#filters");
    $("#filterToggle").addEventListener("click", () => { filters.classList.add("open"); lockScroll(true); });
    $("#filterClose").addEventListener("click", () => { filters.classList.remove("open"); lockScroll(false); });
  }

  function mountProduct({ id }) {
    const p = byId(id); if (!p) return;
    store.set("mpm_recent", [p.id, ...store.get("mpm_recent", []).filter((x) => x !== p.id)].slice(0, 12));
    Ads.event("view_item", { lines: [{ p, qty: 1 }] });
    const qty = $("#pdpQty");
    const n = () => Math.max(1, parseInt(qty.value, 10) || 1);
    qty.addEventListener("blur", () => { qty.value = n(); });
    $("#pdpMinus").addEventListener("click", () => { qty.value = Math.max(1, n() - 1); });
    $("#pdpPlus").addEventListener("click", () => { qty.value = Math.min(999, n() + 1); });
    $("#pdpAdd").addEventListener("click", () => addToCart(p.id, n()));
    $("#pdpBuy")?.addEventListener("click", () => { addToCart(p.id, n(), { open: false, silent: true }); location.hash = "#/checkout"; });
    // image zoom on hover (desktop)
    const main = $("#pdpMain");
    const img = $("img", main);
    if (img && window.matchMedia("(hover: hover)").matches) {
      main.addEventListener("mousemove", (e) => { const r = main.getBoundingClientRect(); img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`; main.classList.add("zoom"); });
      main.addEventListener("mouseleave", () => main.classList.remove("zoom"));
    }
    // sticky add-to-cart bar once the main button scrolls away
    const bar = $("#stickyBuy"), row = $("#buyRow");
    if (bar && row && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(([en]) => {
        if (!document.body.contains(row)) { io.disconnect(); return; }
        const show = !en.isIntersecting && en.boundingClientRect.top < 0;
        bar.classList.toggle("on", show); bar.setAttribute("aria-hidden", String(!show));
      });
      io.observe(row);
    }
  }

  function mountContact() {
    $("#contactForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const bad = $$("[required]", f).filter((i) => !i.value.trim() || (i.type === "email" && !/^\S+@\S+\.\S+$/.test(i.value)));
      $$("[required]", f).forEach((i) => i.classList.toggle("invalid", bad.includes(i)));
      if (bad.length) { bad[0].focus(); toast(null, "Please complete the highlighted fields"); return; }
      const fd = Object.fromEntries(new FormData(f));
      const btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        const res = await api("/api/orders", { method: "POST", body: { type: "contact", mode: "home", message: fd.message, lines: [], customer: { name: fd.name, email: fd.email, phone: fd.phone } } });
        Ads.event("lead");
        location.hash = `#/done/${res.ref}?t=contact`;
      } catch (err) { toast(null, err.message); btn.disabled = false; }
    });
  }

  function mountCheckout({ params }) {
    const form = $("#checkoutForm");
    if (cart.length) { track("checkout", { path: "/checkout" }); Ads.event("begin_checkout", { lines: cartLines() }); }

    let code = (params.get("code") || store.get("mpm_code", "") || "").toUpperCase(), codeMsg = null, server = null, previewSeq = 0, sumOpen = false;
    const ship = () => (form.querySelector("input[name=ship]:checked") || {}).value || "courier";
    const inc = (ex) => money(ex * (1 + VAT_RATE));

    const localTotals = () => {
      const t = PR.totals(cart, byId, { collect: ship() === "collect" });
      return { sub: t.sub, discount: 0, goods: t.goods, delivery: t.delivery, vat: t.vat, total: t.total, freeAt: t.freeAtEx * (1 + VAT_RATE) };
    };
    async function refreshQuote() {
      const seq = ++previewSeq;
      if (!cart.length) { server = null; draw(); return; }
      try {
        const r = await api("/api/checkout/preview", { method: "POST", body: { lines: cart.map(({ id, qty }) => ({ id, kind: "each", qty })), code, deliveryMethod: ship() } });
        if (seq !== previewSeq) return;
        server = r.totals; codeMsg = r.discount;
        if (r.discount && !r.discount.ok) { code = ""; store.set("mpm_code", ""); }
        draw();
        const s = (r.issues || []).find((x) => x.issue === "stock");
        if (s) { const p = byId(s.id); toast(p, s.available > 0 ? `Only ${s.available} of ${p ? p.name : "an item"} left. Please lower the quantity.` : `${p ? p.name : "An item"} just sold out. Please remove it.`); }
      } catch (err) { if (seq === previewSeq) { server = null; draw(); if (err.status === 403) toast(null, err.message); } }
    }

    function draw() {
      if (!document.body.contains(form)) return;          // customer already left the checkout
      const t = server || localTotals();
      const collect = ship() === "collect";
      const goodsInc = t.goods * (1 + VAT_RATE);
      const freeLeft = Math.max(0, t.freeAt - goodsInc);
      const fee = $("#shipFee");
      if (fee) {
        const courier = PR.totals(cart, byId, { discountEx: t.discount }).delivery;
        fee.textContent = !cart.length ? "–" : courier ? inc(courier) : "Free";
        $("#shipFeeNote").textContent = courier && cart.length ? `Free on orders over ${money(t.freeAt)}` : "Nationwide, tracked delivery";
      }
      $("#addrFields").hidden = collect;
      $("#collectNote").hidden = !collect;
      $$("#addrFields [name=street], #addrFields [name=city], #addrFields [name=province], #addrFields [name=postal]").forEach((i) => { i.required = !collect; });

      const btn = $("#submitBtn");
      const pf = (form.querySelector("input[name=pay]:checked") || {}).value === "payfast";
      if (btn && !btn.disabled) btn.innerHTML = cart.length ? `${svg.lock} ${pf ? "Pay" : "Place order"} · ${money(t.total)}` : `Place order ${svg.arrow}`;

      const items = cart.map((l) => {
        const p = byId(l.id); if (!p) return "";
        const k = keyOf(l);
        return `<div class="co-item">
          <div class="co-thumb">${art(p)}<span class="co-qty-badge">${l.qty}</span></div>
          <div class="co-item-info"><strong>${esc(p.name)}</strong><small>${money(p.rrp)} each</small>
            <div class="co-item-ctl"><div class="stepper sm"><button type="button" data-step="${k}" data-d="-1" aria-label="Decrease">−</button><input type="number" min="0" value="${l.qty}" data-coqty="${k}" aria-label="Quantity of ${esc(p.name)}"><button type="button" data-step="${k}" data-d="1" aria-label="Increase">+</button></div><button type="button" class="li-remove" data-remove="${k}">Remove</button></div></div>
          <b class="co-item-price">${money(p.rrp * l.qty)}</b></div>`;
      }).join("");

      $("#summary").innerHTML = `
        <button type="button" class="co-sum-toggle" aria-expanded="${sumOpen}">${svg.cart}<span>${sumOpen ? "Hide" : "Show"} order summary</span><b>${cart.length ? money(t.total) : ""}</b></button>
        <div class="co-sum-body ${sumOpen ? "open" : ""}">
          <h3>Order summary <small>${plural(itemCount(), "item")}</small></h3>
          ${cart.length ? `<div class="co-items" data-lenis-prevent>${items}</div>` : `<p class="form-hint">Your cart is empty.</p><a href="#/shop" class="btn btn-primary btn-sm" style="margin-top:12px">Browse products</a>`}
          ${cart.length ? `
          <form class="co-code" id="codeForm" novalidate><label for="codeIn" class="sr">Discount code</label>
            <input class="input" id="codeIn" placeholder="Discount code" value="${esc(code)}" autocomplete="off" spellcheck="false">
            <button class="btn btn-ghost btn-sm" type="submit">Apply</button></form>
          ${codeMsg && codeMsg.message ? `<p class="co-code-msg ${codeMsg.ok ? "ok" : "err"}">${codeMsg.ok ? svg.check : ""}${esc(codeMsg.message)}${codeMsg.ok ? ' <button type="button" class="li-remove" id="codeRemove">Remove</button>' : ""}</p>` : ""}
          ${!collect && freeLeft > 0.005 ? `<div class="ship-meter">${svg.truck}<span>Add <b>${money(freeLeft)}</b> more for <b>free delivery</b></span><div class="meter"><i style="width:${Math.min(100, (1 - freeLeft / t.freeAt) * 100)}%"></i></div></div>` : ""}
          <div class="co-totals">
            <div><span>Subtotal</span><b>${inc(t.sub)}</b></div>
            ${t.discount > 0.005 ? `<div class="good"><span>Discount ${codeMsg && codeMsg.code ? `<em>${esc(codeMsg.code)}</em>` : ""}</span><b>−${inc(t.discount)}</b></div>` : ""}
            <div><span>${collect ? "Collection" : "Delivery"}</span><b>${collect || !t.delivery ? "Free" : inc(t.delivery)}</b></div>
            <div class="grand"><span>Total</span><span><small>ZAR</small> ${money(t.total)}</span></div>
            <div class="vat-note"><span>Includes ${money(t.vat)} VAT</span></div>
          </div>
          <ul class="co-promise"><li>${svg.lock}Secure, encrypted checkout</li><li>${svg.returns}14-day returns</li><li>${svg.truck}Dispatched within 48 hours</li></ul>` : ""}
        </div>`;
      wireSummary();
    }

    function wireSummary() {
      $(".co-sum-toggle")?.addEventListener("click", () => { sumOpen = !sumOpen; draw(); });
      $("#codeForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const v = $("#codeIn").value.trim();
        if (!v) return;
        code = v.toUpperCase(); store.set("mpm_code", code); codeMsg = null; refreshQuote();
      });
      $("#codeRemove")?.addEventListener("click", () => { code = ""; store.set("mpm_code", ""); codeMsg = null; refreshQuote(); });
      $$("[data-coqty]").forEach((i) => i.addEventListener("change", () => { setQty(i.dataset.coqty, parseInt(i.value, 10) || 0); }));
    }

    const onCart = () => { if (!document.body.contains(form)) { window.removeEventListener("mpm:cart", onCart); return; } draw(); clearTimeout(onCart.t); onCart.t = setTimeout(refreshQuote, 250); };
    window.addEventListener("mpm:cart", onCart);
    form.addEventListener("change", (e) => { if (e.target.name === "ship") { draw(); refreshQuote(); } if (e.target.name === "pay") draw(); });

    // remember what the customer typed (this browser tab only)
    const KEY = "mpm_checkout_form";
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || "{}");
      for (const [k, v] of Object.entries(saved)) { const el = form.elements[k]; if (el && el.type !== "radio" && !el.value) el.value = v; }
    } catch { /* ignore */ }
    if (user) { const set = (n, v) => { const el = form.elements[n]; if (el && !el.value && v) el.value = v; }; set("name", user.name); set("email", user.email); set("phone", user.phone); }
    const progress = () => {
      const need = $$("[required]", form).filter((i) => !i.closest("[hidden]"));
      const ok = need.every((i) => i.value.trim());
      $("#stDetails")?.classList.toggle("ok", ok); $("#stPay")?.classList.toggle("on", ok);
    };
    form.addEventListener("input", () => {
      try { const d = Object.fromEntries(new FormData(form)); delete d.pay; delete d.ship; sessionStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ }
      progress();
    });
    progress();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const need = $$("[required]", form).filter((i) => !i.closest("[hidden]"));
      const bad = need.filter((i) => !i.value.trim() || (i.type === "email" && !/^\S+@\S+\.\S+$/.test(i.value)));
      need.forEach((i) => { i.classList.toggle("invalid", bad.includes(i)); });
      if (bad.length) { bad[0].focus(); toast(null, "Please complete the highlighted fields"); return; }
      if (!cart.length) { toast(null, "Your cart is empty. Add products first."); return; }
      const payEl = form.querySelector("input[name=pay]:checked");
      if (!payEl) { toast(null, "Please choose a payment method"); return; }
      const fd = Object.fromEntries(new FormData(form));
      const lines = cartLines();
      Ads.event("add_payment_info", { lines, method: fd.pay });
      const btn = $("#submitBtn"); btn.disabled = true; const label = btn.innerHTML; btn.innerHTML = `<span class="spin"></span> ${fd.pay === "payfast" ? "Taking you to secure payment…" : "Placing your order…"}`;
      try {
        const res = await api("/api/orders", { method: "POST", body: {
          type: "order", mode: "home", payMethod: fd.pay, code, deliveryMethod: ship(),
          lines: cart.map(({ id, qty }) => ({ id, kind: "each", qty })),
          customer: { name: fd.name, email: fd.email, phone: fd.phone, street: fd.street, suburb: fd.suburb, city: fd.city, province: fd.province, postal: fd.postal, notes: fd.notes },
        } });
        res.ads = { lines: lines.map(({ p, qty }) => ({ id: p.id, qty })) };
        try { sessionStorage.setItem("mpm_last_order", JSON.stringify(res)); sessionStorage.removeItem(KEY); } catch { /* ignore */ }
        cart = []; saveCart(); store.set("mpm_code", "");
        loadCatalog().catch(() => {});
        if (res.payment && res.payment.type === "redirect_post") return postTo(res.payment.url, res.payment.fields);
        if (res.payment && res.payment.type === "redirect") { location.href = res.payment.url; return; }
        location.hash = `#/done/${res.ref}?t=order`;
      } catch (err) {
        toast(null, err.message);
        btn.disabled = false; btn.innerHTML = label;
        if (err.status === 409 || err.status === 400) refreshQuote();
      }
    });

    draw();
    refreshQuote();
  }

  // Submit a hidden form to a payment gateway (PayFast expects a POST).
  function postTo(url, fields) {
    const f = document.createElement("form");
    f.method = "POST"; f.action = url; f.style.display = "none";
    for (const [k, v] of fields) { const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.appendChild(i); }
    document.body.appendChild(f); f.submit();
  }

  function mountDone({ id, params }) {
    if (params.get("t") === "contact") return;
    let o = null; try { o = JSON.parse(sessionStorage.getItem("mpm_last_order") || "null"); } catch { /* ignore */ }
    if (!o || o.ref !== id || o.type !== "order") return;
    const fired = store.get("mpm_fired", []);
    if (fired.includes(id)) return;
    const lines = ((o.ads && o.ads.lines) || []).map((l) => ({ p: byId(l.id), qty: l.qty })).filter((x) => x.p);
    const send = () => {
      Ads.event("purchase", { ref: id, lines, value: o.totals.total, shipping: o.totals.delivery * (1 + VAT_RATE), tax: o.totals.vat });
      store.set("mpm_fired", [id, ...fired].slice(0, 30));
    };
    if (Ads.on) send(); else if (Ads.any() && consent() === null) window.addEventListener("mpm:consent", function h() { window.removeEventListener("mpm:consent", h); if (Ads.on) send(); });
  }

  const STATUS_LABEL = { pending_payment: "Awaiting payment", paid: "Paid", processing: "Processing", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", new: "Received", replied: "Replied", closed: "Closed" };

  views.account = ({ params }) => user ? `
    <section class="page-head"><div class="orb orb-2"></div><div class="container">
      <nav class="crumbs"><a href="#/">Home</a><span>My account</span></nav>
      <h1>Hi, <span class="serif">${esc(user.name.split(" ")[0])}</span></h1>
      <p>${esc(user.email)}</p>
    </div></section>
    <div class="container two-col" style="padding-bottom:96px">
      <div><div class="form-card"><h3>Your orders</h3><div id="myOrders" class="my-orders"><p class="form-hint">Loading…</p></div></div></div>
      <div>
        <form class="form-card" id="profileForm" novalidate><h3>Your details</h3><div class="fields">
          <div class="field full"><label for="p1">Name</label><input class="input" id="p1" name="name" value="${esc(user.name)}" required></div>
          <div class="field full"><label for="p2">Phone</label><input class="input" id="p2" name="phone" value="${esc(user.phone || "")}"></div>
          <div class="field full"><label for="p5">Change password (optional)</label><input class="input" id="p5" name="currentPassword" type="password" placeholder="Current password" autocomplete="current-password"></div>
          <div class="field full"><input class="input" id="p6" name="newPassword" type="password" placeholder="New password (8+ characters)" autocomplete="new-password"></div>
        </div>
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:18px">Save changes</button></form>
        <button class="btn btn-ghost btn-block" type="button" id="logoutBtn" style="margin-top:14px">Sign out</button>
      </div>
    </div>` : `
    <section class="page-head"><div class="orb orb-1"></div><div class="container">
      <nav class="crumbs"><a href="#/">Home</a><span>Sign in</span></nav>
      <h1>${params.get("tab") === "register" ? 'Create your <span class="serif">account</span>' : 'Welcome <span class="serif">back</span>'}</h1>
      <p>Sign in to track your orders and check out faster.</p>
    </div></section>
    <div class="container auth-wrap" style="padding-bottom:96px">
      <div class="form-card">
        <div class="mode-switch" role="tablist"><button type="button" data-auth="login" class="${params.get("tab") === "register" ? "" : "on"}">Sign in</button><button type="button" data-auth="register" class="${params.get("tab") === "register" ? "on" : ""}">Create account</button></div>
        <form id="loginForm" novalidate ${params.get("tab") === "register" ? "hidden" : ""}><div class="fields">
          <div class="field full"><label for="l1">Email</label><input class="input" id="l1" type="email" name="email" required autocomplete="email"></div>
          <div class="field full"><label for="l2">Password</label><input class="input" id="l2" type="password" name="password" required autocomplete="current-password"></div>
        </div><button class="btn btn-primary btn-block" type="submit" style="margin-top:18px">Sign in ${svg.arrow}</button></form>
        <form id="registerForm" novalidate ${params.get("tab") === "register" ? "" : "hidden"}><div class="fields">
          <div class="field full"><label for="r1">Full name</label><input class="input" id="r1" name="name" required autocomplete="name"></div>
          <div class="field full"><label for="r2">Email</label><input class="input" id="r2" type="email" name="email" required autocomplete="email"></div>
          <div class="field full"><label for="r3">Phone (optional)</label><input class="input" id="r3" type="tel" name="phone" autocomplete="tel"></div>
          <div class="field full"><label for="r4">Password</label><input class="input" id="r4" type="password" name="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></div>
        </div><button class="btn btn-primary btn-block" type="submit" style="margin-top:18px">Create account ${svg.arrow}</button></form>
        ${params.get("next") === "checkout" ? `<p class="form-hint" style="text-align:center"><a href="#/checkout">Continue as a guest instead</a></p>` : ""}
      </div>
    </div>`;

  function mountAccount({ params }) {
    const next = params.get("next");
    const after = () => { location.hash = next === "checkout" ? "#/checkout" : "#/account"; if (!next) rerender(); };
    if (!user) {
      $(".mode-switch").addEventListener("click", (e) => {
        const b = e.target.closest("[data-auth]"); if (!b) return;
        $$(".mode-switch button").forEach((x) => x.classList.toggle("on", x === b));
        $("#loginForm").hidden = b.dataset.auth !== "login"; $("#registerForm").hidden = b.dataset.auth !== "register";
      });
      const wire = (id, path, extra = {}) => $(id).addEventListener("submit", async (e) => {
        e.preventDefault();
        const body = { ...Object.fromEntries(new FormData(e.currentTarget)), ...extra };
        const btn = $("button[type=submit]", e.currentTarget); btn.disabled = true;
        try { const r = await api(path, { method: "POST", body }); user = r.user; syncUserUI(); await loadCatalog(); toast(null, `Welcome, ${user.name.split(" ")[0]}!`); after(); }
        catch (err) { toast(null, err.message); btn.disabled = false; }
      });
      wire("#loginForm", "/api/auth/login");
      wire("#registerForm", "/api/auth/register", { accountType: "home" });
      return;
    }
    api("/api/me").then(({ orders }) => {
      const box = $("#myOrders"); if (!box) return;
      box.innerHTML = orders.length ? orders.map((o) => `
        <details class="my-order"><summary><div><strong>${esc(o.ref)}</strong><small>${new Date(o.createdAt.replace(" ", "T") + "Z").toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })} · ${o.type === "order" ? plural(o.items.length, "product") : "Message"}</small></div>
          <span class="pill s-${o.status}">${STATUS_LABEL[o.status] || o.status}</span>${o.type === "order" ? `<b>${money(o.total)}</b>` : ""}</summary>
          ${o.items.length ? `<div class="receipt">${o.items.map((i) => `<div><span>${esc(i.name)} <small>× ${i.qty}</small></span><b>${money(i.lineInc)}</b></div>`).join("")}</div>` : ""}
          ${o.message ? `<p class="form-hint">${esc(o.message)}</p>` : ""}
        </details>`).join("") : `<p class="form-hint">No orders yet. <a href="#/shop">Start shopping</a>.</p>`;
    }).catch(() => {});
    $("#profileForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try { const r = await api("/api/me", { method: "PATCH", body: Object.fromEntries(new FormData(e.currentTarget)) }); user = r.user; syncUserUI(); toast(null, "Saved"); e.currentTarget.reset(); rerender(); }
      catch (err) { toast(null, err.message); }
    });
    $("#logoutBtn").addEventListener("click", async () => {
      await api("/api/auth/logout", { method: "POST" }).catch(() => {});
      user = null; syncUserUI(); await loadCatalog().catch(() => {});
      renderCart(); toast(null, "Signed out"); location.hash = "#/";
    });
  }

  function syncUserUI() {
    const a = $("#accountLink");
    if (a) { a.classList.toggle("signed-in", !!user); a.setAttribute("aria-label", user ? `My account (${user.name})` : "Sign in"); a.title = user ? user.name : "Sign in"; }
  }

  /* ---------- search overlay ---------- */
  function openSearch() {
    const o = $("#searchOverlay"); if (!o.hidden) return;
    o.hidden = false; lockScroll(true);
    requestAnimationFrame(() => o.classList.add("on"));
    const input = $("#searchInput"); input.value = ""; drawSearch(""); setTimeout(() => input.focus(), 50);
  }
  function closeSearch() {
    const o = $("#searchOverlay"); if (o.hidden) return;
    o.classList.remove("on"); lockScroll(false);
    setTimeout(() => { o.hidden = true; }, 250);
  }
  let sT;
  function drawSearch(q) {
    const box = $("#searchResults");
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      box.innerHTML = `<div class="sr-block"><h4>Popular categories</h4><div class="sr-chips">${CATEGORIES.slice(0, 10).map((c) => `<a href="#/shop/${c.id}">${esc(c.name)}</a>`).join("")}</div></div>
        <div class="sr-block"><h4>Trending</h4><div class="sr-list">${bestSellers().slice(0, 6).map(srRow).join("")}</div></div>`;
      return;
    }
    const hits = PRODUCTS.filter((p) => { const h = (p.name + " " + p.sku + " " + catOf(p).name + " " + p.desc).toLowerCase(); return words.every((w) => h.includes(w)); })
      .sort((a, b) => (inStock(b) - inStock(a)) || (b.name.toLowerCase().startsWith(words[0]) - a.name.toLowerCase().startsWith(words[0])));
    const cats = CATEGORIES.filter((c) => words.every((w) => c.name.toLowerCase().includes(w)));
    box.innerHTML = `${cats.length ? `<div class="sr-block"><h4>Categories</h4><div class="sr-chips">${cats.map((c) => `<a href="#/shop/${c.id}">${esc(c.name)}</a>`).join("")}</div></div>` : ""}
      <div class="sr-block"><h4>${hits.length ? plural(hits.length, "product") : "No products found"}</h4>
        ${hits.length ? `<div class="sr-list">${hits.slice(0, 8).map(srRow).join("")}</div>${hits.length > 8 ? `<a class="btn btn-primary btn-sm" href="#/shop?q=${encodeURIComponent(q.trim())}">See all ${hits.length} results ${svg.arrow}</a>` : ""}`
          : `<p class="form-hint">Try a shorter word, like “pot”, “mirror” or “glass”.</p>`}</div>`;
    clearTimeout(sT); sT = setTimeout(() => { if (q.trim().length > 2) { Ads.event("search", { q: q.trim() }); track("search", { path: "/search" }); } }, 1200);
  }
  const srRow = (p) => `<a class="sr-row" href="#/product/${p.id}">${art(p)}<div><strong>${esc(p.name)}</strong><small>${esc(catOf(p).name)}</small></div><b>${money(p.rrp)}</b></a>`;

  /* ---------- welcome offer pop-up ---------- */
  function showOfferCode() {
    const o = SETTINGS.offer || {};
    const m = $("#offer");
    $("#offerBody").innerHTML = `<div class="offer-ico">${svg.gift}</div><h2>You're in! <span class="serif">Here's your code</span></h2>
      <p>${esc(o.headline || "Your welcome discount")}. It's saved, so it applies automatically at checkout.</p>
      <button type="button" class="offer-code" id="offerCopy"><span>${esc(o.code)}</span>${svg.copy}</button>
      <a href="#/shop" class="btn btn-primary btn-block" data-offer-close>Start shopping ${svg.arrow}</a>`;
    if (m.hidden) openOffer();
    $("#offerCopy").addEventListener("click", () => { try { navigator.clipboard.writeText(o.code); toast(null, "Code copied"); } catch { /* ignore */ } });
  }
  function openOffer() { const m = $("#offer"); m.hidden = false; lockScroll(true); requestAnimationFrame(() => m.classList.add("on")); }
  function closeOffer() { const m = $("#offer"); if (m.hidden) return; m.classList.remove("on"); lockScroll(false); setTimeout(() => { m.hidden = true; }, 300); store.set("mpm_offer_seen", Date.now()); }
  function armOffer() {
    const o = SETTINGS.offer || {};
    if (!o.enabled || !o.code) return;
    const seen = store.get("mpm_offer_seen", 0);
    if (seen && Date.now() - seen < 7 * 864e5) return;
    $("#offerBody").innerHTML = `<div class="offer-ico">${svg.gift}</div><span class="eyebrow">Welcome to MPM Digital</span>
      <h2>${esc(o.headline || "10% off your first order")}</h2>
      <p>${esc(o.text || "Join our list for new arrivals and members-only deals. Unsubscribe any time.")}</p>
      <form class="offer-form" id="offerForm"><label for="offerEmail" class="sr">Email address</label><input class="input" id="offerEmail" type="email" required placeholder="Your email address" autocomplete="email"><button class="btn btn-primary" type="submit">Get my code</button></form>
      <button type="button" class="offer-skip" data-offer-close>No thanks</button>`;
    wireNewsForm($("#offerForm"), $("#offerEmail"));
    let fired = false;
    const fire = () => {
      if (fired) return;
      const r = parse().parts[0];
      if (r === "checkout" || r === "done" || $("#drawer").classList.contains("on") || !$("#searchOverlay").hidden || !$("#consent").hidden) { setTimeout(fire, 8000); return; }
      fired = true; openOffer();
    };
    setTimeout(fire, 30000);
    document.addEventListener("mouseout", (e) => { if (!e.relatedTarget && e.clientY < 8) fire(); });
  }

  /* ---------- cookie consent (only when ad tracking is configured) ---------- */
  function initConsent() {
    if (!Ads.any()) return;
    if (consent() === "yes") { Ads.start(); return; }
    if (consent() === "no") return;
    const bar = $("#consent"); bar.hidden = false; requestAnimationFrame(() => bar.classList.add("on"));
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-consent]"); if (!b) return;
      store.set("mpm_consent", b.dataset.consent);
      bar.classList.remove("on"); setTimeout(() => { bar.hidden = true; }, 300);
      if (b.dataset.consent === "yes") Ads.start();
      window.dispatchEvent(new Event("mpm:consent"));
    });
  }

  /* ---------- scroll engine ---------- */
  const S = { par: [], shift: [], words: null, steps: [], footWord: null, heroInner: null, ticking: false };

  function refreshScroll() {
    S.par = $$("[data-par]");
    S.shift = $$("[data-shift]");
    const wsec = $("[data-words]");
    S.words = wsec ? { el: wsec, w: $$(".w", wsec) } : null;
    S.heroInner = $("#heroInner");
    S.steps = $$(".stack .step");
    S.footWord = $(".footer-word");
    if (lenis) lenis.resize();
    onScroll();
  }

  function update() {
    S.ticking = false;
    const y = window.scrollY, vh = window.innerHeight;
    const docH = document.documentElement.scrollHeight - vh;
    $("#scrollBar").style.transform = `scaleX(${docH > 0 ? clamp(y / docH) : 0})`;
    $("#nav").classList.toggle("scrolled", y > 20);
    if (reduced) return;
    if (S.heroInner && y < vh * 1.2) {
      S.heroInner.style.transform = `translate3d(0, ${y * 0.22}px, 0)`;
      S.heroInner.style.opacity = String(clamp(1 - y / (vh * 0.8)));
    }
    S.par.forEach((el) => { if (y < vh * 1.5) el.style.transform = `translate3d(0, ${y * +el.dataset.par}px, 0)`; });
    S.shift.forEach((el) => { el.style.transform = `translate3d(${y * +el.dataset.shift}px, 0, 0)`; });
    if (S.words) {
      const r = S.words.el.getBoundingClientRect();
      const p = clamp((vh * 0.8 - r.top) / (r.height + vh * 0.1));
      const lit = Math.round(p * S.words.w.length);
      S.words.w.forEach((w, i) => w.classList.toggle("on", i < lit));
    }
    S.steps.forEach((s, i) => {
      const next = S.steps[i + 1];
      if (!next) { s.style.transform = ""; return; }
      const r = s.getBoundingClientRect(), nr = next.getBoundingClientRect();
      const p = clamp((r.bottom - nr.top) / r.height);
      s.style.transform = `scale(${1 - p * 0.06})`;
      s.style.filter = `brightness(${1 - p * 0.08})`;
    });
    if (S.footWord) {
      const r = S.footWord.getBoundingClientRect();
      const p = clamp((vh - r.top) / (r.height + vh * 0.3));
      S.footWord.style.setProperty("--fw", p.toFixed(3));
    }
  }
  function onScroll() { if (!S.ticking) { S.ticking = true; requestAnimationFrame(update); } }
  window.addEventListener("scroll", onScroll, { passive: true });
  let rT; window.addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(refreshScroll, 150); });

  /* ---------- scroll reveal ---------- */
  let ready = false;
  const revealer = "IntersectionObserver" in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); revealer.unobserve(e.target); } }), { threshold: 0.08, rootMargin: "0px 0px -40px 0px" })
    : null;
  function observe() { if (!ready) return; $$(".reveal:not(.in)").forEach((el) => (revealer ? revealer.observe(el) : el.classList.add("in"))); }

  /* ---------- router ---------- */
  function parse() {
    const raw = location.hash.replace(/^#/, "") || "/";
    const [pathAndQuery, anchor] = raw.split("#");
    const [path, query] = pathAndQuery.split("?");
    const parts = path.split("/").filter(Boolean);
    return { parts, params: new URLSearchParams(query || ""), anchor };
  }

  const ROUTES = { home: [views.home, mountHome], shop: [views.shop, mountShop], product: [views.product, mountProduct], checkout: [views.checkout, mountCheckout], account: [views.account, mountAccount], contact: [views.contact, mountContact], done: [views.done, mountDone] };
  const LEGACY = { bulk: "#/shop", business: "#/shop" };       // old trade pages
  function resolve() {
    const { parts, params, anchor } = parse();
    const [name = "home", id] = parts;
    const [view, mount] = ROUTES[name] || [views.notFound, null];
    return { name, id, anchor, view, mount, key: parts.join("/") + "?" + params.toString(), ctx: { id, cat: name === "shop" ? id : undefined, params } };
  }

  let lastKey = "";
  function route() {
    const p0 = parse();
    if (LEGACY[p0.parts[0]]) { location.replace(LEGACY[p0.parts[0]]); return; }
    if (p0.parts[0] === "checkout" && p0.params.get("mode") === "quote") { location.replace("#/contact"); return; }
    const code = p0.params.get("code"); if (code) store.set("mpm_code", code.toUpperCase().slice(0, 40));   // ad links like #/shop?code=WELCOME10
    const { name, id, anchor, view, mount, key, ctx } = resolve();
    const app = $("#app");
    if (key !== lastKey) {
      app.innerHTML = view(ctx);
      app.classList.remove("view-enter"); void app.offsetWidth; app.classList.add("view-enter");
      const titles = { home: "MPM Digital — Everything for the home, priced for everyone", shop: (ctx.cat && (CATEGORIES.find((c) => c.id === ctx.cat) || {}).name ? CATEGORIES.find((c) => c.id === ctx.cat).name + " — " : "Shop — ") + "MPM Digital", product: (byId(id) || {}).name + " — MPM Digital", checkout: "Checkout — MPM Digital", account: "My account — MPM Digital", contact: "Contact — MPM Digital", done: "Thank you — MPM Digital" };
      document.title = titles[name] || "MPM Digital";
      if (mount) mount(ctx);
      observe();
      if (!anchor) scrollToTop();
      lastKey = key;
      track("pageview", { path: name === "home" ? "/" : "/" + [name, id].filter(Boolean).join("/"), referrer: firstView ? document.referrer : "" });
      if (!firstView) Ads.event("page_view");
      firstView = false;
      requestAnimationFrame(refreshScroll);
    }
    if (anchor) setTimeout(() => { const el = document.getElementById(anchor); if (el) scrollToEl(el); }, 60);
    $$("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === name || a.dataset.nav === anchor));
    $("#nav").classList.remove("menu-open"); $("#menuBtn").setAttribute("aria-expanded", "false");
    closeCart(); closeSearch();
  }

  function rerender() {
    const y = window.scrollY;
    const { view, mount, key, ctx } = resolve();
    $("#app").innerHTML = view(ctx);
    if (mount) mount(ctx);
    $$("#app .reveal").forEach((el) => el.classList.add("in"));
    lastKey = key;
    renderCart();
    requestAnimationFrame(() => { refreshScroll(); if (lenis) lenis.scrollTo(y, { immediate: true }); else window.scrollTo(0, y); });
  }

  /* ---------- loader ---------- */
  function runLoader() {
    const L = $("#loader");
    const finish = () => { document.body.classList.remove("is-loading"); ready = true; observe(); };
    if (!L || reduced) { if (L) L.remove(); finish(); return Promise.resolve(); }
    let seen = false; try { seen = sessionStorage.getItem("mpm_seen") === "1"; sessionStorage.setItem("mpm_seen", "1"); } catch { /* ignore */ }
    const dur = seen ? 500 : 1400;                          // keep it short: every second costs conversions
    return new Promise((resolve) => {
      let loaded = document.readyState === "complete", p = 0, done = false;
      window.addEventListener("load", () => { loaded = true; });
      const start = performance.now(), bar = $("#loaderBar"), count = $("#loaderCount");
      const end = () => {
        if (done) return; done = true;
        count.textContent = "100"; bar.style.transform = "scaleX(1)";
        setTimeout(() => { L.classList.add("done"); finish(); setTimeout(() => { L.remove(); resolve(); }, 900); }, 150);
      };
      const tick = (now) => {
        if (done) return;
        const t = (now - start) / dur;
        const target = loaded ? Math.min(1, t) : Math.min(0.86, t);
        p += (target - p) * 0.18;
        count.textContent = String(Math.round(p * 100));
        bar.style.transform = `scaleX(${p})`;
        if (loaded && t >= 1 && p > 0.98) end(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      setTimeout(end, dur + 2500); // fail-safe
    });
  }

  /* ---------- global events ---------- */
  document.addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    if (add) { e.preventDefault(); if (add.hasAttribute("disabled")) return; addToCart(add.dataset.add, 1, add.dataset.stay ? { open: true } : {}); return; }
    if (e.target.closest("[data-open-cart]")) { e.preventDefault(); openCart(); return; }
    if (e.target.closest("[data-close-cart]")) closeCart();
    if (e.target.closest("[data-open-search]")) { e.preventDefault(); openSearch(); return; }
    if (e.target.closest("[data-close-search]") || e.target.id === "searchOverlay") { closeSearch(); }
    if (e.target.closest("[data-offer-close]") || e.target.id === "offer") { closeOffer(); }
    const rm = e.target.closest("[data-remove]");
    if (rm) { cart = cart.filter((l) => keyOf(l) !== rm.dataset.remove); saveCart(); return; }
    const st = e.target.closest("[data-step]");
    if (st) { const l = cart.find((x) => keyOf(x) === st.dataset.step); if (l) setQty(st.dataset.step, l.qty + +st.dataset.d); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeCart(); closeSearch(); closeOffer(); $("#nav").classList.remove("menu-open"); }
    if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
    if ((e.key === "Enter" || e.key === " ") && document.activeElement.matches(".card-quick")) { e.preventDefault(); document.activeElement.click(); }
  });
  $("#drawerBody").addEventListener("change", (e) => { const i = e.target.closest("[data-qty]"); if (i) setQty(i.dataset.qty, parseInt(i.value, 10) || 0); });
  $("#cartBtn").addEventListener("click", openCart);
  $("#drawerClose").addEventListener("click", closeCart);
  $("#scrim").addEventListener("click", closeCart);
  $("#menuBtn").addEventListener("click", () => { const open = $("#nav").classList.toggle("menu-open"); $("#menuBtn").setAttribute("aria-expanded", String(open)); });
  $("#searchInput").addEventListener("input", (e) => drawSearch(e.target.value));
  $("#searchForm").addEventListener("submit", (e) => { e.preventDefault(); const q = $("#searchInput").value.trim(); if (q) location.hash = `#/shop?q=${encodeURIComponent(q)}`; });
  wireNewsForm($("#newsForm"), $("#newsEmail"));
  window.addEventListener("hashchange", route);
  $("#year").textContent = new Date().getFullYear();

  /* ---------- boot ---------- */
  const loaderDone = runLoader();
  Promise.all([loadCatalog(), api("/api/me").then((r) => { user = r.user; }).catch(() => {})])
    .then(() => {
      cart = cart.filter((l) => byId(l.id)); store.set("mpm_cart", cart);
      syncUserUI(); renderCart(); route();
      const wa = $("#waFloat");
      if (wa && waNumber()) { wa.href = waLink("Hi MPM Digital, I'd like some help"); wa.hidden = false; }
      initConsent();
      loaderDone.then(armOffer);
    })
    .catch(() => {
      $("#app").innerHTML = `<div class="container"><div class="done"><h1>We'll be right back</h1><p>The shop couldn't load just now. Please refresh the page in a moment.</p><a class="btn btn-primary" href="/">Try again</a></div></div>`;
    });
})();
