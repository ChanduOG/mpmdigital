// Payment methods. This is the single place to plug in payment connectors.
//
// Each method has:
//   enabled(settings)                      -> should checkout offer it?
//   start(order, { user, settings, req })  -> what the shopper sees after placing the order:
//                                             { type: "instructions", ... }       e.g. EFT banking details
//                                             { type: "redirect_post", url, fields } e.g. PayFast hosted page
//                                             { type: "none" }
//   (optional) notify(req, body)           -> webhook/ITN handler that marks orders paid (calls markPaid)
//
// EFT details and the EFT switch are edited in Admin → Settings.
//
// PayFast (card, Instant EFT, SnapScan, Zapper, Mobicred …) switches on when these
// environment variables are set in Vercel (Settings → Environment Variables):
//   PAYFAST_MERCHANT_ID, PAYFAST_MERCHANT_KEY, PAYFAST_PASSPHRASE (set the same passphrase in
//   your PayFast dashboard), and optionally PAYFAST_SANDBOX=true to test with the PayFast sandbox.
//   STORE_URL (e.g. https://mpmdigital.co.za) is used for the return and notify links.
"use strict";
const crypto = require("node:crypto");
const { db } = require("./db");

const env = (k, d = "") => (process.env[k] || d).trim();

/* ------------------------------------------------------------------ PayFast */
const pf = {
  sandbox: () => /^(1|true|yes)$/i.test(env("PAYFAST_SANDBOX")),
  host: () => (pf.sandbox() ? "https://sandbox.payfast.co.za" : "https://www.payfast.co.za"),
  configured: () => !!(env("PAYFAST_MERCHANT_ID") && env("PAYFAST_MERCHANT_KEY")),
  // PHP urlencode(): spaces as "+", and !'()*~ encoded too. PayFast signs with this encoding.
  enc: (v) => encodeURIComponent(String(v).trim()).replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, "+"),
  paramString(pairs) { return pairs.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").map(([k, v]) => `${k}=${pf.enc(v)}`).join("&"); },
  sign(pairs) {
    const pass = env("PAYFAST_PASSPHRASE");
    const str = pf.paramString(pairs) + (pass ? `&passphrase=${pf.enc(pass)}` : "");
    return crypto.createHash("md5").update(str).digest("hex");
  },
  baseUrl(req) {
    const fromEnv = env("STORE_URL").replace(/\/$/, "");
    if (fromEnv && !/localhost|127\.0\.0\.1/.test(fromEnv)) return fromEnv;
    const h = req ? req.headers : {};
    const host = String(h["x-forwarded-host"] || h.host || "").split(",")[0].trim();
    const proto = String(h["x-forwarded-proto"] || (/^localhost|^127\./.test(host) ? "http" : "https")).split(",")[0].trim();
    return host ? `${proto}://${host}` : fromEnv;
  },
};

