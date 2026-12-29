/* The years of cat sitting and the © year. They follow Pacific time, so they flip at midnight in the Highlands.
   Ages are worked out in netlify/functions/ages.mjs instead, to keep the birthdays private. */
(() => {
  const year = (now = new Date()) => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric" }).format(now));
  const years = (since, now) => year(now) - Number(since);
  globalThis.CMNumbers = { year, years };
})();
