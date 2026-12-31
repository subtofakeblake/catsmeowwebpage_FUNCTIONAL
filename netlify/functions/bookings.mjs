// Bookings live in Netlify's private storage, never in the repo, because they say when someone is away.
// /api/bookings needs the editor's GitHub key. /api/booking shows one booking to whoever has its long random code.
import { randomBytes } from "node:crypto";
import { getStore } from "@netlify/blobs";
import allowed from "../allowed.mjs";
import { drop, finish } from "../media.mjs";

const { rates: R, booking: B, trips: T, media: M, incidents: I } = globalThis.CMNumbers;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const box = () => getStore({ name: "bookings", consistency: "strong" });
const CODE = /^[0-9a-v]{16}$/;

const tries = new Map();
const tooMany = (ip) => {
  const now = Date.now(), mine = (tries.get(ip) || []).filter((t) => now - t < 6e4);
  if (tries.size > 500) tries.clear();
  tries.set(ip, [...mine, now]);
  return mine.length >= 60;
};

// Keeps only what a booking can have, or gives back nothing if the dates don't work.
const tidy = (b) => {
  if (!T.fits(b?.from, b?.to)) return null;
  const trip = {
    name: B.name(b.name || "").trim(), cats: T.line(b.cats, 80), note: T.lines(b.note, 600),
    from: b.from, to: b.to, every: b.every === 2 ? 2 : 1, each: b.each === 2 ? 2 : 1, rate: R.has(b.rate) ? b.rate : 0, plan: {},
  };
  for (const [date, normal] of T.days(trip)) {
    const n = b.plan?.[date];
    if (Object.keys(T.half).includes(n) || (Number.isInteger(n) && n >= 0 && n <= T.MOST && n !== normal)) trip.plan[date] = n;
  }
  return T.total(trip) ? trip : null;
};

const incidentOf = (i) => {
  const { id, date, fee = 0 } = i || {}, what = T.line(i?.what, 120);
  if (!Number.isInteger(fee) || fee < 0 || fee > I.BIGGEST) return null;
  return /^[0-9a-v]{8}$/.test(id) && (date === "" || (B.fits(date) && date <= T.today())) && what ? { id, cat: T.line(i.cat, 80), what, date, more: T.lines(i.more, 400), ...(fee && { fee }), added: new Date().toISOString() } : null;
};

// Two people can press buttons at the same moment, and storage can fail without saying so.
// So a save only counts once it has been read back. If something else is there, it's done again on top of that.
const change = async (id, edit) => {
  for (let i = 0; i < 8; i++) {
    const now = await box().getWithMetadata(id, { type: "json" });
    if (!now) return json(404, { error: "gone" });
    const next = edit(now.data);
    if (!next) return json(400, { error: "wrong" });
    if (JSON.stringify(next) === JSON.stringify(now.data)) return json(200, next);
    await box().setJSON(id, next, now.etag ? { onlyIfMatch: now.etag } : {});
  }
  return json(409, { error: "busy" });
};

const look = async (req, context) => {
  if (tooMany(context?.ip)) return json(429, { error: "slow down" });
  const raw = await req.text(), { id } = raw.length < 100 ? JSON.parse(raw) : {};
  const b = CODE.test(id) ? await box().get(id, { type: "json" }) : null;
  if (!b) return json(404, { error: "gone" });
  const { name, cats, note, from, to, every, each, plan = {}, rate = 0, media = [], incidents = [] } = b;
  const owed = T.owed(b);
  return json(200, { name, cats, note, from, to, every, each, plan, rate, days: T.marked(b), paid: !!b.paid && !owed.extra, ...(b.paid && { visitsPaid: true }), media,
    incidents: incidents.map((i) => (i.fee ? { ...i, left: owed.fees[i.id] || 0 } : i)) });
};

