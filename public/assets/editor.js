import repo from "./repo.mjs";

const API = "https://api.github.com";
const REPO = `/repos/${repo.owner}/${repo.name}`;
const N = globalThis.CMNumbers, T = N.trips, R = globalThis.CMRender, Reviews = globalThis.CMReviews;
const $ = (id) => document.getElementById(id);
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Everything on screen is built with this, so text is always text and never HTML. */
const h = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else if (k === "style") n.style.cssText = v;
    else if (k in n && k !== "list" && typeof v !== "string") n[k] = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false));
  return n;
};
const ICON = {
  up: "M12 19V5M6 11l6-6 6 6", down: "M12 5v14M6 13l6 6 6-6", trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  desktop: "M3 5h18v11H3zM9 20h6M12 16v4", phone: "M7 3h10v18H7zM11 18h2", open: "M14 5h5v5M19 5l-8 8M17 14v5H5V7h5", lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
};
const icon = (name) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", ICON[name]); s.append(p);
  return s;
};
const iconBtn = (name, label, onclick, more = {}) => h("button", { type: "button", class: "icon", title: label, "aria-label": label, onclick, ...more }, icon(name));

let toastTimer;
const toast = (msg) => {
  $("toast").textContent = msg;
  $("toast").classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("is-on"), 3600);
};

/* ==================== GitHub ==================== */
let key = "";
class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const gh = async (path, { method = "GET", body, raw } = {}) => {
  let res;
  try {
    res = await fetch(API + path, {
      method, cache: "no-store",
      headers: { Authorization: `Bearer ${key}`, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: body && JSON.stringify(body),
    });
  } catch { throw new ApiError(0, "GitHub couldn't be reached. Check your internet and try again."); }
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).message || `GitHub error ${res.status}`);
  return raw ? res.text() : res.json();
};

/* Says why a key doesn't work, or returns nothing when it does. */
const checkKey = async (deep) => {
  try {
    const info = await gh(REPO);
    if (!info.permissions?.push) return "That key can't change the Cat's Meow repo, so it can't open the editor.";
    // Saving a loose scrap of text proves the key can really write. It isn't attached to anything, so the site doesn't change.
    if (deep) await gh(`${REPO}/git/blobs`, { method: "POST", body: { content: "key check", encoding: "utf-8" } });
  } catch (e) {
    if (e.status === 0) return e.message;
    if (e.status === 401) return "That key isn't right. Check that you copied all of it.";
    if (e.status === 403 && /rate limit/i.test(e.message)) return "GitHub is asking for a short break. Try again in a few minutes.";
    if (e.status === 403) return "That key can only look at the repo. Give it Contents: Read and write.";
    if (e.status === 404) return "That key doesn't have access to the Cat's Meow repo.";
    return `GitHub answered with an error (${e.status}). Try again in a minute.`;
  }
};

/* ==================== Lock screen ==================== */
const KEY = "cm-key";
const savedKey = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || "";
const lockError = (msg) => { $("lock-error").textContent = msg || ""; $("lock-error").hidden = !msg; };

const lock = (msg) => {
  key = "";
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
  clearTimeout(idleTimer);
  $("app").hidden = true;
  $("app").replaceChildren();
  $("lock").hidden = false;
  document.title = "Site editor";
  lockError(msg);
  $("lock-key").value = "";
  $("lock-key").focus();
};

const unlock = async (candidate, { typed }) => {
  key = candidate;
  $("lock-go").disabled = true;
  $("lock-go").textContent = "Checking key";
  lockError("");
  let problem = await checkKey(typed);
  if (!problem) {
    try { await loadSite(); } catch (e) {
      problem = e.status === 404
        ? "The key works, but the new site isn't in the repo yet. Add the v2.0 files to GitHub first."
        : e.status === 0 ? e.message : "The key works, but the site's content couldn't be read. Try again in a minute.";
    }
  }
  $("lock-go").disabled = false;
  $("lock-go").textContent = "Unlock";
  if (problem) {
    key = "";
    // A saved key that stopped working is forgotten. A lost connection is not the key's fault, so keep it then.
    if (!/internet|short break|in a minute/.test(problem)) { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }
    lockError(problem);
    $("lock").classList.remove("is-wrong"); $("lock").offsetWidth; $("lock").classList.add("is-wrong");
    $("lock-key").focus();
    return;
  }
  if (typed) ($("lock-keep").checked ? localStorage : sessionStorage).setItem(KEY, candidate);
  if (localStorage.getItem("cm-owner") === null) localStorage.setItem("cm-owner", "1");
  $("lock-key").value = "";
  $("lock").hidden = true;
  $("app").hidden = false;
  buildApp();
  wake();
};

$("lock-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = $("lock-key").value.trim();
  if (v) unlock(v, { typed: true }); else lockError("Paste your GitHub key first.");
});
$("lock-key").addEventListener("focus", () => $("lock-cat").classList.add("is-shy"));
$("lock-key").addEventListener("blur", () => $("lock-cat").classList.remove("is-shy"));
addEventListener("pointermove", (e) => {
  if ($("lock").hidden) return;
  const r = $("lock-cat").getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy) || 1;
  $("lock-cat").style.setProperty("--lx", `${(dx / d) * 9}px`);
  $("lock-cat").style.setProperty("--ly", `${(dy / d) * 8}px`);
}, { passive: true });

/* Locks itself after 30 quiet minutes, unless this device was told to stay signed in. */
let idleTimer;
const wake = () => {
  clearTimeout(idleTimer);
  if (key && !localStorage.getItem(KEY)) idleTimer = setTimeout(() => lock("Locked after 30 minutes. Your unpublished changes are saved on this device."), 30 * 60e3);
};
["pointerdown", "keydown"].forEach((t) => addEventListener(t, wake, { passive: true }));

/* ==================== Content, drafts, undo ==================== */
const DRAFT = "cm-draft";
let base = null, content = null, headSha = "", undo = [], redo = [], lastEdit = 0;
let photos = {}; // path -> { url, data } for photos that aren't published yet

const at = (path, from = content) => path.split(".").reduce((o, k) => o?.[k], from);
const put = (path, value) => {
  const keys = path.split("."), last = keys.pop();
  keys.reduce((o, k) => o[k], content)[last] = value;
};
const dirty = () => !same({ ...content, updated: 0 }, { ...base, updated: 0 });

const head = async () => (await gh(`${REPO}/git/ref/heads/${repo.branch}`)).object.sha;
const contentAt = async (ref) => tidy(JSON.parse(await gh(`${REPO}/contents/content.json?ref=${encodeURIComponent(ref)}`, { raw: true })));

/* Today's ages, worked out by Netlify from its private BIRTHDAYS setting. */
let ages = {};
const liveAge = (name) => ages[name.trim().toLowerCase()];
const withAges = (c) => { for (const p of c.numbers.people) p.age = liveAge(p.name) ?? p.age; return c; };
const tidy = (c) => { c.reviews.dates ||= {}; c.reviews.google ??= ""; for (const { id } of R.PAGES) if (c[id]) c[id].description ??= ""; c.pay = { ...clone(R.PAY), ...c.pay }; return withAges(c); }; // older versions don't have these yet

const loadSite = async () => {
  checkStripe();
  ages = await fetch("/api/ages", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
  headSha = await head();
  base = await contentAt(headSha);
  content = clone(base);
  undo = []; redo = []; photos = {};
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT));
    if (d?.updated === base.updated && d.content) { content = tidy(d.content); if (dirty()) setTimeout(() => toast("Your unpublished changes are still here"), 400); }
    else if (d) localStorage.removeItem(DRAFT);
  } catch {}
};

const saveDraft = () => {
  if (!dirty()) return localStorage.removeItem(DRAFT);
  const keep = clone(content);
  if (photos[keep.about.photo]) keep.about.photo = base.about.photo; // new photos only live in this tab until they're published
  localStorage.setItem(DRAFT, JSON.stringify({ updated: base.updated, content: keep }));
};

/* Call before changing anything. Quick typing counts as one step. */
const remember = (typing) => {
  if (!typing || Date.now() - lastEdit > 900) { undo.push(JSON.stringify(content)); if (undo.length > 100) undo.shift(); }
  redo = [];
  lastEdit = typing ? Date.now() : 0;
};
const changed = (rebuild) => {
  saveDraft();
  refreshBar();
  if (rebuild) drawForm(true);
  queuePreview();
};
const step = (from, to) => {
  if (!from.length) return;
  to.push(JSON.stringify(content));
  content = JSON.parse(from.pop());
  lastEdit = 0;
  changed(true);
  if (view === "admin") drawAdmin();
};

/* ==================== What can be edited ==================== */
const text = (path, label, hint) => ({ type: "text", path, label, hint });
const area = (path, label, hint) => ({ type: "area", path, label, hint });
const rich = (path, label, hint) => ({ type: "rich", path, label, hint });
const TAB = (id) => ({ title: "Google search", fields: [
  text(`${id}.tab`, "Title", "The blue line people press on Google. It's also on the browser tab and in link previews. Say what the page is and where you are, in under 60 letters."),
  area(`${id}.description`, "Description", "The small text under it, in under 155 letters. Leave it empty to use the headline and intro."),
] });

const PANELS = [
  { id: "home", label: "Home", note: "The sections lower down on Home come from the other pages, so edit them there.", groups: [
    { title: "Top of the page", fields: [text("home.badge", "Small line"), area("home.heading", "Headline"), area("home.intro", "Intro"), text("home.button", "Button")] },
    { title: "What the cat says", fields: [{ type: "list", path: "home.bubbles", item: area("", "Line"), blank: "", add: "Add a line", min: 1 }] },
    TAB("home"),
  ] },
  { id: "about", label: "About", groups: [
    { title: "Top of the page", fields: [text("about.heading", "Headline"), area("about.intro", "Intro")] },
    { title: "Photo", fields: [{ type: "photo", path: "about.photo", label: "Photo" }, text("about.photoAlt", "Description", "Read aloud to people who can't see the photo.")] },
    { title: "About you", fields: [rich("about.lead", "First paragraph"), { type: "list", path: "about.facts", item: rich("", "Fact"), blank: "", add: "Add a fact", min: 1 }] },
    { title: "Numbers that update themselves", fields: [
      { type: "cards", path: "numbers.people", name: (p) => p.name || "New person", fields: [{ type: "person", path: "name", label: "Name" }], blank: { name: "" }, add: "Add a person" },
      { type: "since", path: "numbers.since", label: "Started cat sitting in" },
    ] },
    TAB("about"),
  ] },
  { id: "services", label: "Services", groups: [
    { title: "Top of the page", fields: [text("services.heading", "Headline"), area("services.intro", "Intro")] },
    { title: "Services", fields: [{ type: "cards", path: "services.groups", min: 1, name: (g) => g.title || "New group", add: "Add a group", blank: { icon: "cat", title: "", note: "", items: [""] }, fields: [
      text("title", "Title"), text("note", "Small note"),
      { type: "select", path: "icon", label: "Picture", options: [["pin", "Map pin"], ["cat", "Cat"], ["house", "House"]] },
      { type: "list", path: "items", label: "List", item: area("", "Line"), blank: "", add: "Add a line", min: 1 },
    ] }] },
    TAB("services"),
  ] },
  { id: "pricing", label: "Pricing", groups: [
    { title: "Top of the page", fields: [text("pricing.heading", "Headline"), area("pricing.intro", "Intro")] },
    { title: "Prices", fields: [{ type: "cards", path: "pricing.plans", min: 1, name: (p) => p.title || "New price", add: "Add a price", blank: { price: "", title: "", text: "" }, fields: [text("price", "Price", "What comes after “Free”, or from “per” on, goes on a small line below, like $15 per visit. A * points to the note below."), text("title", "Title"), rich("text", "Details")] }] },
    { title: "The * note", fields: [text("pricing.note.title", "Title"), rich("pricing.note.text", "Details"), rich("pricing.note.home", "Line under the prices on Home")] },
    TAB("pricing"),
  ] },
  { id: "reviews", label: "Reviews", groups: [
    { title: "Top of the page", fields: [text("reviews.heading", "Headline"), area("reviews.intro", "Intro")] },
    { title: "Reviews", fields: [{ type: "reviews" }] },
    { title: "Google reviews", fields: [{ type: "google", path: "reviews.google", label: "Link to review you on Google" }] },
    TAB("reviews"),
  ] },
  { id: "contact", label: "Contact", groups: [
    { title: "Top of the page", fields: [text("contact.heading", "Headline"), area("contact.intro", "Intro", "Also shown at the bottom of every other page.")] },
    { title: "Form", fields: [text("contact.button", "Button"), text("site.formEndpoint", "Formspree address", "Where messages are sent. Leave it alone unless you make a new Formspree form.")] },
    TAB("contact"),
  ] },
  { id: "pay", label: "Pay", note: "This page isn't in the menu. Once you've agreed on dates, make someone a link in Admin, under Payment link.", groups: [
    { title: "Venmo", fields: [{ type: "venmo", path: "pay.venmo", label: "Venmo business name" }] },
    { title: "Cards, Apple Pay and Google Pay", fields: [{ type: "select", path: "pay.cards", label: "Card button (Stripe)", options: [["", "Off"], ["test", "Test (pretend checkout)"], ["on", "On"]] }] },
    { title: "Tips", fields: [text("pay.tips", "Tip choices", "Whole dollars for 1 visit, up to 4 amounts, with commas between them. They go up with each visit, so $2 becomes $6 for 3 visits. Leave it empty for no tips. Keep Tipping off in Venmo's own settings, or people get asked twice.")] },
    { title: "Top of the page", fields: [text("pay.heading", "Headline"), area("pay.intro", "Intro")] },
    { title: "Note at the bottom", fields: [text("pay.note.title", "Title"), rich("pay.note.text", "Details")] },
    { title: "Browser tab", fields: [text("pay.tab", "Tab title")] },
  ] },
  { id: "every", label: "Every page", groups: [
    { title: "Every page", fields: [text("site.name", "Name at the top"), text("site.bookLabel", "Button at the top"), text("site.footer", "Line at the bottom", "The © and the year are added for you.")] },
  ] },
];
const prefixes = { every: ["site"], about: ["about", "numbers"] };
const panelOf = (path) => {
  if (path === "site.formEndpoint") return "contact";
  const top = path.split(".")[0];
  return PANELS.find((p) => (prefixes[p.id] || [p.id]).includes(top))?.id;
};
const panelDirty = (p) => (prefixes[p.id] || [p.id]).some((k) => {
  const [a, b] = [content, base].map((c) => { const x = clone(c[k]); if (k === "site") delete x.formEndpoint; return x; });
  return !same(a, b);
}) || (p.id === "contact" && content.site.formEndpoint !== base.site.formEndpoint);

