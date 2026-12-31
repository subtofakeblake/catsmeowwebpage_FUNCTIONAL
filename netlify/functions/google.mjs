// Our reviews on Google, for the Reviews page. Off until GOOGLE_KEY is set in Netlify.
// Google doesn't let sites keep copies of its reviews, so this asks for them each time and saves only how many times it asked.
import { getStore } from "@netlify/blobs";

const PLACE = "ChIJze798tuvnacRHbO35pgKCT4"; // The Cat's Meow Highlands
const MOST = 30; // times a day. The first 1,000 a month are free, so this never gets close to costing anything.
const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|axios/i;

const send = (reviews, status = 200) => new Response(JSON.stringify({ reviews }), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const google = (link, host) => { try { const u = new URL(link); return u.protocol === "https:" && host.test(u.hostname) ? u.href : ""; } catch { return ""; } };

// Each ask takes one numbered spot, and a spot can only be taken once.
const askedTooMuch = async () => {
  const store = getStore("google"), today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  const { blobs } = await store.list(), used = blobs.filter((b) => b.key.startsWith(`${today}/`)).length;
  if (!used) await Promise.all(blobs.map((b) => store.delete(b.key)));
  for (let n = used; n < MOST; n++) if ((await store.set(`${today}/${n}`, "1", { onlyIfNew: true })).modified) return false;
  return true;
};

export default async (req) => {
  const key = (process.env.GOOGLE_KEY || "").trim();
  if (!key || BOTS.test(req.headers.get("user-agent") || "bot")) return send([]);
  try {
    if (await askedTooMuch()) return send([]);
    const res = await fetch(`https://places.googleapis.com/v1/places/${PLACE}?languageCode=en`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "reviews" }, signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`${res.status} ${data.error?.status || ""}`);
    return send((data.reviews || []).map((r) => ({
      author: String(r.authorAttribution?.displayName || "Someone on Google"),
      profile: google(r.authorAttribution?.uri, /(^|\.)google\.com$/),
      photo: google(r.authorAttribution?.photoUri, /^lh3\.googleusercontent\.com$/),
      text: String(r.text?.text || r.originalText?.text || ""),
      rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0))),
      at: Date.parse(r.publishTime || "") || 0,
      link: google(r.googleMapsUri, /(^|\.)google\.com$/),
    })));
  } catch (e) {
    console.error("google:", e.message);
    return send([], 502);
  }
};

export const config = {
  path: "/api/google",
  method: "GET",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
