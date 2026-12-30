/* The years of cat sitting and the © year. They follow Pacific time, so they flip at midnight in the Highlands.
   Ages are worked out in netlify/functions/ages.mjs instead, to keep the birthdays private. */
(() => {
  const year = (now = new Date()) => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric" }).format(now));
  const years = (since, now) => year(now) - Number(since);

  /* Payment links. The part after the # holds the booking: 8-20270103-20270106-2 is 8 visits, Jan 3 to 6, 2027, 2 a day.
     It can end with a tip and a name: t40~Sarah_Miller.
     Browsers never send that part to the site, so someone's name and the days they're away aren't saved anywhere. */
  const dayNumber = (date) => {
    const at = /^\d{4}-\d\d-\d\d$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
    return at && new Date(at).toISOString().startsWith(date) ? at / 864e5 : NaN;
  };
  const days = (from, to) => dayNumber(to) - dayNumber(from) + 1;
  const dates = (from, to) => {
    const [a, b] = [from, to].map((d) => {
      const [y, m, day] = d.split("-").map(Number);
      return { y, m, text: `${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" }).format(Date.UTC(y, m - 1, 15))} ${day}`, day };
    });
    if (from === to) return `${a.text}, ${a.y}`;
    if (a.y !== b.y) return `${a.text}, ${a.y} to ${b.text}, ${b.y}`;
    return `${a.text} to ${a.m === b.m ? b.day : b.text}, ${b.y}`;
  };
  // Letters, numbers and simple marks only, so a link can't be made to say just anything on the Pay page.
  const name = (text) => [...String(text).normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .,&'’-]/gu, "").replace(/ +/g, " ").trimStart()].slice(0, 40).join("");
  const nameIn = (text) => { try { return name(decodeURIComponent(text).replace(/_/g, " ")).trim(); } catch { return ""; } };
  const nameOut = (text) => encodeURIComponent(name(text).trim().replace(/ /g, "_")).replace(/['.]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const booking = {
    days, dates, name,
    write: (b, tip = 0) => `${[b.visits, b.from.replace(/-/g, ""), b.to.replace(/-/g, ""), b.each].join("-")}${tip ? `t${tip}` : ""}${name(b.name || "").trim() ? `~${nameOut(b.name)}` : ""}`,
    read: (hash) => {
      const m = String(hash).match(/^#?([1-9]\d{0,2})-(\d{8})-(\d{8})-([12])(?:t\d{1,5})?(?:~(.*))?$/);
      if (!m) return null;
      const [from, to] = [m[2], m[3]].map((d) => d.replace(/(....)(..)(..)/, "$1-$2-$3")), long = days(from, to);
      return long >= 1 && long <= 366 ? { visits: Number(m[1]), from, to, each: Number(m[4]), name: nameIn(m[5] || "") } : null;
    },
  };
  globalThis.CMNumbers = { year, years, booking };
})();