/* Plain list of what changed, for the publish box and the commit message. */
const changes = () => {
  return PANELS.filter(panelDirty).map((p) => p.label);
};
/* Asks the site whether the private STRIPE_KEY setting is there. Only a yes or no comes back, never the key. */
let stripe = null;
const checkStripe = async () => {
  try {
    const res = await fetch("/api/checkout", { cache: "no-store" });
    stripe = res.ok ? await res.json() : { unknown: true };
  } catch { stripe = { unknown: true }; }
  if (view === "edit" && panel === "pay") ui.form.querySelector('[data-path="pay.cards"]')?.refreshHint?.();
};
const NO_PRICE = "The Pay page gets its price from Pricing, so one of your prices has to say something like $15 per visit.";
const problems = () => {
  const out = [];
  const names = new Set(content.numbers.people.map((p) => p.name.trim().toLowerCase()));
  for (const p of content.numbers.people) {
    if (!p.name.trim()) out.push("About: every person needs a name.");
    else if (p.age == null) out.push(`About: ${p.name.trim()} has no birthday in Netlify yet, so there's no age to show.`);
  }
  if (!/^\d{4}$/.test(String(content.numbers.since)) || N.years(content.numbers.since) < 0) out.push("About: check the year you started cat sitting.");
  for (const [, name] of JSON.stringify(content).matchAll(/\{age:([^}"]*)\}/g)) if (!names.has(name.trim().toLowerCase())) out.push(`About: {age:${name}} doesn't match anyone's name.`);
  if (!/^https:\/\//.test(content.site.formEndpoint)) out.push("Contact: the Formspree address has to start with https://");
  if (content.reviews.google.trim() && !R.googleLink(content.reviews.google)) out.push("Reviews: that doesn't look like a Google link.");
  if (content.pay.venmo.trim() && !R.venmoName(content.pay.venmo)) out.push("Pay: that doesn't look like a Venmo name.");
  else if (content.pay.venmo.trim() && !R.visitPrice(content)) out.push(`Pay: ${NO_PRICE}`);
  if (content.pay.cards === "on" && stripe && !stripe.unknown && !stripe.ready) out.push("Pay: the card button needs your Stripe key in Netlify first. Turn it off, or add the key.");
  if (content.pay.cards === "on" && !content.pay.venmo.trim() && !R.visitPrice(content)) out.push(`Pay: ${NO_PRICE}`);
  if (!R.tipChoices(content.pay.tips).ok) out.push("Pay: tip choices should be up to 4 whole dollar amounts with commas, like 2, 5, 10.");
  for (const p of PANELS) if (content[p.id] && (!content[p.id].heading?.trim() || !content[p.id].tab?.trim())) out.push(`${p.label}: the headline and title can't be empty.`);
  return [...new Set(out)];
};

/* ==================== Frame ==================== */
let view = "edit", panel = "home", page = "home", device = "desktop", section = "bookings", peeking = false;
let ui = {};

const watched = new ResizeObserver((all) => all.forEach((e) => slide(e.target)));
const slide = (box) => {
  watched.observe(box);
  const on = box.querySelector('[aria-selected="true"]');
  if (on) { box.style.setProperty("--tx", `${on.offsetLeft}px`); box.style.setProperty("--tw", `${on.offsetWidth}px`); }
};
const buildApp = () => {
  document.title = "Site editor: The Cat's Meow";
  trip = { name: "", from: "", to: "", every: 1, each: 1, rate: 0, plan: {}, visits: 0 };
  bookings = form = null;
  openBooking = "";
  incident = null;
  ui = {};
  ui.tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Editor sections" }, h("i"),
    ...[["edit", "Site editor"], ["admin", "Admin"]].map(([id, label]) => h("button", { type: "button", role: "tab", "data-view": id, onclick: () => { view = id; drawView(); } }, label)));
  ui.state = h("span", { class: "state", role: "status" });
  ui.undo = iconBtn("undo", "Undo", () => step(undo, redo));
  ui.redo = iconBtn("redo", "Redo", () => step(redo, undo));
  ui.publish = h("button", { type: "button", class: "btn btn-main", onclick: askPublish }, "Publish");
  ui.body = h("div", { class: "view" });
  $("app").replaceChildren(
    h("header", { class: "bar" },
      h("a", { class: "bar-brand", href: "/", target: "_blank", title: "Open the live site" }, h("img", { src: "/assets/logo.png", alt: "" }), h("span", {}, "The Cat's Meow")),
      ui.tabs, h("span", { class: "bar-space" }), ui.state, ui.undo, ui.redo, ui.publish,
      iconBtn("lock", "Lock the editor", () => lock())),
    ui.body);
  drawView();
};
const drawView = () => {
  ui.tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === view)));
  slide(ui.tabs);
  ui.body.className = `view ${view}`;
  if (view === "edit") buildEdit(); else buildAdmin();
  refreshBar();
};
const refreshBar = () => {
  if (!ui.state) return;
  const d = dirty();
  ui.state.className = `state${d ? " is-dirty" : ui.live ? " is-live" : ""}`;
  ui.state.textContent = d ? "Unpublished changes" : ui.live || "Everything is published";
  if (d) ui.live = "";
  ui.publish.disabled = !d;
  ui.undo.disabled = !undo.length;
  ui.redo.disabled = !redo.length;
  ui.nav?.querySelectorAll("[data-panel]").forEach((b) => {
    b.setAttribute("aria-current", String(b.dataset.panel === panel));
    const dot = b.querySelector(".dot"), on = panelDirty(PANELS.find((p) => p.id === b.dataset.panel));
    if (on && !dot) b.append(h("span", { class: "dot", title: "Unpublished changes" })); else if (!on) dot?.remove();
  });
};

/* ==================== Site editor ==================== */
const buildEdit = () => {
  ui.nav = h("nav", { class: "side", "aria-label": "Pages" }, PANELS.map((p) => h("button", { type: "button", "data-panel": p.id, onclick: () => openPanel(p.id) }, p.label)));
  ui.form = h("div", { class: "form" });
  ui.frame = h("iframe", { title: "Preview of the site" });
  ui.screen = h("div", { class: "screen" }, ui.frame);
  const deviceBtn = (id, label) => iconBtn(id, label, () => { device = id; deviceButtons(); fitPreview(); });
  ui.devices = { desktop: deviceBtn("desktop", "Computer size"), phone: deviceBtn("phone", "Phone size") };
  const deviceButtons = () => Object.entries(ui.devices).forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === device)));
  deviceButtons();
  const stage = h("div", { class: "stage" }, h("div", { class: "stage-bar" }, h("p", {}, "Click any words in the preview to edit them."), ui.devices.desktop, ui.devices.phone), ui.screen);
  ui.peek = h("button", { type: "button", class: "btn btn-dark peek", onclick: () => setPeek(!peeking) }, "Preview");
  ui.body.replaceChildren(ui.nav, ui.form, stage, ui.peek);
  setPeek(false);
  new ResizeObserver(fitPreview).observe(ui.screen);
  drawForm();
  loadPreview();
};
const setPeek = (on) => { peeking = on; ui.body.classList.toggle("is-peeking", on); ui.peek.textContent = on ? "Back to editing" : "Preview"; fitPreview(); };

const openPanel = (id) => {
  panel = id;
  drawForm();
  refreshBar();
  if (content[id]?.tab && page !== id) { page = id; loadPreview(); }
};

const drawForm = (keepScroll) => {
  if (view !== "edit") return;
  const p = PANELS.find((x) => x.id === panel), top = ui.form.scrollTop;
  ui.form.replaceChildren(h("h1", {}, p.label), ...(p.note ? [h("p", { class: "form-note" }, p.note)] : []),
    ...p.groups.map((g) => h("section", { class: "group" }, h("h2", {}, g.title), g.fields.map((f) => field(f, f.path)))));
  ui.form.querySelectorAll("textarea").forEach(grow);
  ui.form.style.scrollBehavior = "auto";
  ui.form.scrollTop = keepScroll ? top : 0;
  ui.form.style.scrollBehavior = "";
};
const grow = (t) => { t.style.height = "auto"; t.style.height = `${t.scrollHeight + 4}px`; };

let ids = 0;

