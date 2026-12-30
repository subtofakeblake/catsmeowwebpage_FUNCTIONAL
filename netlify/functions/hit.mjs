// Counts a visit, a sent message or a new review. Saves no names, no IP addresses and no cookies.
import { createHash, randomBytes } from "node:crypto";
import { getStore } from "@netlify/blobs";

const PAGES = new Set(["home", "about", "services", "pricing", "reviews", "contact", "pay", "visits"]);
const TYPES = new Set(["view", "message", "review"]);
const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|axios/i;
const day = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());

let salt = null;
// A random value that changes every day, so the same visitor can't be followed from one day to the next.
const dailySalt = async (store, today) => {
  if (salt?.day === today) return salt.value;
  const key = `salt/${today}`;
  await store.set(key, randomBytes(24).toString("hex"), { onlyIfNew: true });
  salt = { day: today, value: await store.get(key, { consistency: "strong" }) };
  return salt.value;
};

export default async (req, context) => {
  const done = new Response(null, { status: 204 });
  try {
    const agent = req.headers.get("user-agent") || "";
    const origin = req.headers.get("origin");
    if (!agent || BOTS.test(agent) || (origin && new URL(origin).host !== new URL(req.url).host)) return done;
    const raw = await req.text();
    if (raw.length > 500) return done;
    const { type, page, from, small } = JSON.parse(raw);
    if (!TYPES.has(type) || !PAGES.has(page)) return done;

    const store = getStore("visits");
    const today = day();
    const visitor = createHash("sha256").update(`${await dailySalt(store, today)}|${context.ip}|${agent}`).digest("hex").slice(0, 12);
    const site = String(from || "").toLowerCase().replace(/^www\./, "");
    const ref = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(site) ? site.slice(0, 80) : "";
    const country = /^[A-Z]{2}$/.test(context.geo?.country?.code || "") ? context.geo.country.code : "";
    // Everything is in the name of the entry, so two visits at the same moment can never overwrite each other.
    const id = Date.now().toString(36) + randomBytes(4).toString("hex");
    await store.set(["hit/" + today + "/" + id, type, page, visitor, small ? "phone" : "computer", country, ref].join("~"), "");
  } catch (e) {
    console.error("hit:", e.message);
  }
  return done;
};

export const config = {
  path: "/api/hit",
  method: "POST",
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
