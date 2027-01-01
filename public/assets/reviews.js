/* Reads the reviews from Firebase. Shared by the site and the editor.
   The Firebase key is meant to be public: it only says which project to talk to. */
(() => {
  const config = {
    apiKey: "AIzaSyCOoZ_Eyy_p1gyO-1k8wJPe11g2qkFEaQE",
    authDomain: "cat-sitting-reviews-data.firebaseapp.com",
    projectId: "cat-sitting-reviews-data",
    storageBucket: "cat-sitting-reviews-data.firebasestorage.app",
    messagingSenderId: "207029228993",
    appId: "1:207029228993:web:c3f822c187299641d64b40",
  };
  /* Last names become an initial: "Allison Smith" is "Allison S." and "Dean & Michelle Smith" is "Dean & Michelle S." */
  const TITLE = /^(mr|mrs|ms|miss|mx|dr|the)\.?$/i, ENDING = /^(jr|sr|ii|iii|iv)\.?$/i, FAMILY = /^family$/i;
  const person = (part) => {
    const words = part.split(/\s+/).filter((w) => /\p{L}/u.test(w)), titles = [];
    if (words.some((w) => /['\u2019]s$/i.test(w))) return part; // like "Luna's mom"
    while (words.length > 1 && TITLE.test(words[0])) titles.push(words.shift());
    while (words.length > 1 && ENDING.test(words.at(-1))) words.pop();
    const family = words.length > 1 && FAMILY.test(words.at(-1)) ? [words.pop()] : [];
    if (words.length < 2 && !titles.length && !family.length) return part;
    const last = `${words.at(-1).match(/\p{L}/u)[0].toUpperCase()}.`;
    return [...titles, ...(words.length > 1 ? [words[0]] : []), last, ...family].join(" ");
  };
  const shortName = (name) => {
    const [, who, more] = name.trim().match(/^([^(]*?)(\s*\(.*)?$/s);
    return who.split(/(\s*[&+,/]\s*|\s+and\s+)/i).map((part, i) => (i % 2 ? part : person(part))).join("") + (more || "");
  };
  const read = async () => {
    const out = [];
    let page = "";
    do {
      const url = new URL(`https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents/reviews`);
      url.search = new URLSearchParams({ pageSize: 300, key: config.apiKey, ...(page && { pageToken: page }) });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Reviews ${res.status}`);
      const data = await res.json();
      for (const d of data.documents || []) {
        const f = d.fields || {};
        out.push({
          id: d.name.split("/").pop(),
          author: shortName(String(f.author?.stringValue || "")),
          text: String(f.text?.stringValue || ""),
          rating: Math.min(5, Math.max(0, Math.round(Number(f.rating?.integerValue ?? f.rating?.doubleValue) || 0))),
          at: Date.parse(f.createdAt?.timestampValue || "") || 0,
        });
      }
      page = data.nextPageToken || "";
    } while (page);
    return out;
  };
  /* The day a review shows. One set in the editor wins ("" means show none), or else it's the day it was sent. */
  const DAY = /^\d{4}-\d\d-\d\d$/;
  const sentOn = (r) => (r.at ? new Date(r.at).toLocaleDateString("sv-SE", { timeZone: "America/Los_Angeles" }) : "");
  const day = (r, dates) => { const d = dates?.[r.id] ?? sentOn(r); return DAY.test(d) ? d : ""; };
  const nice = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  // For sorting. A review without a date keeps its place from when it was sent, or counts as the oldest.
  const when = (r, dates) => (DAY.test(dates?.[r.id]) ? Date.parse(`${dates[r.id]}T19:00:00Z`) : r.at);
  /* True when two reviews are the same one, left in both places. Small changes to the words or the name don't matter. */
  const words = (t) => new Set(t.toLowerCase().normalize("NFKD").replace(/['\u2019\u0300-\u036f]/g, "").match(/[\p{L}\p{N}]+/gu) || []);
  const same = (a, b) => {
    const x = words(a.text), y = words(b.text), both = [...x].filter((w) => y.has(w)).length, names = words(b.author);
    const oneName = [...words(a.author)].some((w) => w.length > 2 && names.has(w));
    return both > 0 && (both / Math.max(x.size, y.size) >= 0.75 || (oneName && both / Math.min(x.size, y.size) >= 0.75));
  };
  let pending = null;
  globalThis.CMReviews = {
    config, sentOn, day, nice, when, same, shortName,
    load: () => (pending ||= read().catch((e) => { pending = null; throw e; })),
    forget: () => { pending = null; },
  };
})();