function field(f, path) {
  if (f.type === "list") return listField(f, path);
  if (f.type === "cards") return cardsField(f, path);
  if (f.type === "photo") return photoField(f, path);
  if (f.type === "reviews") return reviewsField();
  const id = `f${++ids}`;
  const hint = h("p", { class: "hint" });
  const refreshHint = () => {
    const v = at(path);
    hint.replaceChildren();
    if (f.type === "person") {
      const { age } = at(path.replace(/\.name$/, ""));
      if (liveAge(v) != null) hint.append(h("b", {}, `${age} now`), ". Goes up by itself. The birthday is kept private in Netlify.");
      else if (v.trim()) hint.append(`Netlify's BIRTHDAYS setting has no birthday for ${v.trim()}, so ${age == null ? "there's no age to show yet" : `the age stays at ${age}`}.`);
    } else if (f.type === "since") {
      if (/^\d{4}$/.test(String(v))) hint.append(h("b", {}, `${N.years(v)} years now`), `, ${N.years(v) + 1} on January 1, ${N.year() + 1}.`);
    } else if (f.type === "rich" && /\{(age:|years|year)/.test(v)) {
      const shown = new DOMParser().parseFromString(R.create(content).text(path), "text/html").body.textContent;
      hint.append("The parts in { } fill themselves in. Shows as: ", h("b", {}, shown));
    } else if (f.type === "venmo") {
      const name = R.venmoName(v), price = R.visitPrice(content);
      if (!v.trim()) hint.append("Leave this empty for no Venmo button. Use the name on your parent's Venmo business profile, like @The-Cats-Meow. Venmo doesn't let teen accounts get paid for services.");
      else if (!name) hint.append("That doesn't look like a Venmo name. It starts with an @ on the business profile.");
      else if (!price) hint.append(NO_PRICE);
      else hint.append("Payments go to ", h("a", { href: `https://account.venmo.com/u/${name}`, target: "_blank", rel: "noopener" }, `@${name}`), `, $${price} a visit. Open it and check that it's the right one. Your page is `, h("b", {}, "catsmeowhighlands.com/pay"), ", or add #3 to the end to start at 3 visits.");
    } else if (f.type === "google") {
      const link = R.googleLink(v);
      if (!v.trim()) hint.append("Leave this empty for no Google button. To get the link, open your Google Business Profile and press Ask for reviews.");
      else if (!link) hint.append("That isn't a Google link. In your Google Business Profile, press Ask for reviews and copy the link.");
      else hint.append("The “Review Us on Google” button ", h("a", { href: link, target: "_blank", rel: "noopener" }, "opens this link"), ". People need a Google account to leave a review.");
    } else if (path === "pay.cards" && v === "test") {
      hint.append("The button opens a ", h("a", { href: "/pay", target: "_blank", rel: "noopener" }, "pretend checkout"), " where only made-up cards work and no money moves. Everyone who opens your Pay page sees it, marked as a test. Turn it off before you send anyone a payment link.");
    } else if (path === "pay.cards") {
      if (!stripe) hint.append("Checking Stripe");
      else if (stripe.unknown) hint.append("Couldn't check whether Stripe is connected. Reload the editor to try again.");
      else if (!stripe.ready) hint.append("Stripe isn't connected yet. In Netlify, add your Stripe key as ", h("b", {}, "STRIPE_KEY"), ", then deploy the site again and reload this page. Never paste the key here.");
      else if (stripe.test) hint.append(h("b", {}, "Stripe is connected with a test key."), " Nobody can really pay by card until you swap it for the live one.");
      else hint.append(h("b", {}, "Stripe is connected."), " It keeps 2.9% + 30¢ of each card payment.");
    } else if (f.hint) hint.append(f.hint);
    hint.hidden = !hint.childNodes.length;
  };
  const oninput = (e) => {
    remember(true);
    let v = e.target.value;
    if (f.type === "since") v = Number(v) || v;
    if (f.type === "person") { renamePerson(path, v); withAges(content); } else put(path, v);
    if (e.target.tagName === "TEXTAREA") grow(e.target);
    if (/^numbers\./.test(path)) { const t = e.target.closest(".card")?.querySelector(".card-head b"); if (t) t.textContent = v || "New person"; syncText(e.target); }
    refreshHint();
    changed();
  };
  const common = { id, "data-path": path, oninput, onfocus: () => showInPreview(path) };
  let input;
  if (f.type === "select") input = h("select", common, f.options.map(([v, l]) => h("option", { value: v, selected: at(path) === v }, l)));
  else if (f.type === "area" || f.type === "rich") { input = h("textarea", { ...common, rows: "1" }); input.value = at(path) ?? ""; }
  else { input = h("input", { ...common, type: "text", inputmode: f.type === "since" ? "numeric" : null }); input.value = at(path) ?? ""; }
  refreshHint();
  input.refreshHint = refreshHint;
  return h("div", { class: "f" }, h("label", { for: id }, f.label), input, f.type === "rich" && richTools(input), hint);
}

/* A new name or start year changes sentences elsewhere on the form, so bring those boxes up to date. */
const syncText = (except) => ui.form.querySelectorAll("textarea[data-path]").forEach((t) => {
  if (t === except) return;
  t.value = at(t.dataset.path) ?? "";
  grow(t);
  t.refreshHint?.();
});

/* If someone's name changes, sentences that use their age follow along. */
const renamePerson = (path, name) => {
  const old = at(path);
  put(path, name);
  if (!name.trim()) return renames.set(path, renames.get(path) || old);
  const from = (renames.get(path) || old).trim();
  renames.delete(path);
  if (!from || from === name.trim()) return;
  const swap = (o) => { for (const k in o) if (typeof o[k] === "string") o[k] = o[k].split(`{age:${from}}`).join(`{age:${name.trim()}}`); else if (o[k] && typeof o[k] === "object") swap(o[k]); };
  swap(content);
};
const renames = new Map();

const richTools = (input) => {
  const insert = (before, after = "", fallback = "") => {
    const { selectionStart: a, selectionEnd: b, value } = input, mid = value.slice(a, b) || fallback;
    input.value = value.slice(0, a) + before + mid + after + value.slice(b);
    input.focus();
    input.setSelectionRange(a + before.length, a + before.length + mid.length);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  return h("div", { class: "tools", onmousedown: (e) => e.preventDefault() }, // keeps the cursor in the box
    h("button", { type: "button", onclick: () => insert("**", "**", "bold words") }, "Bold"),
    h("button", { type: "button", onclick: () => insert("[", "](/services)", "link words") }, "Link"),
    content.numbers.people.filter((p) => p.name).map((p) => h("button", { type: "button", onclick: () => insert(`{age:${p.name}}`) }, `${p.name}'s age`)),
    h("button", { type: "button", onclick: () => insert("{years}") }, "Years cat sitting"));
};

const itemTools = (path, i, f) => {
  const list = at(path);
  const act = (fn) => () => { remember(); fn(); changed(true); };
  return h("div", { class: "item-tools" },
    iconBtn("up", "Move up", act(() => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; }), { disabled: i === 0 }),
    iconBtn("down", "Move down", act(() => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; }), { disabled: i === list.length - 1 }),
    iconBtn("trash", "Delete", act(() => list.splice(i, 1)), { disabled: list.length <= (f.min || 0) }));
};
const addBtn = (f, path) => h("button", { type: "button", class: "btn btn-line add", onclick: () => {
  remember();
  at(path).push(clone(f.blank));
  changed(true);
  ui.form.querySelector(`[data-path^="${path}.${at(path).length - 1}"]`)?.focus();
} }, f.add);

function listField(f, path) {
  return h("div", { class: "f" }, f.label && h("p", { class: "f-label" }, f.label),
    h("div", { class: "items" }, at(path).map((_, i) => {
      const inner = field({ ...f.item, label: "" }, `${path}.${i}`), label = inner.querySelector("label");
      inner.querySelector("input, textarea").setAttribute("aria-label", `${f.item.label} ${i + 1}`);
      label.remove();
      return h("div", { class: "item" }, inner, itemTools(path, i, f));
    })), addBtn(f, path));
}
function cardsField(f, path) {
  return h("div", { class: "f" }, h("div", { class: "items" }, at(path).map((item, i) => h("div", { class: "card" },
    h("div", { class: "card-head" }, h("b", {}, f.name(item)), itemTools(path, i, f)),
    f.fields.map((x) => field(x, `${path}.${i}.${x.path}`))))), addBtn(f, path));
}

/* Reviews themselves live in Firebase. Their dates, and which ones are off the site, are kept with the rest of the wording. */
let reviewList = null; // kept, so the form can redraw without jumping
const setReviewDate = (r, day) => {
  const dates = { ...content.reviews.dates };
  if (day === Reviews.sentOn(r)) delete dates[r.id]; else dates[r.id] = day;
  content.reviews.dates = Object.fromEntries(Object.entries(dates).sort(([a], [b]) => (a < b ? -1 : 1)));
};
function reviewCard(r) {
  const path = `reviews.dates.${r.id}`, id = `f${++ids}`, sent = Reviews.sentOn(r);
  const act = (fn, msg) => () => { remember(); fn(); changed(true); if (msg) toast(msg); else ui.form.querySelector(`[data-path="${path}"]`)?.focus(); };
  const hint = h("p", { class: "hint" }), drop = h("button", { type: "button", class: "btn btn-line", onclick: act(() => setReviewDate(r, "")) }, "Delete date");
  const refresh = () => {
    const now = Reviews.day(r, content.reviews.dates);
    drop.hidden = !now;
    hint.replaceChildren(...(now === sent ? [sent ? "The day it was sent." : "No date shows on this review. Pick a day to add one."]
      : [now ? "" : "No date shows on this review. ", sent && h("button", { type: "button", class: "as-link", onclick: act(() => setReviewDate(r, sent)) }, `Use the day it was sent, ${Reviews.nice(sent)}`)].filter(Boolean)));
    hint.hidden = !hint.childNodes.length;
  };
  const input = h("input", {
    type: "date", id, "data-path": path, value: Reviews.day(r, content.reviews.dates), min: "2000-01-01", max: new Date().toLocaleDateString("sv-SE"),
    onfocus: () => showInPreview(path),
    oninput: (e) => { // a half-typed or impossible day doesn't count
      if (!e.target.validity.valid || e.target.value === Reviews.day(r, content.reviews.dates)) return;
      remember(true);
      setReviewDate(r, e.target.value);
      refresh();
      changed();
    },
    onblur: (e) => { if (!e.target.validity.valid) { e.target.value = ""; e.target.value = Reviews.day(r, content.reviews.dates); } },
  });
  refresh();
  return h("article", { class: "card" }, h("div", { class: "card-head" }, h("b", {}, r.author || "No name"),
    h("button", { type: "button", class: "btn btn-line", onclick: act(() => { content.reviews.hidden = [...content.reviews.hidden, r.id]; }, "Removed. It leaves the site when you publish.") }, "Remove")),
    h("div", { class: "stars", role: "img", "aria-label": `${r.rating} out of 5 stars` }, "★".repeat(r.rating) + "☆".repeat(5 - r.rating)), h("p", { class: "quote" }, r.text),
    h("div", { class: "f" }, h("label", { for: id }, "Date"), h("div", { class: "date" }, input, drop), hint));
}
function reviewsField() {
  const box = h("div", { class: "f" });
  const fill = () => {
    const all = [...reviewList].sort((a, b) => Reviews.when(b, content.reviews.dates) - Reviews.when(a, content.reviews.dates));
    const off = all.filter((r) => content.reviews.hidden.includes(r.id)), on = all.filter((r) => !off.includes(r));
    box.replaceChildren(h("div", { class: "items" }, on.length ? on.map(reviewCard) : h("p", { class: "hint" }, "No reviews on the site right now.")),
      ...(off.length ? [h("p", { class: "f-label removed" }, "Removed"), h("p", { class: "hint" }, "These aren't on the site."), h("div", { class: "items" }, off.map((r) => h("article", { class: "card is-off" },
        h("div", { class: "card-head" }, h("b", {}, r.author || "No name"), h("button", { type: "button", class: "btn btn-line", onclick: () => {
          remember();
          content.reviews.hidden = content.reviews.hidden.filter((x) => x !== r.id);
          changed(true);
        } }, "Put back")), h("p", { class: "quote" }, r.text))))] : []));
  };
  const load = () => {
    box.replaceChildren(h("p", { class: "hint" }, "Loading reviews"));
    Reviews.load().then((all) => { reviewList = all; fill(); }, () => box.replaceChildren(h("p", { class: "hint" }, "The reviews couldn't load."), h("button", { type: "button", class: "btn btn-line add", onclick: load }, "Try again")));
  };
  if (reviewList) fill(); else load();
  return box;
}
function photoField(f, path) {
  const pick = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const img = await createImageBitmap(file, { imageOrientation: "from-image" });
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = h("canvas", { width: Math.round(img.width * s), height: Math.round(img.height * s) });
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); // redrawing also drops the photo's hidden location data
      const data = c.toDataURL("image/jpeg", 0.86);
      const name = `assets/uploads/${file.name.replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "photo"}-${Date.now().toString(36)}.jpg`;
      remember();
      photos[name] = { url: data, data: data.split(",")[1] };
      put(path, name);
      changed(true);
    } catch { toast("That photo couldn't be opened. Try a JPG or PNG."); }
  } });
  return h("div", { class: "f" }, h("p", { class: "f-label" }, f.label), h("div", { class: "photo" },
    h("img", { src: photos[at(path)]?.url || `/${at(path)}`, alt: "" }), h("button", { type: "button", class: "btn btn-line", "data-path": path, onclick: () => pick.click() }, "Choose a new photo"), pick));
}

/* ---------- Preview: the real page, drawn by the same code that publishes it ---------- */
const PREVIEW_CSS = "[data-c]{cursor:pointer}[data-c]:hover{outline:2px dashed #17151a;outline-offset:4px}.tux [data-c]:hover,.site-footer [data-c]:hover{outline-color:#ffc93c}.cm-flash{outline:3px solid #17151a!important;outline-offset:5px}.tux .cm-flash,.site-footer .cm-flash{outline-color:#ffc93c!important}";
const renderPreview = () => R.create(content, { preview: true, assets: Object.fromEntries(Object.entries(photos).map(([k, v]) => [k, v.url])) }).page(page);
let previewTimer;
const queuePreview = () => { clearTimeout(previewTimer); previewTimer = setTimeout(patchPreview, 110); };

