// Opens Stripe's own checkout page for a number of visits, any fees and a tip. Cards never touch this site.
// The key is the private STRIPE_KEY setting in Netlify. Dates and names are never sent.
import "../../public/assets/numbers.js";

const { rates: R, paying } = globalThis.CMNumbers;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// Ten tries a minute is plenty for a person.
const tries = new Map();
const tooMany = (ip) => {
  const now = Date.now(), mine = (tries.get(ip) || []).filter((t) => now - t < 6e4);
  if (tries.size > 500) tries.clear();
  tries.set(ip, [...mine, now]);
  return mine.length >= 10;
};

export default async (req, context) => {
  const key = (process.env.STRIPE_KEY || "").trim();
  if (req.method === "GET") return json(200, { ready: !!key, test: key.includes("_test_") }); // for the editor
  const site = new URL(req.url).origin;
  if (req.headers.get("origin") !== site) return json(403, { error: "origin" });
  if (!key) return json(503, { error: "off" });
  if (tooMany(context?.ip)) return json(429, { error: "slow down" });

  try {
    const raw = await req.text();
    const { visits, tip, rate = 0, fees = 0 } = raw.length < 200 ? JSON.parse(raw) : {};
    if (!whole(fees, 0, 3e7) || !whole(visits, fees ? 0 : 1, 999) || !whole(tip, 0, 999000) || (rate !== 0 && !R.has(rate))) return json(400, { error: "amount" });

    // The price comes from the published page or our own list of rates, never from the visitor.
    const page = await (await fetch(`${site}/pay`)).text();
    const usual = Number(page.match(/data-price="([\d.]+)"/)?.[1]), price = Math.round(R.price(rate, usual) * 100);
    if (!(usual > 0) || !page.includes('data-cards="on"')) return json(503, { error: "off" });

    const items = visits ? [["Cat sitting visit", price, visits]] : [];
    if (fees) items.push(["Fees", fees, 1]);
    if (tip) items.push(["Tip", tip * 100, 1]);
    const form = new URLSearchParams({
      mode: "payment",
      success_url: `${site}/pay?paid`,
      cancel_url: `${site}/pay?back`,
      "payment_intent_data[description]": paying(visits, fees, tip),
    });
    items.forEach(([name, cents, count], i) => {
      form.set(`line_items[${i}][price_data][currency]`, "usd");
      form.set(`line_items[${i}][price_data][unit_amount]`, cents);
      form.set(`line_items[${i}][price_data][product_data][name]`, name);
      form.set(`line_items[${i}][quantity]`, count);
    });
    // Pay-later plans cost about twice as much in fees, so they stay off.
    ["klarna", "affirm", "afterpay_clearpay"].forEach((type, i) => form.set(`excluded_payment_method_types[${i}]`, type));

    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "stripe-version": "2026-12-16.endive" },
      body: form,
    });
    const session = await res.json();
    if (!res.ok || !session.url) throw new Error(session.error?.message || `Stripe answered ${res.status}`);
    return json(200, { url: session.url });
  } catch (e) {
    console.error("checkout:", e.message);
    return json(502, { error: "stripe" });
  }
};

export const config = { path: "/api/checkout", method: ["GET", "POST"] };