const act = async (req) => {
  const raw = await req.text();
  if (raw.length > 2e4) return json(400, { error: "wrong" });
  const { do: what, id, booking, date, slot, on, item, incident, nth = 1, only } = JSON.parse(raw);
  if (what === "save" && !id) {
    const trip = tidy(booking);
    if (!trip) return json(400, { error: "wrong" });
    const code = Array.from(randomBytes(16), (n) => (n % 32).toString(32)).join("");
    const made = { id: code, ...trip, done: {}, paid: "", made: new Date().toISOString() };
    await box().setJSON(code, made);
    return json(200, made);
  }
  if (!CODE.test(id)) return json(404, { error: "gone" });
  if (what === "save") return change(id, (b) => { const trip = tidy(booking); return trip && { ...b, ...trip }; });
  if (what === "visited") {
    return change(id, (b) => {
      const today = T.today(), day = T.marked(b).find(([d]) => d === date);
      if (!day || !Number.isInteger(slot) || slot < 0 || slot >= day[1] || date > today) return null;
      const marks = [...day[2]];
      // A visit marked on another day has no time, because nobody pressed the button when it happened.
      marks[slot] = !on ? 0 : marks[slot] || (date === today ? new Date().toISOString() : 1);
      return { ...b, done: { ...b.done, [date]: marks } };
    });
  }
  if (what === "paid") { // "nth" says which payment is added or undone, so doing it twice changes nothing
    return change(id, (b) => {
      const all = b.payments || (b.paid ? [{ on: b.paid }] : []), { fees, extra } = T.owed(b);
      if (on ? all.length >= nth || (b.paid && !extra) : all.length < nth) return b;
      const payments = on ? [...all, { on: T.today(), ...(extra && only !== "visits" && { fees }) }] : all.slice(0, Math.max(0, nth - 1));
      return { ...b, paid: payments.length ? b.paid || T.today() : "", payments };
    });
  }
  if (what === "incident") { // a new one, or a change to one that's there
    const made = incidentOf(incident);
    if (!made) return json(400, { error: "wrong" });
    const before = (await box().get(id, { type: "json" }))?.incidents || [];
    if (before.length >= I.MOST && !before.some((i) => i.id === made.id)) return json(400, { error: "many" });
    return change(id, (b) => {
      const all = b.incidents || [], old = all.find((i) => i.id === made.id);
      return { ...b, incidents: old ? all.map((i) => (i === old ? { ...made, added: old.added } : i)) : [...all, made] };
    });
  }
  if (what === "forget") return change(id, (b) => ({ ...b, incidents: (b.incidents || []).filter((i) => i.id !== item) }));
  if (what === "add") { // a picture or video whose pieces are all here
    const before = await box().get(id, { type: "json" });
    if (!before) return json(404, { error: "gone" });
    const old = (before.media || []).find((m) => m.id === item?.id); // sent twice
    if (old) return json(200, before);
    if ((before.media || []).length >= M.MOST) return json(400, { error: "full" });
    const made = await finish(item);
    if (!made) return json(400, { error: "missing" });
    const res = await change(id, (b) => ({ ...b, media: [...(b.media || []).filter((m) => m.id !== made.id), made] }));
    if (!res.ok) await drop(made.id);
    return res;
  }
  if (what === "remove") {
    const mine = (await box().get(id, { type: "json" }))?.media?.some((m) => m.id === item);
    const res = await change(id, (b) => ({ ...b, media: (b.media || []).filter((m) => m.id !== item) }));
    if (mine && res.ok) await drop(item);
    return res;
  }
  if (what === "delete") {
    const media = (await box().get(id, { type: "json" }))?.media || [];
    await box().delete(id);
    await Promise.all(media.map((m) => drop(m.id)));
    return json(200, { id });
  }
  return json(400, { error: "wrong" });
};

export default async (req, context) => {
  try {
    if (new URL(req.url).pathname.endsWith("/booking")) return req.method === "POST" ? await look(req, context) : json(405, { error: "wrong" });
    if (!(await allowed(req))) return json(401, { error: "locked" });
    if (req.method === "POST") return await act(req);
    const { blobs } = await box().list();
    return json(200, (await Promise.all(blobs.map(({ key }) => box().get(key, { type: "json" })))).filter(Boolean));
  } catch (e) {
    if (e instanceof SyntaxError) return json(400, { error: "wrong" });
    console.error("bookings:", e.message); // never the booking itself
    return json(500, { error: "broken" });
  }
};

export const config = { path: ["/api/bookings", "/api/booking"], method: ["GET", "POST"] };