const loadPreview = () => {
  if (view !== "edit") return;
  ui.frame.onload = () => {
    const d = ui.frame.contentDocument;
    d.head.append(Object.assign(d.createElement("style"), { textContent: PREVIEW_CSS }));
    d.addEventListener("click", (e) => {
      const words = e.target.closest("[data-c]"), link = e.target.closest("a");
      if (link || e.target.closest("form")) e.preventDefault();
      if (words) return openField(words.dataset.c);
      const target = link && R.PAGES.find((p) => p.href === link.getAttribute("href"));
      if (target) openPanel(target.id);
    }, true);
    d.addEventListener("submit", (e) => e.preventDefault(), true);
  };
  ui.frame.srcdoc = renderPreview();
  fitPreview();
};
const patchPreview = () => {
  const d = ui.frame?.contentDocument;
  if (view !== "edit" || !d?.querySelector("main")) return;
  const next = new DOMParser().parseFromString(renderPreview(), "text/html"), y = d.documentElement.scrollTop;
  for (const sel of ["main", ".site-footer", ".brand span", ".header-cta span"]) {
    const a = d.querySelector(sel), b = next.querySelector(sel);
    if (a && b && a.innerHTML !== b.innerHTML) a.replaceWith(d.importNode(b, true));
  }
  ui.frame.contentWindow.CM?.mount();
  d.documentElement.scrollTop = y;
};
const fitPreview = () => {
  if (!ui.screen?.isConnected) return;
  const W = ui.screen.clientWidth, H = ui.screen.clientHeight, w = device === "phone" ? 390 : 1280;
  const s = Math.min(1, W / w);
  Object.assign(ui.frame.style, { width: `${w}px`, height: `${H / s}px`, transform: `scale(${s}) translateX(-50%)` });
};
const showInPreview = (path) => {
  const d = ui.frame?.contentDocument, el = d?.querySelector(`[data-c="${CSS.escape(path)}"]`);
  if (!el) return;
  d.querySelectorAll(".cm-flash").forEach((x) => x.classList.remove("cm-flash"));
  const r = el.getBoundingClientRect(), H = ui.frame.contentWindow.innerHeight;
  if (r.top < 100 || r.bottom > H - 40) ui.frame.contentWindow.scrollTo({ top: d.documentElement.scrollTop + r.top - H / 3, behavior: "smooth" });
  el.classList.add("cm-flash");
  setTimeout(() => el.classList.remove("cm-flash"), 1200);
};
const openField = (path) => {
  const id = panelOf(path);
  if (!id) return;
  if (id !== panel) { panel = id; drawForm(); refreshBar(); } // the preview stays where it is
  if (peeking) setPeek(false);
  const input = ui.form.querySelector(`[data-path="${CSS.escape(path)}"]`);
  if (!input) return;
  input.scrollIntoView({ block: "center", behavior: "smooth" });
  input.focus({ preventScroll: true });
};

/* ==================== Dialogs and publishing ==================== */
const dialog = (title, body, buttons) => new Promise((resolve) => {
  const d = h("dialog", { class: "dialog", onclose: () => { d.remove(); resolve(d.returnValue); } },
    h("h2", {}, title), ...body, h("div", { class: "dialog-go" }, buttons.map(([value, label, cls]) => h("button", { type: "button", class: `btn ${cls}`, onclick: () => d.close(value) }, label))));
  document.body.append(d);
  d.showModal();
});

const askPublish = async () => {
  const bad = problems();
  if (bad.length) return void dialog("Fix this before publishing", [h("ul", {}, bad.map((b) => h("li", {}, b)))], [["", "OK", "btn-main"]]);
  const go = await dialog("Publish to the live site?", [h("p", {}, "Everyone will see the changes on:"), h("ul", {}, changes().map((c) => h("li", {}, c)))], [["", "Not yet", "btn-line"], ["yes", "Publish", "btn-main"]]);
  if (go === "yes") publish();
};

async function publish() {
  ui.publish.disabled = true;
  ui.publish.textContent = "Publishing";
  try {
    const now = await head();
    if (now !== headSha) {
      const theirs = await contentAt(now);
      if (theirs.updated !== base.updated) {
        const pick = await dialog("The site changed since you opened this", [h("p", {}, "Someone published from another device. You can load their version and lose your changes, or publish yours over it. Their version stays in Admin, under History.")],
          [["", "Cancel", "btn-line"], ["load", "Load theirs", "btn-line"], ["mine", "Publish mine", "btn-main"]]);
        if (pick === "load") { localStorage.removeItem(DRAFT); await loadSite(); drawView(); toast("Loaded the newest version"); }
        if (pick !== "mine") return;
      }
    }
    const next = { ...clone(content), updated: new Date().toISOString() };
    const files = { "content.json": `${JSON.stringify(next, null, 2)}\n` };
    for (const [file, html] of Object.entries(R.create(next).all())) files[`public/${file}`] = html;
    const tree = Object.entries(files).map(([path, text]) => ({ path, mode: "100644", type: "blob", content: text }));
    if (photos[next.about.photo]) {
      const blob = await gh(`${REPO}/git/blobs`, { method: "POST", body: { content: photos[next.about.photo].data, encoding: "base64" } });
      tree.push({ path: `public/${next.about.photo}`, mode: "100644", type: "blob", sha: blob.sha });
    }
    const parent = await gh(`${REPO}/git/commits/${now}`);
    const newTree = await gh(`${REPO}/git/trees`, { method: "POST", body: { base_tree: parent.tree.sha, tree } });
    const commit = await gh(`${REPO}/git/commits`, { method: "POST", body: { message: `Edit site: ${changes().join(", ")}`, tree: newTree.sha, parents: [now] } });
    await gh(`${REPO}/git/refs/heads/${repo.branch}`, { method: "PATCH", body: { sha: commit.sha } });
    headSha = commit.sha;
    base = next;
    content = clone(next);
    undo = []; redo = [];
    saveDraft();
    ui.live = "Published, updating the site";
    waitForLive(next.updated);
    drawView();
  } catch (e) {
    if (e.status === 401) return lock("That key stopped working. Paste a new one. Your changes are saved on this device.");
    const why = e.status === 0 ? e.message
      : e.status === 403 || e.status === 404 ? "This key isn't allowed to change the repo. Give it Contents: Read and write."
      : e.status === 422 || e.status === 409 ? "The site changed while you were publishing. Press Publish again."
      : `GitHub answered with an error (${e.status || e.message}).`;
    dialog("That didn't publish", [h("p", {}, why), h("p", {}, "Nothing on the site changed, and your edits are still here.")], [["", "OK", "btn-main"]]);
  } finally {
    if (ui.publish) { ui.publish.textContent = "Publish"; refreshBar(); }
  }
}

/* Watches the real home page until it carries the version that was just published. */
const waitForLive = async (version) => {
  for (let i = 0; i < 40 && base.updated === version; i++) {
    await new Promise((r) => setTimeout(r, i ? 5000 : 1500));
    const html = await fetch(`/?v=${Date.now()}`, { cache: "no-store" }).then((r) => r.text()).catch(() => "");
    if (html.includes(`content="${version}"`)) {
      ui.live = "Live now";
      refreshBar();
      return toast("Your changes are live");
    }
  }
  if (base.updated !== version) return;
  ui.live = "Published to GitHub";
  refreshBar();
  toast("Saved to GitHub, but the site hasn't updated yet. Check Netlify.");
};
addEventListener("beforeunload", (e) => { if (content && Object.keys(photos).includes(content.about.photo) && dirty()) e.preventDefault(); });

/* ==================== Admin ==================== */
const SECTIONS = [["bookings", "Bookings"], ["analytics", "Analytics"], ["paylink", "Payment link"], ["history", "History"], ["key", "Key and setup"]];
const buildAdmin = () => {
  ui.nav = h("nav", { class: "side", "aria-label": "Admin" }, SECTIONS.map(([id, label]) => h("button", { type: "button", "data-section": id, onclick: () => { section = id; drawAdmin(); } }, label)));
  ui.main = h("div", { class: "admin-in" });
  ui.body.replaceChildren(ui.nav, h("div", { class: "admin-main" }, ui.main));
  drawAdmin();
};
const drawAdmin = () => {
  ui.nav.querySelectorAll("button").forEach((b) => b.setAttribute("aria-current", String(b.dataset.section === section)));
  ({ bookings: drawBookings, analytics: drawAnalytics, paylink: drawPayLink, history: drawHistory, key: drawKey })[section]();
};
const adminHead = (title, ...right) => h("div", { class: "admin-head" }, h("h1", {}, title), ...right);
const empty = (title, body, ...more) => h("div", { class: "empty" }, h("h2", {}, title), h("p", {}, body), ...more);

/* ---------- Analytics ---------- */
let days = 30, metric = "visitors", stats = null;
const METRICS = { visitors: "Visitors", views: "Page views", messages: "Messages sent", reviews: "New reviews" };
const num = (n) => n.toLocaleString("en-US");
const drawAnalytics = async () => {
  const range = h("div", { class: "tabs", role: "tablist", "aria-label": "Dates" }, h("i"), [7, 30, 90].map((d) => h("button", { type: "button", role: "tab", "aria-selected": String(d === days), onclick: () => { days = d; drawAnalytics(); } }, `${d} days`)));
  const body = h("div", {});
  if (stats) { body.append(...analytics(stats)); body.classList.add("is-loading"); } else body.append(h("p", { class: "lead", style: "margin:0" }, "Loading visits"));
  ui.main.replaceChildren(adminHead("Analytics", range), body);
  slide(range);
  const asked = days;
  try {
    const res = await fetch(`/api/stats?days=${asked}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    if (!res.ok || !/json/.test(res.headers.get("content-type"))) throw new Error(String(res.status));
    const data = await res.json();
    if (asked !== days || section !== "analytics" || view !== "admin") return;
    stats = data;
    body.classList.remove("is-loading");
    body.replaceChildren(...analytics(stats));
  } catch (e) {
    if (section !== "analytics" || view !== "admin" || asked !== days) return;
    stats = null;
    body.classList.remove("is-loading");
    body.replaceChildren(e.message === "404"
      ? empty("Visit counting isn't running yet", "It starts by itself the first time the new site is deployed on Netlify.")
      : empty("The visits couldn't load", "The site didn't answer. Your visits are still being counted.", h("button", { type: "button", class: "btn btn-line", onclick: drawAnalytics }, "Try again")));
  }
};
const analytics = (s) => {
  if (!s.now.views && !s.before.views && !s.now.messages && !s.now.reviews) return [empty("No visits yet", "Visits show up here a few seconds after someone opens the site. Visits from this browser aren't counted.")];
  const tiles = h("div", { class: "tiles" }, Object.entries(METRICS).map(([id, label]) => {
    const diff = s.now[id] - s.before[id];
    return h("button", { type: "button", class: "tile", "aria-pressed": String(metric === id), onclick: () => { metric = id; drawAnalyticsAgain(); } },
      h("span", {}, label), h("b", {}, num(s.now[id])), h("small", {}, diff ? `${num(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"} than the ${s.span} days before` : `Same as the ${s.span} days before`));
  }));
  const pageName = (id) => ((p) => p?.nav || p?.name || id)(R.PAGES.find((p) => p.id === id));
  const region = new Intl.DisplayNames(["en"], { type: "region" });
  const country = (c) => { try { return region.of(c); } catch { return c; } };
  return [tiles,
    h("section", { class: "panel" }, h("h2", {}, `${METRICS[metric]} per day`), lineChart(s.days, metric), dayTable(s.days)),
    h("div", { class: "trio" },
      barList("Pages", s.pages, pageName), barList("Came from", s.sources, (k) => (k === "direct" ? "Typed in or unknown" : k)),
      barList("Devices", s.devices, (k) => (k === "phone" ? "Phone" : "Computer or tablet")), barList("Countries", s.countries, country))];
};
const drawAnalyticsAgain = () => { const b = ui.main.lastElementChild; b.replaceChildren(...analytics(stats)); };
const barList = (title, data, name) => {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, 8), max = rows[0]?.[1] || 1;
  return h("section", { class: "panel" }, h("h2", {}, title), rows.length
    ? h("ul", { class: "bars" }, rows.map(([k, v]) => h("li", {}, h("span", {}, name(k)), h("b", {}, num(v)), h("i", { style: `--v:${(v / max) * 100}%` }))))
    : h("p", { class: "hint", style: "margin-top:12px" }, "Nothing yet"));
};
const dayLabel = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const dayTable = (list) => h("details", { class: "table" }, h("summary", {}, "Show as a table"), h("div", {}, h("table", {},
  h("thead", {}, h("tr", {}, h("th", {}, "Day"), Object.values(METRICS).map((m) => h("th", {}, m)))),
  h("tbody", {}, [...list].reverse().map((d) => h("tr", {}, h("td", {}, dayLabel(d.date)), Object.keys(METRICS).map((m) => h("td", {}, num(d[m])))))))));

