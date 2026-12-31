/* The years of cat sitting and the © year. They follow Pacific time, so they flip at midnight in the Highlands.
   Ages are worked out in netlify/functions/ages.mjs instead, to keep the birthdays private. */
(() => {
  const year = (now = new Date()) => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric" }).format(now));
  const years = (since, now) => year(now) - Number(since);

  /* Payment links. The part after the # is the visits, the dates and the client's name, packed into one short code.
     The code only keeps them from showing in the link: anyone who opens it still sees them on the Pay page.
     Browsers never send that part to the site, so someone's name and the days they're away aren't saved anywhere. */
  const dayNumber = (date) => {
    const at = /^\d{4}-\d\d-\d\d$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
    return at && new Date(at).toISOString().startsWith(date) ? at / 864e5 : NaN;
  };
  const days = (from, to, every = 1) => Math.floor((dayNumber(to) - dayNumber(from)) / every) + 1;
  const dayAfter = (from, n) => new Date((dayNumber(from) + n) * 864e5).toISOString().slice(0, 10);
  const lastVisit = (from, to, every = 1) => dayAfter(from, (days(from, to, every) - 1) * every); // Dec 22 to 27, every other day, ends on Dec 26
  const parts = (d) => {
    const [y, m, day] = d.split("-").map(Number);
    return { y, m, text: `${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" }).format(Date.UTC(y, m - 1, 15))} ${day}`, day };
  };
  const listed = (all) => { // Dec 22, 24 and 26, 2026
    all = all.map(parts);
    return [...new Set(all.map((d) => d.y))].map((y) => {
      const said = all.filter((d) => d.y === y).map((d, n, year) => (d.m === year[n - 1]?.m ? d.day : d.text));
      return `${[said.slice(0, -1).join(", "), said.at(-1)].filter(Boolean).join(" and ")}, ${y}`;
    }).join(", then ");
  };
  const dates = (from, to, every = 1) => {
    to = lastVisit(from, to, every);
    const [a, b] = [from, to].map(parts), long = days(from, to, every);
    if (from === to) return `${a.text}, ${a.y}`;
    if (every > 1 && long <= 10) return listed(Array.from({ length: long }, (_, n) => dayAfter(from, n * every)));
    const range = a.y !== b.y ? `${a.text}, ${a.y} to ${b.text}, ${b.y}` : `${a.text} to ${a.m === b.m ? b.day : b.text}, ${b.y}`;
    return every > 1 ? `${range}, every other day` : range;
  };
  // Each day the dates cover: the date, how many visits, and "am" or "pm" when it's just a morning or an afternoon.
  // "plan" has the days that aren't like the rest: { "2027-01-03": "pm" }, or a number of visits.
  const schedule = (b) => Array.from({ length: days(b.from, b.to, b.every) }, (_, n) => {
    const date = dayAfter(b.from, n * b.every), own = b.plan?.[date], half = own === "am" || own === "pm";
    return [date, half ? 1 : own ?? b.each, half ? own : ""];
  });
  const KINDS = ["", "am", "pm", 0, 1, 2, 3]; // how a link writes down a day that isn't like the rest. Only add to the end.
  // Letters, numbers and simple marks only, so a link can't be made to say just anything on the Pay page.
  const name = (text) => [...String(text).normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .,&'’-]/gu, "").replace(/ +/g, " ").trimStart()].slice(0, 40).join("");
  const swap = (digits, from, to) => { // the same number, written with a different set of digits
    const out = [];
    for (let carry of digits) {
      for (let i = 0; i < out.length || carry; i++) {
        carry += (out[i] || 0) * from;
        out[i] = carry % to;
        carry = Math.floor(carry / to);
      }
    }
    return out.reverse();
  };
  const checkFor = (bytes) => { const h = bytes.reduce((n, b) => Math.imul(n ^ b, 0x01000193), 0x811c9dc5); return (h ^ (h >>> 16)) & 0xffff; };
  const mix = (bytes, key) => bytes.map((b) => { key = (Math.imul(key ^ (key >>> 13), 0x5bd1e995) + 0x3c6ef372) | 0; return b ^ (key >>> 24); });
  // What some clients pay for a visit. Everyone else (0) pays the price on the Pricing page.
  // Links and bookings only keep the place in this list, so only add to the end.
  const RATES = [["Regular"], ["Original", 10], ["2025 pricing", 12]];
  const rates = {
    names: RATES.map(([words]) => words),
    has: (n) => Number.isInteger(n) && n > 0 && n < RATES.length,
    price: (n, usual) => (rates.has(n) ? RATES[n][1] : usual),
  };
  // $45 or $184.37, from cents
  const money = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
  // What a payment is for, the way Venmo and Stripe show it.
  const paying = (visits, fees, tip) => {
    const [first, ...rest] = [visits && `${visits} visit${visits === 1 ? "" : "s"}`, fees && `${money(fees)} in fees`, tip && `$${tip} tip`].filter(Boolean);
    return `Cat sitting, ${first}${rest.length ? ` plus ${rest.join(" and ")}` : ""}`;
  };
  const START = "2020-01-01"; // days are counted from here, up to 2064

  const booking = {
    days, dates, lastVisit, name,
    fits: (date) => dayNumber(date) >= dayNumber(START) && dayNumber(date) < dayNumber(START) + 16384,
    // A tip goes on the end: -40 is $40.
    write: (b, tip = 0) => {
      const to = lastVisit(b.from, b.to, b.every), every = b.from === to ? 1 : b.every, bytes = [];
      let n = (((b.visits * 16384 + dayNumber(b.from) - dayNumber(START)) * 512 + days(b.from, to) - 1) * 2 + b.each - 1) * 2 + every - 1;
      while (bytes.length < 5) { bytes.unshift(n % 256); n = Math.floor(n / 256); }
      const all = schedule({ ...b, to, every }), end = all.length - 1, odd = new Map(all.map(([, visits, half], i) => [i, half || visits]).filter(([, kind]) => kind !== b.each));
      const own = rates.has(b.rate);
      if (own) bytes.push(b.rate);
      if (odd.size) {
        // It's nearly always the first or the last day, so those two share one number. Any others come after it.
        const code = (i) => KINDS.indexOf(odd.get(i) ?? ""), more = [...odd.keys()].filter((i) => i && i !== end);
        bytes.push(code(0) * 32 + (end ? code(end) : 0) * 4 + (more.length ? 1 : 0));
        if (more.length) bytes.push(more.length >> 8, more.length & 255, ...more.flatMap((i) => [i >> 5, (i & 31) * 8 + code(i)]));
      }
      bytes.push(...new TextEncoder().encode(name(b.name || "").trim()));
      const key = checkFor(bytes); // catches a link that lost a piece, and mixes up the rest so two bookings never look alike
      return swap([1 + (odd.size ? 1 : 0) + (own ? 2 : 0), key >> 8, key & 255, ...mix(bytes, key)], 256, 36).map((d) => d.toString(36)).join("") + (tip ? `-${tip}` : "");
    },
    read: (hash) => {
      const m = String(hash).toLowerCase().match(/^#?([a-z0-9]{11,300})(?:-(\d{1,5}))?$/);
      if (!m) return booking.readOld(hash);
      const [type, a, b, ...rest] = swap([...m[1]].map((c) => parseInt(c, 36)), 36, 256), key = a * 256 + b, bytes = mix(rest, key);
      const odd = type === 2 || type === 4, own = type === 3 || type === 4; // days that aren't like the rest, and a rate of their own
      if (!(type >= 1 && type <= 4) || bytes.length < 5 + odd + own || checkFor(bytes) !== key) return null;
      let n = bytes.splice(0, 5).reduce((sum, byte) => sum * 256 + byte, 0);
      const take = (size) => { const part = n % size; n = Math.floor(n / size); return part; };
      const every = take(2) + 1, each = take(2) + 1, long = take(512), from = dayAfter(START, take(16384));
      const trip = { visits: n, from, to: dayAfter(from, long), every, each, plan: {}, rate: 0, name: "", tip: Number(m[2] || 0) };
      if (own && !rates.has((trip.rate = bytes.shift()))) return null;
      if (odd) {
        const all = schedule(trip), put = (i, kind) => { if (all[i] && kind && kind < KINDS.length) trip.plan[all[i][0]] = KINDS[kind]; };
        const ends = bytes.shift();
        put(0, ends >> 5);
        put(all.length - 1, (ends >> 2) & 7);
        if (ends & 1) for (let left = bytes.shift() * 256 + bytes.shift(); left > 0; left--) { const [hi, lo] = bytes.splice(0, 2); put(hi * 32 + (lo >> 3), lo & 7); }
      }
      trip.name = name(new TextDecoder().decode(new Uint8Array(bytes))).trim();
      return trip;
    },
    // The first links looked like 8-20270103-20270106-2t40~Sarah_Miller. Any that were sent still work.
    readOld: (hash) => {
      const m = String(hash).match(/^#?([1-9]\d{0,2})-(\d{8})-(\d{8})-([12])(?:t(\d{1,5}))?(?:~(.*))?$/);
      if (!m) return null;
      const [from, to] = [m[2], m[3]].map((d) => d.replace(/(....)(..)(..)/, "$1-$2-$3")), long = days(from, to);
      let who = "";
      try { who = name(decodeURIComponent(m[6] || "").replace(/_/g, " ")).trim(); } catch {}
      return long >= 1 && long <= 366 ? { visits: Number(m[1]), from, to, every: 1, each: Number(m[4]), plan: {}, rate: 0, name: who, tip: Number(m[5] || 0) } : null;
    },
  };

  /* Bookings made in Admin, which a client follows on /visits. Every day is a day in the Highlands, wherever the client is. */
  const HERE = "America/Los_Angeles";
  const trips = {
    MOST: 3, // visits in one day
    LONGEST: 92, // days in one booking
    today: (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: HERE }).format(now),
    say: (date, how = { weekday: "long", month: "long", day: "numeric" }) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...how }).format(Date.parse(`${date}T00:00:00Z`)),
    time: (iso) => new Intl.DateTimeFormat("en-US", { timeZone: HERE, hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\s/g, "\u00a0"), // "8:10 AM" stays on one line
    until: (date, now = trips.today()) => dayNumber(date) - dayNumber(now),
    line: (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max),
    lines: (text, max) => String(text ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max),
    fits: (from, to) => booking.fits(from) && booking.fits(to) && days(from, to) >= 1 && days(from, to) <= trips.LONGEST,
    half: { am: "morning", pm: "afternoon" },
    days: schedule,
    // The same days without the empty ones, plus what's been done: 0 is not yet, 1 is visited, and a time is when.
    marked: (b) => schedule(b).filter(([, n]) => n).map(([date, n, half]) => [date, n, Array.from({ length: n }, (_, i) => b.done?.[date]?.[i] || 0), half]),
    // Every visit is marked, or the last day is behind us.
    over: (marked) => marked.every(([, , marks]) => marks.every(Boolean)) || trips.until(marked.at(-1)[0]) < 0,
    total: (b) => trips.days(b).reduce((sum, [, n]) => sum + n, 0),
    // What a booking still owes. Each payment remembers the fees it covered, because one can be added after the visits are paid.
    owed: (b) => {
      const left = (i) => Math.max(0, (i.fee || 0) - (b.payments || []).reduce((n, p) => n + (p.fees?.[i.id] || 0), 0));
      const fees = Object.fromEntries((b.incidents || []).map((i) => [i.id, left(i)]).filter(([, n]) => n));
      return { visits: b.paid ? 0 : trips.total(b), fees, extra: Object.values(fees).reduce((n, x) => n + x, 0) };
    },
    // The dates in words, leaving out days without a visit at the start and the end.
    dates: (marked, every) => (every > 1 && marked.length <= 10 ? listed(marked.map(([date]) => date)) : dates(marked[0][0], marked.at(-1)[0], every)),
    // The days that aren't like the rest: "Jan 3, afternoon only".
    except: (b) => {
      const marked = trips.marked(b), [from, to] = marked.length ? [marked[0][0], marked.at(-1)[0]] : ["", ""];
      return schedule(b).filter(([date, n, half]) => (half || n !== b.each) && date >= from && date <= to && (n || b.every === 1 || marked.length > 10))
        .map(([date, n, half]) => `${parts(date).text}, ${half ? `${trips.half[half]}${b.each > 1 ? " only" : ""}` : n ? `${n} visit${n === 1 ? "" : "s"}` : "no visit"}`);
    },
  };
  // Pictures and videos on a booking.
  const media = {
    PART: 4e6, // bytes one upload can carry
    BIGGEST: 1e8, // bytes in a video
    MOST: 60, // on one booking
    // "3 new pictures and 1 new video"
    count: (list, word = "") => [["photo", "picture"], ["video", "video"]].map(([kind, name]) => [list.filter((m) => m.kind === kind).length, name])
      .filter(([n]) => n).map(([n, name]) => `${n} ${word}${name}${n === 1 ? "" : "s"}`).join(" and "),
  };
  // Something that happened while we were watching the cats. Admin and the client's page say it with the same words.
  const incidents = {
    MOST: 30,
    BIGGEST: 999999, // cents in a fee
    // "184.37" or "$1,200" in cents, 0 for nothing, or null if it isn't an amount.
    cents: (text) => {
      const m = String(text ?? "").replace(/[\s$]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").match(/^(\d{0,4})(?:\.(\d{0,2}))?$/);
      return m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")) : null;
    },
    // One that gets a fee later counts as new again.
    key: (i) => (i.fee ? `${i.id}-${i.fee}` : i.id),
    names: (cats) => String(cats ?? "").split(/\s*,\s*(?:and\s+)?|\s*&\s*|\s+and\s+/i).filter(Boolean),
    say: ({ cat, what, date }) => {
      let words = trips.line(what, 120).replace(/[.!\s]+$/, "");
      const start = cat && [`your cats ${cat} `, `your cat ${cat} `, `${cat} `].find((s) => words.toLowerCase().startsWith(s.toLowerCase())); // someone typed the name too
      if (start) words = words.slice(start.length);
      if (!cat) words = words.charAt(0).toUpperCase() + words.slice(1);
      else if (/^[A-Z][a-z]/.test(words)) words = words.charAt(0).toLowerCase() + words.slice(1);
      return `${cat ? `Your cat${incidents.names(cat).length > 1 ? "s" : ""} ${cat} ` : ""}${words}${date ? ` on ${trips.say(date)}` : " (date unknown)"}.`;
    },
    // Newest first. One without a date goes by the day it was added.
    sort: (list) => {
      const day = (i) => i.date || trips.today(new Date(i.added));
      return [...list].sort((a, b) => day(b).localeCompare(day(a)) || b.added.localeCompare(a.added));
    },
  };

  globalThis.CMNumbers = { year, years, money, paying, rates, booking, trips, media, incidents };
})();