const methods = {
  payfast: {
    label: "Card, Instant EFT or SnapScan",
    note: "Pay securely with PayFast.",
    online: true,
    enabled: () => pf.configured(),
    start(order, { req }) {
      const base = pf.baseUrl(req);
      const c = order.customer || {};
      const [first, ...rest] = String(c.name || "").trim().split(/\s+/);
      const cell = String(c.phone || "").replace(/\D/g, "").replace(/^27/, "0");
      const pairs = [
        ["merchant_id", env("PAYFAST_MERCHANT_ID")],
        ["merchant_key", env("PAYFAST_MERCHANT_KEY")],
        ["return_url", `${base}/#/done/${order.ref}?t=order&pf=return`],
        ["cancel_url", `${base}/#/checkout?cancelled=${order.ref}`],
        ["notify_url", `${base}/api/payments/payfast/notify`],
        ["name_first", (first || "").slice(0, 100)],
        ["name_last", rest.join(" ").slice(0, 100)],
        ["email_address", String(c.email || "").slice(0, 100)],
        ["cell_number", /^0\d{9}$/.test(cell) ? cell : ""],
        ["m_payment_id", order.ref],
        ["amount", Number(order.total).toFixed(2)],
        ["item_name", `MPM Digital order ${order.ref}`],
        ["item_description", (order.items || []).map((i) => `${i.l ? i.l.qty : i.qty} x ${i.p ? i.p.name : i.name}`).join(", ").slice(0, 255)],
      ].filter(([, v]) => String(v || "").trim() !== "");
      const signature = pf.sign(pairs);
      return { type: "redirect_post", url: `${pf.host()}/eng/process`, fields: [...pairs, ["signature", signature]] };
    },
    // Instant Transaction Notification: verify signature, amount and confirm with PayFast before marking paid.
    async notify(req, body) {
      const pairs = Object.entries(body || {}).filter(([k]) => k !== "signature").map(([k, v]) => [k, String(v)]);
      const posted = String((body || {}).signature || "");
      // ITN signatures are calculated over every posted field (including empty ones), in the order received.
      const str = pairs.map(([k, v]) => `${k}=${pf.enc(v)}`).join("&");
      const pass = env("PAYFAST_PASSPHRASE");
      const expected = crypto.createHash("md5").update(str + (pass ? `&passphrase=${pf.enc(pass)}` : "")).digest("hex");
      if (!posted || posted !== expected) { console.warn("[payfast] ITN signature mismatch"); return { ok: false }; }
      const ref = String(body.m_payment_id || "");
      const o = await db.get("SELECT id, total, payment_status FROM orders WHERE ref = ?", ref);
      if (!o) { console.warn("[payfast] ITN for unknown order", ref); return { ok: false }; }
      if (Math.abs(Number(body.amount_gross) - Number(o.total)) > 0.01) { console.warn("[payfast] ITN amount mismatch", ref); return { ok: false }; }
      try {
        const r = await fetch(`${pf.host()}/eng/query/validate`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: str });
        const txt = (await r.text()).trim();
        if (txt !== "VALID") { console.warn("[payfast] ITN not confirmed by PayFast", ref, txt); return { ok: false }; }
      } catch (e) { console.warn("[payfast] could not reach PayFast to confirm ITN", e.message); return { ok: false }; }
      const status = String(body.payment_status || "").toUpperCase();
      if (status === "COMPLETE") await markPaid(ref, String(body.pf_payment_id || ""));
      else if (status === "CANCELLED") await db.run("UPDATE orders SET payment_status='cancelled', updated_at=datetime('now') WHERE ref=? AND payment_status <> 'paid'", ref);
      return { ok: true };
    },
  },

  eft: {
    label: "EFT / bank transfer",
    note: "We'll show our banking details after you place your order. Your order ships once payment clears.",
    enabled: (st) => st.payments.eft !== false,
    start: (order, { settings: st }) => ({
      type: "instructions",
      title: "Pay by EFT",
      lines: [
        ["Bank", st.bank.name || "(bank details to follow by email)"],
        ["Account name", st.bank.accountName || st.store.name],
        ["Account number", st.bank.accountNumber || "-"],
        ["Branch code", st.bank.branchCode || "-"],
        ["Reference", order.ref],
        ["Amount", `R${Number(order.total).toFixed(2)}`],
      ],
      footer: "Please use your order reference as the payment reference" + (st.store.email ? " and email proof of payment to " + st.store.email + "." : "."),
    }),
  },

  // Kept for existing approved trade customers; never offered to home shoppers.
  account: {
    label: "30-day trade account",
    note: "For approved trade accounts only.",
    enabled: (st) => st.payments.account === true,
    allowed: (user) => !!user && user.trade_status === "approved",
    start: () => ({ type: "none", message: "This order has been placed on your 30-day account." }),
  },
};

function available(user, settings) {
  return Object.entries(methods)
    .filter(([, m]) => m.enabled(settings) && (!m.allowed || m.allowed(user)))
    .map(([id, m]) => ({ id, label: m.label, note: m.note }));
}

async function markPaid(ref, paymentRef = "") {
  await db.run(`UPDATE orders SET payment_status='paid', payment_ref=?, status=CASE WHEN status='pending_payment' THEN 'paid' ELSE status END, updated_at=datetime('now') WHERE ref=?`, paymentRef, ref);
}

const gateway = () => ({ payfast: pf.configured(), sandbox: pf.sandbox() });

module.exports = { methods, available, markPaid, gateway, _pf: pf };