const lineChart = (list, id) => {
  const box = h("div", { class: "chart", tabindex: "0", role: "img", "aria-label": `${METRICS[id]} per day. The same numbers are in the table below.` });
  const NS = "http://www.w3.org/2000/svg", H = 250, pad = { l: 34, r: 14, t: 14, b: 26 };
  const el = (tag, attrs, txt) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (txt != null) n.textContent = txt; return n; };
  const tip = h("div", { class: "tip" });
  let drawn = 0, cur = -1;
  const draw = () => {
    const W = box.clientWidth;
    if (!W || W === drawn) return;
    drawn = W;
    const top = Math.max(...list.map((d) => d[id]), 1);
    const unit = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 50000].find((u) => top / u <= 4) || top / 4;
    const max = Math.ceil(top / unit) * unit;
    const x = (i) => pad.l + (i / Math.max(1, list.length - 1)) * (W - pad.l - pad.r), y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` });
    for (let v = 0; v <= max; v += unit) svg.append(el("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), stroke: "#e5e3ea" }), el("text", { x: pad.l - 10, y: y(v) + 4, "text-anchor": "end" }, num(v)));
    const every = Math.ceil(list.length / Math.max(2, Math.floor(W / 110)));
    list.forEach((d, i) => { if ((list.length - 1 - i) % every === 0) svg.append(el("text", { x: x(i), y: H - 4, "text-anchor": i === list.length - 1 ? "end" : i ? "middle" : "start" }, dayLabel(d.date))); });
    const pts = list.map((d, i) => `${x(i).toFixed(1)},${y(d[id]).toFixed(1)}`).join("L");
    svg.append(el("path", { d: `M${pts}L${x(list.length - 1)},${y(0)}L${x(0)},${y(0)}Z`, fill: "#ffc93c", "fill-opacity": ".22" }), el("path", { d: `M${pts}`, fill: "none", stroke: "#17151a", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    const rule = el("line", { y1: pad.t, y2: y(0), stroke: "#17151a", "stroke-opacity": ".3", visibility: "hidden" }), dot = el("circle", { r: 5, fill: "#17151a", stroke: "#fff", "stroke-width": 2, cx: x(list.length - 1), cy: y(list.at(-1)[id]) });
    svg.append(rule, dot);
    box.replaceChildren(svg, tip);
    const show = (i) => {
      cur = Math.max(0, Math.min(list.length - 1, i));
      const px = x(cur);
      rule.setAttribute("x1", px); rule.setAttribute("x2", px); rule.setAttribute("visibility", "visible");
      dot.setAttribute("cx", px); dot.setAttribute("cy", y(list[cur][id]));
      tip.replaceChildren(h("b", {}, num(list[cur][id])), dayLabel(list[cur].date));
      tip.style.opacity = 1;
      tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, px - tip.offsetWidth / 2))}px`;
    };
    const hide = () => { cur = -1; tip.style.opacity = 0; rule.setAttribute("visibility", "hidden"); dot.setAttribute("cx", x(list.length - 1)); dot.setAttribute("cy", y(list.at(-1)[id])); };
    box.onpointermove = (e) => show(Math.round(((e.clientX - box.getBoundingClientRect().left - pad.l) / (W - pad.l - pad.r)) * (list.length - 1)));
    box.onpointerleave = box.onblur = hide;
    box.onfocus = () => { if (box.matches(":focus-visible")) show(list.length - 1); };
    box.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show((cur < 0 ? list.length - 1 : cur) + d); } };
  };
  new ResizeObserver(draw).observe(box);
  return box;
};

/* First day, last day, how often and how many a day. They write straight into "to" and then call "after". */
// What they pay for a visit: the price on the Pricing page, or one of the rates some clients have.
const priceOf = (b) => N.rates.price(b.rate, R.visitPrice(base));
const rateWords = (n) => { const price = priceOf({ rate: n }); return `${N.rates.names[n]}${price ? `, ${money(price)} a visit` : ""}`; };
const rateField = (to, id, after) => h("div", { class: "f" }, h("label", { for: `${id}-rate` }, "Rate"),
  h("select", { id: `${id}-rate`, onchange: (e) => { to.rate = Number(e.target.value); after(); } }, N.rates.names.map((_, n) => h("option", { value: String(n), selected: n === to.rate }, rateWords(n)))));
const dateFields = (to, id, after) => {
  const day = (k, label) => h("div", { class: "f" }, h("label", { for: `${id}-${k}` }, label), h("input", { type: "date", id: `${id}-${k}`, value: to[k], onchange: (e) => {
    to[k] = e.target.value;
    if (k === "from" && to.from && (!to.to || to.to < to.from)) last.querySelector("input").value = to.to = to.from;
    after(k);
  } }));
  const pair = (k, label, words) => {
    const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": label }, h("i"), words.map((text, i) => h("button", { type: "button", role: "tab", "aria-selected": String(to[k] === i + 1), onclick: () => {
      to[k] = i + 1;
      tabs.querySelectorAll("button").forEach((b, n) => b.setAttribute("aria-selected", String(n === i)));
      slide(tabs);
      after(k);
    } }, text)));
    return tabs;
  };
  const first = day("from", "First day"), last = day("to", "Last day");
  return { first, last, every: pair("every", "How often", ["Every day", "Every other day"]), each: pair("each", "Visits each day", ["1 a day", "2 a day"]) };
};
/* Every day with its own choice, for the days that aren't like the rest. Writes into "to.plan" and then calls "after". */
const dayFields = (to, after) => {
  const box = h("div", { class: "day-list" });
  let open = false, ends = null;
  const draw = () => {
    const all = T.days(to), now = [all[0][0], all.at(-1)[0]], only = to.each > 1 ? " only" : "";
    // The day they leave is still the day they leave when its date moves, so its choice goes along.
    if (all.length > 1) {
      if (ends) {
        const moved = ends.map((date, i) => (date !== now[i] ? to.plan[date] : undefined));
        ends.forEach((date, i) => { if (moved[i] !== undefined) delete to.plan[date]; });
        moved.forEach((kind, i) => { if (kind !== undefined) to.plan[now[i]] ??= kind; });
      }
      ends = now;
    }
    const days = T.days(to), some = days.length > 10 && !open ? days.filter(([date]) => now.includes(date) || to.plan[date] !== undefined) : days;
    box.replaceChildren(h("ul", { class: "slots" }, some.map(([date, n, half]) => {
      const which = days.length > 1 && (date === now[0] ? "First day" : date === now[1] ? "Last day" : "");
      const pick = h("select", { "aria-label": `Visits on ${shortDay(date)}`, onchange: () => {
        const kind = T.half[pick.value] ? pick.value : Number(pick.value);
        if (kind === to.each) delete to.plan[date]; else to.plan[date] = kind;
        after();
      } }, [["am", `Morning${only}`], ["pm", `Afternoon${only}`], ...Array.from({ length: T.MOST }, (_, i) => [i + 1, visitsOf(i + 1)]), [0, "No visit"]].map(([value, words]) => h("option", { value: String(value) }, words)));
      pick.value = half || String(n);
      return h("li", {}, h("b", {}, shortDay(date), which && h("span", {}, which)), pick);
    })), ...(some.length < days.length ? [h("button", { type: "button", class: "as-link", onclick: () => { open = true; draw(); } }, `Show all ${days.length} days`)] : []));
  };
  return { box, draw };
};
// "2 a day" or "1 a day" is a fresh start for the days with their own number, but a morning is still a morning.
const keepHalves = (to) => { to.plan = Object.fromEntries(Object.entries(to.plan).filter(([, kind]) => T.half[kind])); };
const DAY_HINT = "If one day is different, change it here. You can pick just the morning or the afternoon.";
const copyBtn = (address) => h("button", { type: "button", class: "btn btn-main", onclick: async () => {
  try { await navigator.clipboard.writeText(address); toast("Link copied"); } catch { toast("Your browser blocked copying. Click the link above and copy it."); }
} }, "Copy link");
const money = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const visitsOf = (n) => `${n} visit${n === 1 ? "" : "s"}`;

