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
  const dates = (from, to, every = 1) => {
    to = lastVisit(from, to, every);
    const [a, b] = [from, to].map(parts), long = days(from, to, every);
    if (from === to) return `${a.text}, ${a.y}`;
    if (every > 1 && long <= 10) { // Dec 22, 24 and 26, 2026
      const all = Array.from({ length: long }, (_, n) => parts(dayAfter(from, n * every)));
      return [...new Set(all.map((d) => d.y))].map((y) => {
        const said = all.filter((d) => d.y === y).map((d, n, year) => (d.m === year[n - 1]?.m ? d.day : d.text));
        return `${[said.slice(0, -1).join(", "), said.at(-1)].filter(Boolean).join(" and ")}, ${y}`;
      }).join(", then ");
    }
    const range = a.y !== b.y ? `${a.text}, ${a.y} to ${b.text}, ${b.y}` : `${a.text} to ${a.m === b.m ? b.day : b.text}, ${b.y}`;
    return every > 1 ? `${range}, every other day` : range;
  };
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
  const START = "2020-01-01"; // days are counted from here, up to 2064

  const booking = {
    days, dates, lastVisit, name,
    fits: (date) => dayNumber(date) >= dayNumber(START) && dayNumber(date) < dayNumber(START) + 16384,
    // A tip goes on the end: -40 is $40.
    write: (b, tip = 0) => {
      const to = lastVisit(b.from, b.to, b.every), every = b.from === to ? 1 : b.every, bytes = [];
      let n = (((b.visits * 16384 + dayNumber(b.from) - dayNumber(START)) * 512 + days(b.from, to) - 1) * 2 + b.each - 1) * 2 + every - 1;
      while (bytes.length < 5) { bytes.unshift(n % 256); n = Math.floor(n / 256); }
      bytes.push(...new TextEncoder().encode(name(b.name || "").trim()));
      const key = checkFor(bytes); // catches a link that lost a piece, and mixes up the rest so two bookings never look alike
      return swap([1, key >> 8, key & 255, ...mix(bytes, key)], 256, 36).map((d) => d.toString(36)).join("") + (tip ? `-${tip}` : "");
    },
    read: (hash) => {
      const m = String(hash).toLowerCase().match(/^#?([a-z0-9]{11,300})(?:-(\d{1,5}))?$/);
      if (!m) return booking.readOld(hash);
      const [one, a, b, ...rest] = swap([...m[1]].map((c) => parseInt(c, 36)), 36, 256), key = a * 256 + b, bytes = mix(rest, key);
      if (one !== 1 || bytes.length < 5 || checkFor(bytes) !== key) return null;
      let n = bytes.slice(0, 5).reduce((sum, byte) => sum * 256 + byte, 0);
      const take = (size) => { const part = n % size; n = Math.floor(n / size); return part; };
      const every = take(2) + 1, each = take(2) + 1, long = take(512), from = dayAfter(START, take(16384));
      return { visits: n, from, to: dayAfter(from, long), every, each, name: name(new TextDecoder().decode(new Uint8Array(bytes.slice(5)))).trim(), tip: Number(m[2] || 0) };
    },
    // The first links looked like 8-20270103-20270106-2t40~Sarah_Miller. Any that were sent still work.
    readOld: (hash) => {
      const m = String(hash).match(/^#?([1-9]\d{0,2})-(\d{8})-(\d{8})-([12])(?:t(\d{1,5}))?(?:~(.*))?$/);
      if (!m) return null;
      const [from, to] = [m[2], m[3]].map((d) => d.replace(/(....)(..)(..)/, "$1-$2-$3")), long = days(from, to);
      let who = "";
      try { who = name(decodeURIComponent(m[6] || "").replace(/_/g, " ")).trim(); } catch {}
      return long >= 1 && long <= 366 ? { visits: Number(m[1]), from, to, every: 1, each: Number(m[4]), name: who, tip: Number(m[5] || 0) } : null;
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
    // Each day the dates cover and how many visits it gets. "plan" has the days that were changed by hand.
    days: (b) => Array.from({ length: days(b.from, b.to, b.every) }, (_, n) => {
      const date = dayAfter(b.from, n * b.every);
      return [date, b.plan?.[date] ?? b.each];
    }),
    // The same days without the empty ones, plus what's been done: 0 is not yet, 1 is visited, and a time is when.
    marked: (b) => trips.days(b).filter(([, n]) => n).map(([date, n]) => [date, n, Array.from({ length: n }, (_, i) => b.done?.[date]?.[i] || 0)]),
    total: (b) => trips.days(b).reduce((sum, [, n]) => sum + n, 0),
    // The dates in words. A day that was taken out turns "Jan 3, 5 and 7" back into "Jan 3 to 7".
    dates: (marked, every) => {
      const [from, to] = [marked[0][0], marked.at(-1)[0]];
      return dates(from, to, days(from, to, every) === marked.length ? every : 1);
    },
  };
  globalThis.CMNumbers = { year, years, booking, trips };
})();
