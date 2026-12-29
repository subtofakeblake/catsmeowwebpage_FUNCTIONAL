// Adds up the visits for the Admin tab. Only answers to a GitHub key that can write to the site's repo.
import { getStore } from "@netlify/blobs";
import repo from "../../public/assets/repo.mjs";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const dayOf = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(ms);

const allowed = async (key) => {
  if (!key) return false;
  const res = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.name}`, {
    headers: { authorization: `Bearer ${key}`, accept: "application/vnd.github+json", "user-agent": "site-editor" },
  });
  return res.ok && (await res.json()).permissions?.push === true;
};

export default async (req) => {
  if (!(await allowed((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")))) return json(401, { error: "locked" });

  const span = [7, 30, 90].includes(Number(new URL(req.url).searchParams.get("days"))) ? Number(new URL(req.url).searchParams.get("days")) : 30;
  // Step back from noon so a daylight saving change can't skip or repeat a day.
  const noon = Date.parse(`${dayOf(Date.now())}T12:00:00Z`);
  const dates = Array.from({ length: span * 2 }, (_, i) => new Date(noon - (span * 2 - 1 - i) * 864e5).toISOString().slice(0, 10));
  const index = new Map(dates.map((d, i) => [d, i]));

  const store = getStore("visits");
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const lists = await Promise.all(months.map((m) => store.list({ prefix: `hit/${m}-` })));

  const blank = () => ({ views: 0, visitors: new Set(), messages: 0, reviews: 0 });
  const now = blank(), before = blank();
  const days = dates.slice(span).map((date) => ({ date, ...blank() }));
  const pages = {}, sources = {}, devices = {}, countries = {};
  const add = (o, k) => { o[k] = (o[k] || 0) + 1; };

  for (const { blobs } of lists) for (const { key } of blobs) {
    const [head, type, page, visitor, device, country, ref] = key.split("~");
    const date = head.split("/")[1], i = index.get(date);
    if (i === undefined) continue;
    const day = i >= span ? days[i - span] : null;
    for (const t of day ? [now, day] : [before]) {
      if (type === "view") { t.views++; t.visitors.add(`${date}:${visitor}`); }
      else if (type === "message") t.messages++;
      else if (type === "review") t.reviews++;
    }
    if (day && type === "view") {
      add(pages, page); add(devices, device); add(sources, ref || "direct");
      if (country) add(countries, country);
    }
  }
  const total = (t) => ({ views: t.views, visitors: t.visitors.size, messages: t.messages, reviews: t.reviews });
  return json(200, { span, now: total(now), before: total(before), days: days.map((d) => ({ date: d.date, ...total(d) })), pages, sources, devices, countries });
};

export const config = {
  path: "/api/stats",
  method: "GET",
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