/* ---------- Bookings ---------- */
// Kept in Netlify's private storage, not in the repo. See netlify/functions/bookings.mjs.
let bookings = null, openBooking = "", form = null;
const book = async (body) => {
  let res, out;
  try {
    res = await fetch("/api/bookings", { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" }, body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(20000) });
    out = await res.json();
  } catch { throw new Error(res ? "The site didn't answer. Try again in a minute." : "Check your internet and try again."); }
  if (res.ok) return out;
  throw new Error({ locked: "Your key didn't work. Lock the editor and put it in again.", gone: "This booking was deleted on another device.", wrong: "Something in it isn't right. Check the dates.", missing: "Part of it got lost on the way. Try adding it again.", full: `One booking can only have ${N.media.MOST} pictures and videos.`, many: `One booking can only have ${N.incidents.MOST} incidents.` }[out.error] || "The site didn't answer. Try again in a minute.");
};
// Sends one change and shows the answer. Nothing looks saved until the site says it is.
const send = async (button, body, done) => {
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    const b = await book(body);
    bookings = body.do === "delete" ? bookings.filter((x) => x.id !== b.id) : [...bookings.filter((x) => x.id !== b.id), b];
    done?.(b);
    if (section === "bookings" && view === "admin") showBookings();
  } catch (e) {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    dialog("That didn't save", [h("p", {}, e.message)], [["", "OK", "btn-main"]]);
  }
};
const linkOf = (b) => `https://catsmeowhighlands.com/visits#${b.id}`;
const titleOf = (b) => b.name || b.cats || "No name";
const startOf = (days) => days[0][0], endOf = (days) => days.at(-1)[0];
const shortDay = (date) => T.say(date, { weekday: "short", month: "short", day: "numeric" });
const clockOf = (mark) => (typeof mark === "string" ? ` ${T.time(mark)}` : "");
const visit = (button, b, date, slot, on) => send(button, { do: "visited", id: b.id, date, slot, on }, () => toast(on ? `Saved. ${b.name || "Your client"} can see it now.` : "Taken back"));

const drawBookings = async () => {
  if (form) return drawBookingForm();
  if (bookings) refreshBookings(); else ui.main.replaceChildren(adminHead("Bookings"), h("p", { class: "lead", style: "margin:0" }, "Loading bookings"));
  try {
    const all = await book();
    bookings = all;
  } catch (e) {
    if (section !== "bookings" || view !== "admin" || form || bookings) return;
    return ui.main.replaceChildren(adminHead("Bookings"), empty("Your bookings couldn't load", e.message, h("button", { type: "button", class: "btn btn-line", onclick: drawBookings }, "Try again")));
  }
  if (section === "bookings" && view === "admin" && !form) refreshBookings();
};
// Draws it all again without taking the cursor away from someone who's typing.
const refreshBookings = () => {
  const { id = "", selectionStart: from, selectionEnd: to } = document.activeElement || {};
  showBookings();
  const box = id.startsWith("incident-") && document.getElementById(id);
  if (!box) return;
  box.focus({ preventScroll: true });
  if (from != null) box.setSelectionRange(from, to);
};
// The other sitter may have pressed something, so look again when you come back to this tab.
document.addEventListener("visibilitychange", () => { if (!document.hidden && key && ui?.main?.isConnected && bookings && section === "bookings" && view === "admin" && !form) drawBookings(); });

const showBookings = () => {
  const b = bookings.find((x) => x.id === openBooking);
  if (b) return showBooking(b);
  openBooking = "";
  const now = T.today(), all = bookings.map((b) => ({ b, days: T.marked(b) }));
  const groups = [
    ["Now", all.filter(({ days }) => startOf(days) <= now && endOf(days) >= now).sort((x, y) => endOf(x.days).localeCompare(endOf(y.days)))],
    ["Coming up", all.filter(({ days }) => startOf(days) > now).sort((x, y) => startOf(x.days).localeCompare(startOf(y.days)))],
    ["Finished", all.filter(({ days }) => endOf(days) < now).sort((x, y) => endOf(y.days).localeCompare(endOf(x.days)))],
  ];
  ui.main.replaceChildren(adminHead("Bookings", h("button", { type: "button", class: "btn btn-main", onclick: () => editBooking() }, "New booking")),
    h("p", { class: "lead" }, "Each booking has its own link. When you mark a visit, the client sees it on their page."),
    ...(all.length ? groups.filter(([, list]) => list.length).map(([name, list]) => h("section", { class: "bookings" }, h("h2", {}, name), h("div", { class: "rows" }, list.map(bookingRow))))
      : [empty("No bookings yet", "Make one with someone's dates, then send them the link.")]));
};
const bookingRow = ({ b, days }) => {
  const now = T.today(), day = days.find(([d]) => d === now), wait = T.until(startOf(days)), next = days.find(([d]) => d > now);
  const left = T.total(b) - days.reduce((n, d) => n + d[2].filter(Boolean).length, 0);
  const part = ([, , , half]) => (half ? ` ${T.half[half]}` : "");
  const says = wait > 0 ? (wait === 1 ? `Starts tomorrow${part(days[0])}` : `Starts in ${wait} days`) : endOf(days) < now ? `${left ? `${visitsOf(left)} not marked. ` : ""}${!b.paid ? "Not paid yet" : T.owed(b).extra ? "Fee not paid yet" : "Paid"}` : day ? (day[3] ? `Today's visit is in the${part(day)}` : "") : `No visit today. Next is ${shortDay(next[0])}${next[3] ? `, in the${part(next)}` : ""}`;
  return h("article", { class: "row booking" },
    h("div", {}, h("h3", {}, titleOf(b)), h("p", {}, `${b.name && b.cats ? `${b.cats}. ` : ""}${T.dates(days, b.every)}`), says && h("small", {}, says)),
    h("div", { class: "booking-do" }, day && todayDo(b, day), h("button", { type: "button", class: "btn btn-line", onclick: () => { openBooking = b.id; showBookings(); ui.main.parentElement.scrollTop = 0; } }, "Open")));
};
const todayDo = (b, [date, n, marks]) => {
  const slot = marks.findIndex((m) => !m), done = marks.filter(Boolean).length, latest = marks.findLastIndex(Boolean);
  return [
    done > 0 && h("p", { class: "booking-said" }, `Visited${clockOf(marks[latest])}`, " ", h("button", { type: "button", class: "as-link", onclick: (e) => visit(e.target, b, date, latest, false) }, "Undo")),
    slot >= 0 && h("button", { type: "button", class: "btn btn-main btn-visited", onclick: (e) => visit(e.target, b, date, slot, true) }, n > 1 ? `Mark visit ${slot + 1} of ${n}` : "Mark visited"),
  ];
};

const showBooking = (b) => {
  const now = T.today(), days = T.marked(b), total = T.total(b), price = priceOf(b), ways = R.venmoName(base.pay.venmo) || base.pay.cards === "on", link = linkOf(b);
  const { extra } = T.owed(b), forVisits = Math.round(total * price * 100), fees = (b.incidents || []).reduce((n, i) => n + (i.fee || 0), 0), times = b.payments?.length ?? (b.paid ? 1 : 0), lastPaid = b.payments?.at(-1)?.on || b.paid;
  const pay = (on, only) => (e) => send(e.target, { do: "paid", id: b.id, on, only, nth: on ? times + 1 : times }), undo = () => h("button", { type: "button", class: "as-link", onclick: pay(false) }, "Undo");
  const slotBtn = (date, mark, i, n) => {
    const which = n > 1 ? ` (${i + 1} of ${n})` : "";
    return date > now ? h("span", { class: "slot" }, "Not yet") : h("button", { type: "button", class: "slot", "aria-pressed": String(!!mark), title: mark ? "Press to take it back" : null, "aria-label": `${shortDay(date)}${which}: ${mark ? `visited${clockOf(mark)}. Press to take it back` : "mark as visited"}`, onclick: (e) => visit(e.currentTarget, b, date, i, !mark) }, mark ? `Visited${clockOf(mark)}` : "Mark visited");
  };
  ui.main.replaceChildren(
    h("button", { type: "button", class: "as-link booking-back", onclick: () => { openBooking = ""; showBookings(); } }, "All bookings"),
    adminHead(titleOf(b), h("button", { type: "button", class: "btn btn-line", onclick: () => editBooking(b) }, "Edit")),
    h("p", { class: "lead" }, `${b.name && b.cats ? `${b.cats}. ` : ""}${T.dates(days, b.every)}, ${visitsOf(total)}.`),
    h("div", { class: "paylink-cols" },
      h("div", { class: "booking-side" }, h("section", { class: "panel" }, h("h2", {}, "Visits"), h("ul", { class: "slots" }, days.map(([date, n, marks, half]) => h("li", { class: date === now ? "is-today" : null },
        h("b", {}, shortDay(date), date === now && h("small", {}, "Today"), half && h("span", {}, half === "am" ? "Morning" : "Afternoon")), h("div", {}, marks.map((m, i) => slotBtn(date, m, i, n))))))), incidentPanel(b), mediaPanel(b)),
      h("div", { class: "booking-side" },
        h("section", { class: "panel paylink" }, h("h2", {}, "Their link"), h("p", { class: "paylink-url" }, link),
          h("div", { class: "paylink-do" }, copyBtn(link), h("a", { class: "btn btn-line", href: `/visits#${b.id}`, target: "_blank", rel: "noopener" }, "See what they see")),
          h("p", { class: "hint" }, "Only send it to them. Anyone who has the link can see the dates.")),
        h("section", { class: "panel paylink" }, h("h2", {}, b.paid && extra ? `${N.money(extra)} left to pay` : !price ? "Payment" : fees ? `${N.money(forVisits + fees)} in all` : `${money(total * price)} for ${visitsOf(total)}`),
          fees > 0 && price > 0 && h("p", { class: "hint" }, `${N.money(forVisits)} for ${visitsOf(total)} and ${N.money(fees)} in fees.`),
          N.rates.has(b.rate) && h("p", { class: "hint" }, `${rateWords(b.rate)}.`),
          !ways && h("p", { class: "hint" }, h("b", {}, "Paying is off,"), " so their page doesn't have a way to pay. You can turn it on in Pay settings."),
          base.pay.cards === "test" && h("p", { class: "hint" }, h("b", {}, "The card button is in test mode."), " They can only really pay with Venmo. Turn it off in Pay settings before you send this."),
          b.paid && h("p", {}, `Marked as paid on ${T.say(lastPaid, { month: "short", day: "numeric" })}${extra ? `, before ${N.money(extra)} in fees` : ""}. `, undo()),
          (!b.paid || extra > 0) && [h("p", { class: "hint" }, `${ways ? "When the visits are done, their link opens the Pay page with all of this filled in. " : ""}When the money comes in, mark it here. Their page will say it's all paid instead of asking them to pay.`), h("div", { class: "paylink-do" }, h("button", { type: "button", class: "btn btn-line", onclick: pay(true) }, "Mark as paid"),
              !b.paid && extra > 0 && h("button", { type: "button", class: "btn btn-line", onclick: pay(true, "visits") }, "Only the visits are paid"))]),
        h("button", { type: "button", class: "as-link booking-delete", onclick: async (e) => {
          const button = e.target;
          if (await dialog("Delete this booking?", [h("p", {}, `${titleOf(b)}, ${T.dates(days, b.every)}. Their link will stop working, and you can't get it back.${b.media?.length ? ` Its ${N.media.count(b.media)} get deleted too.` : ""}`)], [["", "Keep it", "btn-line"], ["yes", "Delete", "btn-danger"]]) === "yes") send(button, { do: "delete", id: b.id }, () => toast("Booking deleted"));
        } }, "Delete booking"))));
};

// What's being typed is kept here, so marking a visit or a picture finishing doesn't wipe it.
let incident = null;
const incidentPanel = (b) => {
  const I = N.incidents, who = b.name || "Your client", box = h("section", { class: "panel paylink incidents" });
  const start = (i) => {
    const names = I.names(b.cats);
    incident = { booking: b.id, isNew: !i, id: newCode().slice(0, 8), cat: names[0] || "", what: "", date: T.today(), more: "", ...i, fee: i?.fee ? N.money(i.fee).slice(1) : "" };
    draw();
    box.querySelector("#incident-what").focus();
  };
  const remove = async (e, i) => {
    const button = e.currentTarget;
    if (await dialog("Delete this incident?", [h("p", {}, `“${I.say(i)}” comes off their page${i.fee ? `, and its ${N.money(i.fee)} fee comes off what they owe` : ""}.`)], [["", "Keep it", "btn-line"], ["yes", "Delete", "btn-danger"]]) === "yes") send(button, { do: "forget", id: b.id, item: i.id }, () => toast("Incident deleted"));
  };
  const fields = () => {
    const names = I.names(b.cats), now = incident, says = h("p", { class: "incident-says", role: "status" });
    const choices = [...names.map((n) => [n, n]), ...(names.length > 1 ? [[b.cats, names.length > 2 ? "All of them" : "Both of them"]] : []), ["", "Not about a cat"]];
    if (now.cat && !choices.some(([v]) => v === now.cat)) choices.unshift([now.cat, now.cat]); // the booking's cats were changed later
    const put = (k) => (e) => { now[k] = e.target.value; if (k === "more") grow(e.target); show(); };
    const date = h("input", { type: "date", max: T.today(), oninput: put("date"), onchange: put("date"), onblur: () => show() });
    const unknown = h("input", { type: "checkbox", id: "incident-unknown", onchange: () => { date.value = now.date = unknown.checked ? "" : T.today(); show(); } });
    const save = h("button", { type: "button", class: "btn btn-main", onclick: () => {
      show();
      if (save.disabled) return; // half a date looks empty until someone checks
      const { id, cat, what, more, isNew } = now;
      send(save, { do: "incident", id: b.id, incident: { id, cat, what, date: now.date, more, fee: I.cents(now.fee) } }, () => { if (incident === now) incident = null; toast(isNew ? `Added. ${who} can see it now.` : "Changes saved"); });
    } }, now.isNew ? "Add incident" : "Save changes");
    const show = () => {
      const ready = now.what.trim(), wrong = date.validity.badInput ? "Finish the date, or tick “We don't remember”." : !now.date ? "" : !N.booking.fits(now.date) ? "Check the year." : now.date > T.today() ? "That day hasn't happened yet." : I.cents(now.fee) === null ? "Type the fee like 45 or 45.50. The most is 9,999.99." : "";
      const cost = I.cents(now.fee);
      unknown.checked = !now.date && !date.validity.badInput;
      save.disabled = !ready || !!wrong;
      says.textContent = wrong || (ready ? `${I.say(now)}${cost ? ` Fee: ${N.money(cost)}.` : ""}` : `Their page will say: ${I.say({ ...now, what: now.cat ? "had a hairball" : "a water bowl spilled" })}`);
      says.classList.toggle("is-ready", !!ready && !wrong);
    };
    const f = (k, label, el, hint) => h("div", { class: "f" }, h("label", { for: `incident-${k}` }, label), Object.assign(el, { id: `incident-${k}`, value: now[k] }), hint && h("p", { class: "hint" }, hint));
    const cat = names.length ? h("select", { onchange: put("cat") }, choices.map(([v, text]) => h("option", { value: v }, text))) : h("input", { type: "text", maxlength: "80", autocomplete: "off", oninput: put("cat") });
    const more = h("textarea", { rows: "2", maxlength: "400", oninput: put("more") });
    requestAnimationFrame(() => grow(more));
    const all = h("div", { class: "incident-form" },
      f("cat", names.length ? "Which cat?" : "Cat's name (optional)", cat),
      f("what", "What happened?", h("input", { type: "text", maxlength: "120", autocomplete: "off", placeholder: now.cat ? "had a hairball" : "a water bowl spilled", oninput: put("what") })),
      h("div", { class: "f" }, h("label", { for: "incident-date" }, "What day?"), Object.assign(date, { id: "incident-date", value: now.date }), h("label", { class: "incident-unknown" }, unknown, "We don't remember")),
      f("fee", "Fee in dollars (optional)", h("input", { type: "text", inputmode: "decimal", maxlength: "10", autocomplete: "off", placeholder: "0", oninput: put("fee") }), "Something they need to pay you back for, like a vet bill. It's added to what they owe."),
      f("more", "Anything else? (optional)", more, "Like how they're doing now, or what you did about it."),
      says, h("div", { class: "paylink-do" }, save, h("button", { type: "button", class: "btn btn-line", onclick: () => { incident = null; draw(); } }, "Cancel")));
    show();
    return all;
  };
  const draw = () => {
    const list = I.sort(b.incidents || []), typing = incident?.booking === b.id;
    box.replaceChildren(h("h2", {}, "Incidents"),
      h("p", { class: "hint" }, "They see these on their page, but don't get a message about it. If it's serious, call them too."),
      list.length ? h("ul", {}, list.filter((i) => !typing || i.id !== incident.id).map((i) => h("li", {}, h("p", {}, I.say(i)), i.more && h("p", { class: "hint" }, i.more), i.fee && h("p", { class: "hint" }, `Fee: ${N.money(i.fee)}${b.paid && !T.owed(b).fees[i.id] ? ", paid" : ""}`),
        h("div", {}, h("button", { type: "button", class: "as-link", "aria-label": `Edit: ${I.say(i)}`, onclick: () => start(i) }, "Edit"), h("button", { type: "button", class: "as-link", "aria-label": `Delete: ${I.say(i)}`, onclick: (e) => remove(e, i) }, "Delete"))))) : "",
      typing ? fields() : list.length < I.MOST ? h("button", { type: "button", class: "btn btn-line", "data-add-incident": "", onclick: () => start() }, "Add incident") : "");
  };
  draw();
  return box;
};

const editBooking = (b) => {
  form = b ? { id: b.id, name: b.name, cats: b.cats, note: b.note, from: b.from, to: b.to, every: b.every, each: b.each, rate: b.rate || 0, plan: { ...b.plan } } : { name: "", cats: "", note: "", from: "", to: "", every: 1, each: 1, rate: 0, plan: {} };
  drawBookingForm();
  ui.main.parentElement.scrollTop = 0;
};
const drawBookingForm = () => {
  const text = (k, label, hint, tag = "input") => h("div", { class: "f" }, h("label", { for: `book-${k}` }, label), (() => {
    const box = h(tag, { ...(tag === "input" ? { type: "text" } : { rows: "3" }), id: `book-${k}`, autocomplete: "off", maxlength: String({ name: 40, cats: 80, note: 600 }[k]), oninput: () => { form[k] = k === "name" ? N.booking.name(box.value) : box.value; if (tag === "textarea") grow(box); } });
    box.value = form[k];
    return box;
  })(), hint && h("p", { class: "hint" }, hint));
  const out = h("section", { class: "panel paylink", "aria-live": "polite" });
  const { first, last, every, each } = dateFields(form, "book", (k) => { if (k === "each") keepHalves(form); show(); }), off = h("p", { class: "hint" });
  const list = dayFields(form, () => { head.replaceWith(head = total()); save.disabled = !T.total(form); });
  let head;
  const save = h("button", { type: "button", class: "btn btn-main", onclick: () => {
    const isNew = !form.id;
    send(save, { do: "save", id: form.id, booking: form }, (b) => { form = null; openBooking = b.id; toast(isNew ? "Link made. Copy it and send it to them." : "Changes saved. Their link stays the same."); });
  } }, form.id ? "Save changes" : "Make the link");
  const total = () => { const n = T.total(form), price = priceOf(form); return h("h2", {}, `${visitsOf(n)}${price ? `, ${money(n * price)}` : ""}`); };
  const show = () => {
    const wrong = !form.from || !form.to ? "Pick the first and last day." : form.to < form.from ? "The last day is before the first day." : T.fits(form.from, form.to) ? "" : N.booking.fits(form.from) && N.booking.fits(form.to) ? "That's too long for one booking. Split it into two." : "Check the year.";
    save.disabled = !!wrong;
    const days = wrong ? [] : T.days(form), end = days.at(-1)?.[0];
    off.hidden = !end || end === form.to;
    off.textContent = off.hidden ? "" : `The last visit is ${shortDay(end)}, because ${shortDay(form.to)} is a day off.`;
    if (wrong) return out.replaceChildren(h("p", { class: "hint" }, wrong));
    list.draw();
    save.disabled = !T.total(form);
    out.replaceChildren(head = total(), h("p", { class: "hint" }, DAY_HINT), list.box);
  };
  ui.main.replaceChildren(adminHead(form.id ? "Edit booking" : "New booking"),
    h("div", { class: "paylink-cols" },
      h("section", { class: "panel" },
        text("name", "Client's name", "Their page says hi with this, so a first name works best."),
        text("cats", "Cats' names", "Like Olive and Pepper."),
        h("div", { class: "paylink-days" }, first, last),
        h("div", { class: "f" }, h("span", { class: "f-label" }, "How often"), every, off),
        h("div", { class: "f" }, h("span", { class: "f-label" }, "Visits each day"), each),
        rateField(form, "book", () => show()),
        text("note", "Anything else (optional)", "They see this on their page. Don't put addresses, door codes or where a key is.", "textarea")),
      out),
    h("div", { class: "booking-save" }, save, h("button", { type: "button", class: "btn btn-line", onclick: () => { form = null; drawBookings(); } }, "Cancel")));
  slide(every);
  slide(each);
  if (form.note) grow($("book-note"));
  show();
};

/* ---------- Pictures and videos on a booking ---------- */
// They go up one at a time, and keep going while you look at something else in the editor.
const M = N.media, uploads = new Map(); // booking -> its rows that aren't done
let uploadLine = Promise.resolve();
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) => (n % 32).toString(32)).join("");
const uploading = () => [...uploads.values()].flat().some((r) => !r.failed);

const jpegOf = async (source, w, h_, most, quality) => {
  const k = Math.min(1, most / Math.max(w, h_)), c = h("canvas", { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h_ * k)) }), ink = c.getContext("2d");
  ink.fillStyle = "#fff";
  ink.fillRect(0, 0, c.width, c.height);
  ink.drawImage(source, 0, 0, c.width, c.height); // redrawing also drops a picture's hidden location
  const blob = await new Promise((yes) => c.toBlob(yes, "image/jpeg", quality));
  if (!blob) throw new Error("This picture couldn't be opened. Try another one.");
  return { blob, w: c.width, h: c.height };
};
const readyPicture = async (file) => {
  let img, url;
  try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch {
    try { img = Object.assign(new Image(), { src: url = URL.createObjectURL(file) }); await img.decode(); } catch { throw new Error("This kind of picture doesn't work here. Try a JPG or PNG, or add it from your phone."); }
  }
  const w = img.naturalWidth || img.width, high = img.naturalHeight || img.height;
  let big = await jpegOf(img, w, high, 2048, 0.84);
  if (big.blob.size > M.PART) big = await jpegOf(img, w, high, 1600, 0.7);
  const { blob: small } = await jpegOf(img, w, high, 720, 0.78);
  if (url) URL.revokeObjectURL(url);
  img.close?.();
  return { kind: "photo", ...big, small };
};

// Phones write where a video was taken inside the file. This blanks out every note like that and leaves the picture and sound alone.
// A video file is a list of boxes: 4 bytes for the size, 4 letters for the name, then what's in it.
const withoutPlace = async (file) => {
  const odd = () => new Error("This kind of video doesn't work here. Try one from your phone.");
  const NOTES = ["udta", "meta", "uuid"], letters = (all, at) => String.fromCharCode(...all.subarray(at, at + 4));
  const hide = (all, from, to) => { all.set([102, 114, 101, 101], from + 4); all.fill(0, from + 8, to); }; // "free" means skip this
  const boxes = (all, from, to) => {
    const out = [], view = new DataView(all.buffer, all.byteOffset);
    while (from + 8 <= to) {
      const size = view.getUint32(from) || to - from;
      if (size < 8 || from + size > to) throw odd();
      out.push({ name: letters(all, from + 4), from, to: from + size });
      from += size;
    }
    return out;
  };
  const clean = (all, from, to) => {
    for (const b of boxes(all, from, to)) {
      if (NOTES.includes(b.name)) { hide(all, b.from, b.to); continue; }
      if (b.name !== "trak") continue;
      const inside = boxes(all, b.from + 8, b.to), mdia = inside.find((x) => x.name === "mdia"), hdlr = mdia && boxes(all, mdia.from + 8, mdia.to).find((x) => x.name === "hdlr");
      if (hdlr && letters(all, hdlr.from + 16) === "meta") hide(all, b.from, b.to); // a whole track of notes
      else inside.filter((x) => NOTES.includes(x.name)).forEach((x) => hide(all, x.from, x.to));
    }
  };
  const bytes = async (from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
  const out = [];
  let found = false;
  for (let at = 0; at + 8 <= file.size;) {
    const top = await bytes(at, at + 16), view = new DataView(top.buffer), name = letters(top, 4), long = view.getUint32(0) === 1 && top.length === 16;
    const size = long ? Number(view.getBigUint64(8)) : view.getUint32(0) || file.size - at;
    if (size < 8 || at + size > file.size || (!at && !["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(name))) throw odd();
    if (name === "moov" || NOTES.includes(name)) {
      if (size > 4e7 || long) throw odd();
      const all = await bytes(at, at + size);
      if (name === "moov") { clean(all, 8, size); found = true; } else hide(all, 0, size);
      out.push(all);
    } else out.push(file.slice(at, at + size));
    at += size;
  }
  if (!found) throw odd();
  return new Blob(out, { type: "video/mp4" });
};
const readyVideo = async (file) => {
  if (file.size > M.BIGGEST) throw new Error(`This video is ${Math.round(file.size / 1e6)} MB, and the most is ${M.BIGGEST / 1e6} MB. Trim it on your phone, then add it again.`);
  const blob = await withoutPlace(file), v = h("video", { preload: "auto" }), url = URL.createObjectURL(blob);
  const wait = (event) => new Promise((yes, no) => { v.addEventListener(event, yes, { once: true }); v.addEventListener("error", no, { once: true }); setTimeout(no, 9000); });
  v.muted = v.playsInline = true;
  if (document.hidden) await new Promise((yes) => document.addEventListener("visibilitychange", yes, { once: true })); // browsers don't open videos in a tab you can't see
  try {
    const ready = wait("loadeddata");
    v.src = url;
    v.play().catch(() => {}); // phones only load a video once it plays
    await ready;
    v.pause();
    const there = wait("seeked");
    v.currentTime = Math.min(1, v.duration / 2);
    await there;
    const { blob: small } = await jpegOf(v, v.videoWidth, v.videoHeight, 720, 0.78);
    return { kind: "video", blob, small, w: v.videoWidth, h: v.videoHeight, secs: Math.max(1, Math.round(v.duration)) };
  } catch { // it can still play for them, so it only goes without a picture on the front
    const c = h("canvas", { width: 720, height: 720 });
    c.getContext("2d").fillRect(0, 0, 720, 720);
    return { kind: "video", blob, small: (await jpegOf(c, 720, 720, 720, 0.7)).blob, w: 0, h: 0, secs: Number.isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 0 };
  } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
};

const sendPiece = async (path, blob, moved) => {
  for (let tries = 1; ; tries++) {
    const status = await new Promise((yes) => {
      const x = new XMLHttpRequest();
      x.open("PUT", `/api/media/${path}`);
      x.setRequestHeader("Authorization", `Bearer ${key}`);
      x.upload.onprogress = (e) => moved?.(e.loaded);
      x.timeout = 12e4;
      x.onload = () => yes(x.status);
      x.onerror = x.ontimeout = () => yes(0);
      x.send(blob);
    });
    if (status === 200) return;
    if (status === 401) throw new Error("Your key didn't work. Lock the editor and put it in again.");
    if (status === 400 || tries >= 4) throw new Error(status ? "The site didn't take it. Try again in a minute." : "Check your internet and try again.");
    await new Promise((yes) => setTimeout(yes, tries * 1200));
  }
};
const sendMedia = async (id, row) => {
  try {
    row.say("Getting it ready");
    const { kind, blob, small, ...about } = await (/^video\//.test(row.file.type) || /\.(mov|mp4|m4v)$/i.test(row.file.name) ? readyVideo : readyPicture)(row.file);
    const code = newCode(), size = blob.size;
    await sendPiece(`${code}/small`, small);
    for (let n = 0; n * M.PART < size; n++) await sendPiece(`${code}/${n}`, blob.slice(n * M.PART, (n + 1) * M.PART), (sent) => row.say(`Sending, ${Math.min(99, Math.floor(((n * M.PART + sent) / size) * 100))}%`));
    const b = await book({ do: "add", id, item: { id: code, kind, size, ...about } });
    if (bookings) bookings = bookings.map((x) => (x.id === b.id ? b : x));
    uploads.set(id, uploads.get(id).filter((r) => r !== row));
  } catch (e) {
    row.failed = true;
    row.say(e.message);
  }
  drawMedia(id);
};
const addMedia = (id, files) => {
  const rows = files.map((file) => {
    const said = h("span", {}, "Waiting"), row = { file, failed: false, say: (words) => { said.textContent = words; }, el: h("li", {}, h("b", {}, file.name), said) };
    return row;
  });
  uploads.set(id, [...(uploads.get(id) || []).filter((r) => !r.failed), ...rows]);
  rows.forEach((row) => { uploadLine = uploadLine.then(() => sendMedia(id, row)); });
  drawMedia(id);
};
let mediaBox = null; // the panel on the page right now
const drawMedia = (id) => { const b = bookings?.find((x) => x.id === id); if (mediaBox?.isConnected && openBooking === id && b) mediaBox.replaceWith(mediaPanel(b)); };
const roomIn = (b) => M.MOST - (b.media || []).length - (uploads.get(b.id) || []).filter((r) => !r.failed).length;
// One file box for the whole page. The panel gets redrawn as things finish sending, and Safari drops what you picked if its box is gone by then.
let picking = "";
const pick = h("input", { type: "file", id: "media-pick", accept: "image/*,video/*", multiple: true, hidden: true, onchange: () => {
  const files = [...pick.files], b = bookings?.find((x) => x.id === picking), left = b ? roomIn(b) : 0;
  pick.value = "";
  if (!b || !files.length) return;
  if (files.length > left) return void dialog("That's too many", [h("p", {}, `One booking can have ${M.MOST} pictures and videos, so there's room for ${left} more.`)], [["", "OK", "btn-main"]]);
  addMedia(b.id, files);
} });
document.body.append(pick);
const mediaPanel = (b) => {
  const media = b.media || [], rows = uploads.get(b.id) || [];
  const remove = async (e, m) => {
    const what = m.kind === "video" ? "video" : "picture", button = e.currentTarget;
    if (await dialog(`Delete this ${what}?`, [h("p", {}, "It comes off their page, and you can't get it back.")], [["", "Keep it", "btn-line"], ["yes", "Delete", "btn-danger"]]) === "yes") send(button, { do: "remove", id: b.id, item: m.id }, () => toast(what === "video" ? "Video deleted" : "Picture deleted"));
  };
  return mediaBox = h("section", { class: "panel paylink media" }, h("h2", {}, "Pictures and videos"),
    h("p", { class: "hint" }, "They see these on their page, and the top says how many are new. Don't show mail, addresses or door codes."),
    roomIn(b) > 0 && h("button", { type: "button", class: `btn ${media.length ? "btn-line" : "btn-main"}`, "data-add-media": "", onclick: () => { picking = b.id; pick.click(); } }, "Add pictures or videos"),
    rows.length > 0 && h("ul", { class: "sending", "aria-live": "polite" }, rows.map((r) => { r.el.classList.toggle("is-bad", r.failed); return r.el; })),
    rows.some((r) => !r.failed) && h("p", { class: "hint" }, "Keep this page open until they're done."),
    media.length > 0 && h("ul", { class: "shots" }, [...media].reverse().map((m) => h("li", {}, h("a", { href: `/api/media/${m.id}`, target: "_blank", rel: "noopener", "aria-label": `Open this ${m.kind === "video" ? "video" : "picture"}` }, h("img", { src: `/api/media/${m.id}/small`, alt: "", loading: "lazy" }), m.kind === "video" && h("i", {})),
      h("button", { type: "button", class: "shot-x", "aria-label": `Delete this ${m.kind === "video" ? "video" : "picture"}`, onclick: (e) => remove(e, m) }, icon("trash"))))));
};
addEventListener("beforeunload", (e) => { if (uploading()) e.preventDefault(); });

/* ---------- Payment link ---------- */
// The name and dates only ever live in the link itself. Nothing here is saved or published.
let trip = null; // visits is 0 until someone types their own number
const drawPayLink = () => {
  const ways = R.venmoName(base.pay.venmo) || base.pay.cards === "on", trying = base.pay.cards === "test", price = R.visitPrice(base), B = N.booking;
  const out = h("section", { class: "panel paylink", "aria-live": "polite" }), hint = h("p", { class: "hint" });
  const visits = h("input", { type: "text", id: "trip-visits", inputmode: "numeric", autocomplete: "off", placeholder: "0", oninput: () => {
    visits.value = visits.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 3);
    trip.visits = Number(visits.value);
    show();
  }, onblur: () => show() });
  const who = h("input", { type: "text", id: "trip-name", autocomplete: "off", value: trip.name, oninput: () => {
    const clean = B.name(who.value);
    if (clean !== who.value) who.value = clean;
    trip.name = clean;
    show();
  } });
  const { first, last, every, each } = dateFields(trip, "trip", (k) => { if (k === "each") keepHalves(trip); show(true); }), off = h("p", { class: "hint" });
  const list = dayFields(trip, () => show()), ownDays = h("div", { class: "f" }, h("span", { class: "f-label" }, "Each day"), h("p", { class: "hint" }, DAY_HINT), list.box);
  const show = (dates) => {
    const range = trip.from && trip.to ? B.days(trip.from, trip.to) : 0, long = range > 0 ? B.days(trip.from, trip.to, trip.every) : 0, right = long > 0 && range <= 366 && B.fits(trip.from) && B.fits(trip.to);
    ownDays.hidden = !right;
    if (dates && right) list.draw();
    const normal = right ? T.total(trip) : 0, total = trip.visits || normal, odd = right ? T.days(trip).filter(([, n, half]) => half || n !== trip.each).length : 0;
    const end = long && B.lastVisit(trip.from, trip.to, trip.every), short = (d) => B.dates(d, d).split(",")[0];
    off.hidden = !long || end === trip.to;
    off.textContent = off.hidden ? "" : `The last visit is ${short(end)}, because ${short(trip.to)} is a day off.`;
    if (document.activeElement !== visits || !trip.visits) visits.value = total || "";
    const sum = `${long} day${long === 1 ? "" : "s"} with ${trip.each} a day${odd ? `, and ${odd === 1 ? "one is" : `${odd} are`} different` : ""}`;
    hint.replaceChildren(...(!normal ? ["Fills in from the dates. You can change it."]
      : total === normal ? [`${sum}. Change it if they owe a different number.`]
      : [`${sum} is normally ${normal}. `, h("button", { type: "button", class: "as-link", onclick: () => { trip.visits = 0; visits.value = ""; show(); } }, `Use ${normal}`)]));
    if (!ways || !price) {
      return out.replaceChildren(h("h2", {}, "Your Pay page is off"), h("p", { class: "hint" }, ways ? NO_PRICE : "Add a Venmo name or turn on cards and publish it first, or these links won't let anyone pay."),
        h("button", { type: "button", class: "btn btn-line", onclick: () => { view = "edit"; drawView(); openPanel("pay"); } }, "Open Pay settings"));
    }
    const wrong = !trip.from || !trip.to ? "Pick the first and last day to get a link." : !B.fits(trip.from) || !B.fits(trip.to) ? "Check the year." : !(long > 0) ? "The last day is before the first day." : range > 366 || total > 999 ? "That's too long for one link. Split it into two." : !normal ? "Every day says no visit." : "";
    if (wrong) return out.replaceChildren(h("p", { class: "hint" }, wrong));
    const tail = `pay#${B.write({ ...trip, visits: total })}`, cost = total * priceOf(trip);
    const address = `https://catsmeowhighlands.com/${tail}`;
    out.replaceChildren(...[
      h("h2", {}, `${money(cost)} for ${visitsOf(total)}`),
      h("p", { class: "hint" }, `${trip.name.trim() ? `For ${trip.name.trim()}. ` : ""}${T.dates(T.marked(trip), trip.every)}, ${trip.each} visit${trip.each === 1 ? "" : "s"} a day.${trip.rate ? ` ${rateWords(trip.rate)}.` : ""} They can add a tip.`),
      odd > 0 && h("div", { class: "hint paylink-odd" }, h("b", {}, "Different days"), h("ul", {}, T.except(trip).map((words) => h("li", {}, words)))),
      trying && h("p", { class: "hint" }, h("b", {}, "The card button is in test mode."), " They can only really pay with Venmo. Turn it off in Pay settings before you send this."),
      h("p", { class: "paylink-url" }, address),
      h("div", { class: "paylink-do" },
        copyBtn(address),
        h("a", { class: "btn btn-line", href: `/${tail}`, target: "_blank", rel: "noopener" }, "See what they see")),
      h("p", { class: "hint" }, `Only send it to them. The link hides their ${trip.name.trim() ? "name and dates" : "dates"}, but anyone who opens it can see them. Nothing is saved here.`)].filter(Boolean));
  };
  ui.main.replaceChildren(adminHead("Payment link"), h("p", { class: "lead" }, "Put in someone's name and dates and send them the link. They see the dates, the visits and what they owe."),
    h("div", { class: "paylink-cols" },
      h("section", { class: "panel" },
        h("div", { class: "f" }, h("label", { for: "trip-name" }, "Client's name"), who, h("p", { class: "hint" }, "They see this above their dates. You can leave it empty.")),
        h("div", { class: "paylink-days" }, first, last),
        h("div", { class: "f" }, h("span", { class: "f-label" }, "How often"), every, off),
        h("div", { class: "f" }, h("span", { class: "f-label" }, "Visits each day"), each),
        ownDays,
        rateField(trip, "trip", () => show()),
        h("div", { class: "f" }, h("label", { for: "trip-visits" }, "Visits they owe"), visits, hint)),
      out));
  slide(every);
  slide(each);
  show(true);
};

/* ---------- History ---------- */
const drawHistory = async () => {
  const list = h("div", { class: "rows" }, h("p", { class: "lead", style: "margin:0" }, "Loading history"));
  ui.main.replaceChildren(adminHead("History"), h("p", { class: "lead" }, "Every version you've published. Opening an old one loads it into the editor, and nothing on the site changes until you publish it."), list);
  try {
    const all = await gh(`${REPO}/commits?path=content.json&sha=${encodeURIComponent(repo.branch)}&per_page=30`);
    if (section !== "history" || view !== "admin") return;
    list.replaceChildren(...(all.length ? all.map((c, i) => h("article", { class: "row" },
      h("div", {}, h("p", {}, c.commit.message.split("\n")[0]), h("small", {}, new Date(c.commit.author.date).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }))),
      i === 0 ? h("small", {}, "On the site now") : h("button", { type: "button", class: "btn btn-line", onclick: async (e) => {
        e.target.disabled = true;
        try {
          const old = await contentAt(c.sha);
          remember();
          content = old;
          changed();
          view = "edit";
          drawView();
          toast("Old version loaded. Press Publish to put it back.");
        } catch { e.target.disabled = false; toast("That version couldn't be opened."); }
      } }, "Open this version"))) : [empty("Nothing published yet", "Your first publish will show up here.")]));
  } catch { list.replaceChildren(empty("The history couldn't load", "GitHub didn't answer.", h("button", { type: "button", class: "btn btn-line", onclick: drawHistory }, "Try again"))); }
};

/* ---------- Key and setup ---------- */
const drawKey = async () => {
  const who = h("dd", {}, "Checking");
  const kept = !!localStorage.getItem(KEY);
  const mine = h("input", { type: "checkbox", checked: localStorage.getItem("cm-owner") !== "1", onchange: (e) => localStorage.setItem("cm-owner", e.target.checked ? "0" : "1") });
  ui.main.replaceChildren(adminHead("Key and setup"),
    h("section", { class: "panel" }, h("dl", { class: "set", style: "margin:0" },
      h("dt", {}, "Signed in as"), who,
      h("dt", {}, "Repo"), h("dd", {}, h("a", { href: `https://github.com/${repo.owner}/${repo.name}`, target: "_blank", rel: "noopener" }, `${repo.owner}/${repo.name}`)),
      h("dt", {}, "Key"), h("dd", {}, kept ? "Kept on this device until you lock the editor." : "Forgotten when you close this tab, or after 30 quiet minutes."),
      h("dt", {}, "Analytics"), h("dd", {}, h("label", { class: "check" }, mine, h("span", {}, "Count visits from this browser"))))),
    h("section", { class: "panel" }, h("h2", {}, "Lock the editor"), h("p", { class: "hint", style: "margin:6px 0 16px" }, "Forgets the key on this device. Unpublished changes stay saved here."),
      h("button", { type: "button", class: "btn btn-dark", onclick: () => lock() }, "Lock and forget key")));
  try { who.textContent = (await gh("/user")).login; } catch { who.textContent = "GitHub didn't say"; }
};

/* ==================== Start ==================== */
if (savedKey()) unlock(savedKey(), { typed: false }); else $("lock-key").focus();
