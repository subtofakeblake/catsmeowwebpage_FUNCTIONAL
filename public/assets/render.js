/* Turns content.json into the finished HTML pages.
   Used by build.mjs on a computer and by cm-editor.html in the browser, so both always match. */
(() => {
  const N = globalThis.CMNumbers;
  const SITE_URL = "https://catsmeowhighlands.com";

  const PAGES = [
    { id: "home", file: "index.html", href: "/", nav: "Home", icon: "house" },
    { id: "about", file: "about.html", href: "/about", nav: "About", icon: "cat" },
    { id: "services", file: "services.html", href: "/services", nav: "Services", icon: "clipboard" },
    { id: "pricing", file: "pricing.html", href: "/pricing", nav: "Pricing", icon: "dollar" },
    { id: "reviews", file: "reviews.html", href: "/reviews", nav: "Reviews", icon: "star" },
    { id: "contact", file: "contact.html", href: "/contact", nav: null, name: "Contact" },
    { id: "pay", file: "pay.html", href: "/pay", nav: null, name: "Pay", unlisted: true }, // only for people who get the link
  ];

  // The Pay page's first wording, for versions of the site from before it existed.
  const PAY = {
    tab: "Pay for Your Visits",
    heading: "Pay for Your Visits",
    intro: "Already picked your dates with us? You can pay right here.",
    venmo: "",
    tips: "2, 5, 10",
    note: { title: "Haven't booked yet?", text: "[Contact us](/contact) first so we can make sure we're free on your dates." },
  };
  // Takes a Venmo name however it was pasted (@name, or a link to the profile) and gives back just the name.
  const venmoName = (raw) => {
    const name = String(raw ?? "").trim().match(/^(?:(?:https?:\/\/)?(?:www\.|account\.)?venmo\.com\/(?:u\/)?)?@?([\w-]{3,30})\/?(?:\?.*)?$/i)?.[1];
    return name && !/^(code|business|venmo)$/i.test(name) ? name : "";
  };
  // "2, 5, 10" becomes the tip buttons, in whole dollars for each visit. Empty means no tips.
  const tipChoices = (raw) => {
    const all = String(raw ?? "").split(",").map((t) => t.replace("$", "").trim()).filter(Boolean).map(Number);
    const fine = (n) => Number.isInteger(n) && n >= 1 && n <= 999;
    return { tips: [...new Set(all.filter(fine))].slice(0, 4), ok: all.length <= 4 && all.every(fine) };
  };
  // The price of one visit comes from the Pricing page, so it only has to be changed there.
  const visitPrice = (c) => Number(c.pricing.plans.map((p) => String(p.price).match(/\$\s*(\d+(?:\.\d{1,2})?)\s*(?:\/|per)\s*visit/i)?.[1]).find(Boolean)) || 0;

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const safeUrl = (u) => (/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(String(u).trim()) ? String(u).trim() : "#");
  const plain = (s) => String(s ?? "").replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();

  const svg = (paths, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', "i arrow"),
    pin: svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    cat: svg('<path d="M4.5 12V4.2l4.3 2.9a10.6 10.6 0 0 1 6.4 0l4.3-2.9V12a7.5 7.5 0 0 1-15 0z"/><path d="M9.2 11.6v.6M14.8 11.6v.6M10.6 15.4c.6.7 1.4.4 1.4-.4 0 .8.8 1.1 1.4.4"/>'),
    house: svg('<path d="M4 11l8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5V14h5v6.5"/>'),
    clipboard: svg('<path d="M8.500 4.500H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6.500a2 2 0 0 0-2-2h-1.500"/><rect x="8.500" y="2.800" width="7" height="3.600" rx="1.200"/><path fill="none" d="M8.800 13.700l2.300 2.300 4.200-4.700"/>'),
    dollar: svg('<circle cx="12" cy="12" r="10.5" stroke="none"/><path fill="none" d="M12 2.800v18.400M16.600 7.600C16 6 14.300 5.200 12 5.200c-2.700 0-4.600 1.200-4.600 3.300 0 4.700 9.500 2.300 9.500 7 0 2.200-2 3.500-4.900 3.500-2.600 0-4.400-1-5-2.700"/>'),
    star: svg('<path d="M12 3.800l2.500 5.100 5.700.800-4.100 4 1 5.600-5.100-2.700-5.100 2.700 1-5.600-4.100-4 5.700-.800z"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    paw: '<svg class="paw" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="43" rx="16" ry="13"/><ellipse cx="12.500" cy="25" rx="6.500" ry="8.500" transform="rotate(-24 12.500 25)"/><ellipse cx="25" cy="13.500" rx="6.800" ry="9"/><ellipse cx="39" cy="13.500" rx="6.800" ry="9"/><ellipse cx="51.500" cy="25" rx="6.500" ry="8.500" transform="rotate(24 51.500 25)"/></svg>',
  };

  const EYE = (x, y) => `<g class="cat-eye" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="37" fill="var(--yellow)" stroke="var(--ink)" stroke-width="8"/><g class="cat-pupil"><circle cx="${x}" cy="${y}" r="23" fill="var(--ink)"/><circle cx="${x - 8}" cy="${y - 10}" r="8" fill="#fff"/></g></g>`;
  const EAR = '<path d="M114 240C103 180 103 112 116 79c6-17 24-19 40-11 34 16 68 44 88 70z" fill="var(--ink)" stroke="var(--ink)" stroke-width="10" stroke-linejoin="round"/><path d="M134 192c-6-40-4-72 5-93 22 9 48 30 62 49-28 7-50 20-67 44z" fill="var(--pink)"/>';
  const PAW = (x) => `<g class="cat-paw"><rect x="${x}" y="552" width="108" height="78" rx="39" fill="#fff" stroke="var(--ink)" stroke-width="10"/><path d="M${x + 39} 604v18M${x + 69} 604v18" stroke="var(--ink)" stroke-width="7" stroke-linecap="round"/></g>`;

  /* The cat from the logo, redrawn as a picture that can move. y=600 is the ledge it sits behind.
     On small screens it ducks down and peeks over the ledge instead, which is then at y=478. */
  const CAT = `<svg class="cat" data-cat viewBox="0 0 600 640" aria-hidden="true">
        <clipPath id="ledge"><path d="M-60 0h720v478H-60z"/></clipPath>
        <g class="cat-back"><path class="cat-tail" d="M420 566c92 22 152-30 134-100-9-34-4-62 14-80" fill="none" stroke="var(--ink)" stroke-width="42" stroke-linecap="round"/>
        <path d="M128 600c0-104 58-166 172-166s172 62 172 166z" fill="var(--ink)"/>
        <path d="M196 600c-12-50 6-112 24-146h160c18 34 36 96 24 146z" fill="#fff"/></g>
        <g class="cat-head" data-cat-head>
          <g class="cat-ear">${EAR}</g>
          <g class="cat-ear cat-ear-r"><g transform="matrix(-1 0 0 1 600 0)">${EAR}</g></g>
          <path d="M300 120c122 0 195 70 195 174 0 102-75 168-195 168s-195-66-195-168c0-104 73-174 195-174z" fill="#fff"/>
          <clipPath id="cat-face"><path d="M300 120c122 0 195 70 195 174 0 102-75 168-195 168s-195-66-195-168c0-104 73-174 195-174z"/></clipPath>
          <g clip-path="url(#cat-face)" fill="var(--ink)"><path d="M80 90h182c16 40 20 92 14 142-7 58-40 98-98 98-44 0-78-12-98-40z"/><path d="M520 90H338c-16 40-20 92-14 142 7 58 40 98 98 98 44 0 78-12 98-40z"/></g>
          <path d="M300 120c122 0 195 70 195 174 0 102-75 168-195 168s-195-66-195-168c0-104 73-174 195-174z" fill="none" stroke="var(--ink)" stroke-width="10"/>
          ${EYE(212, 252)}${EYE(388, 252)}
          <path class="cat-happy" d="M178 264c8-34 60-34 68 0M354 264c8-34 60-34 68 0" fill="none" stroke="var(--yellow)" stroke-width="12" stroke-linecap="round"/>
          <path d="M282 300c7-7 29-7 36 0 6 8-8 24-18 26-10-2-24-18-18-26z" fill="var(--ink)" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/>
          <path d="M252 336c2 28 42 30 48-2 6 32 46 30 48 2" fill="none" stroke="var(--ink)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
          <g class="cat-whiskers" fill="none" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"><path d="M166 340c-50-8-100 0-144 22M168 360c-42 6-80 22-116 48"/><path d="M434 340c50-8 100 0 144 22M432 360c42 6 80 22 116 48"/></g>
        </g>
        <g class="cat-bow"><path d="M288 488c-24-24-62-36-78-28-12 8-12 62 0 70 16 8 54-4 78-28zM312 488c24-24 62-36 78-28 12 8 12 62 0 70-16 8-54-4-78-28z" fill="#33303a" stroke="var(--ink)" stroke-width="8" stroke-linejoin="round"/><circle cx="300" cy="495" r="22" fill="#33303a" stroke="var(--ink)" stroke-width="8"/></g>
        ${PAW(150)}${PAW(342)}
      </svg>`;

  const YARN = `<svg class="yarn-thread" data-thread aria-hidden="true"><path/></svg>
      <div class="yarn" data-yarn aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="var(--pink)" stroke="none"/><path d="M9.6 28A22 22 0 0 1 4.5 56.9M19.2 15.8A37 37 0 0 1 9.4 71.6M32 7.7A52 52 0 0 1 18.6 83.6M47.7 4.1A67 67 0 0 1 32.1 92.4M66.1 6.9A82 82 0 0 1 50.4 96"/><path d="M94.3 62.5A54 54 0 0 1 42.2 4.7A46 46 0 0 0 14.9 20.2A82 82 0 0 0 75.9 88A46 46 0 0 0 94.3 62.5z" fill="var(--pink)" stroke="none"/><path d="M94.3 62.5A54 54 0 0 1 42.2 4.7M91.7 69.4A61 61 0 0 1 35.1 6.5M87.9 76A68 68 0 0 1 28.1 9.6M82.7 82.3A75 75 0 0 1 21.3 14.1M75.9 88A82 82 0 0 1 14.9 20.2"/><path d="M19.1 84.1A56 56 0 0 1 95.6 56.3A46 46 0 0 0 86.4 21.9A86 86 0 0 0 4 51.8A46 46 0 0 0 19.1 84.1z" fill="#f8c3bf" stroke="none"/><path d="M19.1 84.1A56 56 0 0 1 95.6 56.3M12 75.9A66 66 0 0 1 95.8 45.4M6.6 65.3A76 76 0 0 1 93.1 33.8M4 51.8A86 86 0 0 1 86.4 21.9"/><circle cx="50" cy="50" r="46" stroke="var(--ink)" stroke-width="6"/></svg></div>`;

  const NIGHT_CAT = `<svg class="night-cat" data-cat viewBox="0 0 520 250" aria-hidden="true"><g data-cat-head>
        <path d="M20 250c18-84 48-128 78-150L88 22C86 4 100-2 114 8l66 46c50-14 110-14 160 0l66-46c14-10 28-4 26 14l-10 78c30 22 60 66 78 150z" fill="var(--ink)"/>
        <g class="cat-eye" style="transform-origin:190px 148px"><circle cx="190" cy="148" r="30" fill="var(--yellow)"/><g class="cat-pupil"><circle cx="190" cy="148" r="17" fill="var(--ink)"/><circle cx="184" cy="141" r="6" fill="#fff"/></g></g>
        <g class="cat-eye" style="transform-origin:330px 148px"><circle cx="330" cy="148" r="30" fill="var(--yellow)"/><g class="cat-pupil"><circle cx="330" cy="148" r="17" fill="var(--ink)"/><circle cx="324" cy="141" r="6" fill="#fff"/></g></g>
        <path class="cat-happy" d="M162 156c8-28 48-28 56 0M302 156c8-28 48-28 56 0" fill="none" stroke="var(--yellow)" stroke-width="9" stroke-linecap="round"/>
        <path d="M249 186c5-4 17-4 22 0 3 5-5 13-11 15-6-2-14-10-11-15z" fill="var(--pink)"/>
        <path d="M156 204c-34-3-68 2-100 14M160 218c-28 6-54 16-78 30M364 204c34-3 68 2 100 14M360 218c28 6 54 16 78 30" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>
      </g></svg>`;

  function create(content, opts = {}) {
    const c = { ...content, pay: { ...PAY, ...content.pay } };
    const now = opts.now || new Date();
    const at = (path) => path.split(".").reduce((o, k) => o?.[k], c);
    // In the editor's preview every piece of text carries its path, so a click can find its field.
    const mark = (path) => (opts.preview ? ` data-c="${esc(path)}"` : "");

    const inline = (raw) =>
      esc(raw)
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
          const u = safeUrl(url.replace(/&amp;/g, "&"));
          return `<a href="${esc(u)}"${/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;
        })
        .replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\{age:([^}]+)\}/g, (all, name) => {
          const person = (c.numbers.people || []).find((p) => esc(p.name).toLowerCase() === name.trim().toLowerCase());
          return person?.age != null ? `<span data-age="${esc(person.name.trim().toLowerCase())}">${esc(person.age)}</span>` : all;
        })
        .replace(/\{years\}/g, `<span data-years="${esc(c.numbers.since)}">${N.years(c.numbers.since, now)}</span>`)
        .replace(/\{year\}/g, `<span data-year>${N.year(now)}</span>`)
        .replace(/\n/g, "<br>");
    const text = (path) => inline(at(path));
    const el = (tag, path, cls = "") => `<${tag}${cls ? ` class="${cls}"` : ""}${mark(path)}>${text(path)}</${tag}>`;

    const src = (p) => esc(opts.assets?.[p] || p);
    const small = (p) => (p === "assets/minnie.jpg" ? ` srcset="assets/minnie-small.jpg 720w, assets/minnie.jpg 1200w" sizes="(max-width: 860px) 90vw, 520px"` : "");

    const button = (href, label, path, cls = "btn-dark") =>
      `<a class="btn ${cls}" href="${href}"><span${path ? mark(path) : ""}>${label}</span>${ICONS.arrow}</a>`;

    const photo = (eager) =>
      `<figure class="ears" data-reveal${mark("about.photo")}><img src="${src(c.about.photo)}"${opts.assets?.[c.about.photo] ? "" : small(c.about.photo)} alt="${esc(c.about.photoAlt)}" width="1200" height="1600"${eager ? "" : ' loading="lazy"'} decoding="async"></figure>`;

    const header = (page) => `<header class="site-header" data-header>
    <div class="header-inner">
      <a class="brand glass" data-glass href="/"><img src="assets/logo.png" alt="" width="44" height="44"><span${mark("site.name")}>${esc(c.site.name)}</span></a>
      <nav class="primary-nav glass" data-glass data-nav aria-label="Main">
        <span class="nav-pill" aria-hidden="true"></span>
        ${PAGES.filter((p) => p.nav).map((p) => `<a href="${p.href}"${p.id === page.id ? ' aria-current="page"' : ""}>${p.nav}</a>`).join("\n        ")}
      </nav>
      <a class="header-cta glass" data-glass href="/contact"${page.id === "contact" ? ' aria-current="page"' : ""}><span${mark("site.bookLabel")}>${esc(c.site.bookLabel)}</span></a>
    </div>
  </header>
  <nav class="dock glass" data-glass data-nav aria-label="Main">
    <span class="nav-pill" aria-hidden="true"></span>
    ${PAGES.filter((p) => p.nav).map((p) => `<a href="${p.href}"${p.id === page.id ? ' aria-current="page"' : ""}>${ICONS[p.icon]}<span>${p.nav}</span></a>`).join("\n    ")}
  </nav>`;

    const footer = (page) => `<footer class="site-footer${page.id === "contact" ? " is-plain" : ""}">
    ${NIGHT_CAT}
    <div class="footer-body">
      <div class="wrap">
        ${page.id === "contact" ? "" : `<div class="footer-cta">
          <div><h2${mark("contact.heading")}>${text("contact.heading")}</h2><p${mark("contact.intro")}>${text("contact.intro")}</p></div>
          ${button("/contact", text("home.button"), "home.button", "btn-yellow")}
        </div>`}
        <div class="footer-row">
          <p>&copy; <span data-year>${N.year(now)}</span> <span${mark("site.footer")}>${text("site.footer")}</span></p>
          <nav aria-label="Footer">${PAGES.filter((p) => !p.unlisted).map((p) => `<a href="${p.href}">${p.nav || p.name}</a>`).join("")}</nav>
        </div>
      </div>
    </div>
  </footer>`;

    const venmo = venmoName(c.pay.venmo), price = visitPrice(c), { tips } = tipChoices(c.pay.tips);
    const canPay = opts.preview || (venmo && price);

    const band = (page) => `<section class="band band-${page.id}">
      <div class="wrap">
        <div class="band-copy">
          ${el("h1", `${page.id}.heading`)}
          ${page.id === "pay" && !canPay ? `<p class="lede">You can't pay online yet. <a href="/contact">Contact us</a> and we'll help.</p>` : el("p", `${page.id}.intro`, "lede")}
        </div>
      </div>
      ${CAT}
    </section>`;

    const itemList = (g) => c.services.groups[g].items.map((_, i) => `<li>${ICONS.paw}<span${mark(`services.groups.${g}.items.${i}`)}>${text(`services.groups.${g}.items.${i}`)}</span></li>`).join("");
    const groupTitle = (g) => `<span${mark(`services.groups.${g}.title`)}>${text(`services.groups.${g}.title`)}</span>`;

    const openTab = c.services.groups.reduce((best, g, i, all) => (g.items.length > all[best].items.length ? i : best), 0);

    const note = c.pricing.note || {}; // what the * next to a price means
    const plans = (full) => `<div class="collar${full ? " is-full" : ""}" style="--n:${c.pricing.plans.length}">
        <span class="strap" aria-hidden="true"></span>
        ${c.pricing.plans.map((p, i) => {
          const [amount, per = ""] = String(p.price).split(/(?=\/)|\s+(?=per\b)|(?<=^free)\s+/i);
          return `<article class="plan" style="--d:${i}">
          <div class="tag-hold" data-reveal><div class="tag" data-tag><span class="tag-ring" aria-hidden="true"></span><p class="tag-disc"${mark(`pricing.plans.${i}.price`)}><b>${esc(amount)}</b>${per ? `<span>${esc(per)}</span>` : ""}</p></div></div>
          <div class="plan-copy" data-reveal>${el(full ? "h2" : "h3", `pricing.plans.${i}.title`)}${full ? `<span class="plan-price" aria-hidden="true">${esc(amount)}${per && !/^free$/i.test(amount) ? `<small>${per[0] === "/" ? "" : " "}${esc(per)}</small>` : ""}</span>${el("p", `pricing.plans.${i}.text`)}` : ""}</div>
        </article>`;
        }).join("\n        ")}
      </div>`;

    const reviewList = (limit) => `<div class="reviews" data-reviews${limit ? ` data-limit="${limit}"` : ""} data-hidden="${esc((c.reviews.hidden || []).join(","))}" data-dates="${esc(JSON.stringify(c.reviews.dates || {}))}" aria-live="polite" aria-busy="true"><p class="reviews-note">Loading reviews...</p></div>`;

    const main = {
      home: () => `<section class="hero">
      <div class="wrap">
        <div class="hero-copy">
          <p class="chip">${ICONS.paw}<span${mark("home.badge")}>${text("home.badge")}</span></p>
          ${el("h1", "home.heading")}
          ${el("p", "home.intro", "lede")}
          <div class="hero-actions">${button("/contact", text("home.button"), "home.button")}</div>
        </div>
      </div>
      <div class="hero-cat">
        <div class="bubble" data-bubble>${c.home.bubbles.map((_, i) => `<p${i ? "" : ' class="is-on"'}${mark(`home.bubbles.${i}`)}>${text(`home.bubbles.${i}`)}</p>`).join("")}</div>
        ${CAT}
      </div>
      ${YARN}
    </section>

    <section class="section wrap split">
      ${photo(false)}
      <div class="split-copy" data-reveal style="--d:1">
        ${el("h2", "about.heading")}
        ${el("p", "about.intro", "lede")}
        <ul class="facts is-short">${c.about.facts.slice(0, 3).map((_, i) => `<li>${ICONS.paw}<span${mark(`about.facts.${i}`)}>${text(`about.facts.${i}`)}</span></li>`).join("")}</ul>
        ${button("/about", "More about us", "", "btn-line")}
      </div>
    </section>

    <section class="section wrap">
      <div class="tux" data-reveal data-tabs>
        <div class="tux-copy">
          ${el("h2", "services.heading")}
          ${el("p", "services.intro", "lede")}
          ${button("/services", "All services", "", "btn-line-light")}
        </div>
        <div class="tux-panel">
          <div class="segmented" role="tablist" aria-label="Services"><span class="seg-pill" aria-hidden="true"></span>${c.services.groups.map((_, g) => `<button type="button" role="tab" id="tab-${g}" aria-controls="panel-${g}" aria-selected="${g === openTab}"${g === openTab ? "" : ' tabindex="-1"'}>${groupTitle(g)}</button>`).join("")}</div>
          <div class="panels">${c.services.groups.map((group, g) => `<div class="panel" role="tabpanel" id="panel-${g}" aria-labelledby="tab-${g}">${group.note ? `<p class="panel-note"${mark(`services.groups.${g}.note`)}>${text(`services.groups.${g}.note`)}</p>` : ""}<ul>${itemList(g)}</ul></div>`).join("")}</div>
        </div>
      </div>
    </section>

    <section class="section wrap">
      <div class="head" data-reveal>
        <div>${el("h2", "pricing.heading")}${el("p", "pricing.intro", "lede")}</div>
        ${button("/pricing", "See pricing", "", "btn-line")}
      </div>
      ${plans(false)}
      ${note.home ? `<p class="star-line" data-reveal><span class="star" aria-hidden="true">*</span>${el("span", "pricing.note.home")}</p>` : ""}
    </section>

    <section class="section wrap">
      <div class="head" data-reveal>
        <div>${el("h2", "reviews.heading")}${el("p", "reviews.intro", "lede")}</div>
        ${button("/reviews", "All reviews", "", "btn-line")}
      </div>
      ${reviewList(3)}
    </section>`,

      about: () => `<section class="section wrap split is-page">
      ${photo(true)}
      <div class="split-copy">
        ${el("p", "about.lead", "big")}
        <ul class="facts">${c.about.facts.map((_, i) => `<li data-reveal style="--d:${i}">${ICONS.paw}<span${mark(`about.facts.${i}`)}>${text(`about.facts.${i}`)}</span></li>`).join("")}</ul>
      </div>
    </section>`,

      services: () => `<div class="section wrap services">
      ${c.services.groups.map((group, g) => `<section class="service">
        <div class="service-head" data-reveal><span class="service-icon">${ICONS[group.icon] || ICONS.cat}</span><h2>${groupTitle(g)}</h2>${group.note ? el("p", `services.groups.${g}.note`) : ""}</div>
        <ul class="service-list">${group.items.map((_, i) => `<li data-reveal style="--d:${i}">${ICONS.paw}<span${mark(`services.groups.${g}.items.${i}`)}>${text(`services.groups.${g}.items.${i}`)}</span></li>`).join("")}</ul>
      </section>`).join("\n      ")}
    </div>`,

      pricing: () => `<section class="section wrap">
      ${plans(true)}
      ${note.text ? `<div class="price-note" id="two-visits" data-reveal><span class="star" aria-hidden="true">*</span><div>${el("h2", "pricing.note.title")}${el("p", "pricing.note.text")}</div></div>` : ""}
    </section>`,

      reviews: () => `<section class="section wrap">
      <div class="review-bar">
        <p class="average" data-average></p>
        <label class="sort">Sort by:
          <select data-sort><option value="latest">Latest</option><option value="oldest">Oldest</option><option value="highest">Highest Rating</option><option value="lowest">Lowest Rating</option></select>
        </label>
        <button class="btn btn-dark" type="button" data-add-review>Add Review</button>
      </div>
      ${reviewList(0)}
    </section>
    <dialog class="dialog" data-review-dialog aria-labelledby="review-title">
      <form class="form" data-review-form novalidate>
        <div class="dialog-head"><h2 id="review-title">Submit Your Review</h2><button class="icon-btn" type="button" data-close aria-label="Close">${ICONS.close}</button></div>
        <label class="field"><span>Your Name</span><input name="author" autocomplete="name" maxlength="80" required></label>
        <fieldset class="field stars-field"><legend>Rating</legend><div class="star-input">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="star-${n}" value="${n}" required><label for="star-${n}"><span class="visually-hidden">${n} star${n > 1 ? "s" : ""}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.600l2.900 5.900 6.500.950-4.700 4.600 1.100 6.450L12 17.450 6.200 20.500l1.100-6.450-4.700-4.600 6.500-.950z"/></svg></label>`).join("")}</div></fieldset>
        <label class="field"><span>Write your review</span><textarea name="text" rows="5" maxlength="2000" required></textarea></label>
        <p class="form-error" data-form-error role="alert" hidden></p>
        <button class="btn btn-dark btn-block" type="submit"><span>Submit Review</span></button>
      </form>
    </dialog>`,

      contact: () => `<section class="section wrap contact">
      <form class="form form-card" data-contact-form action="${esc(safeUrl(c.site.formEndpoint))}" method="POST">
        <label class="field"><span>Your Name</span><input type="text" name="name" autocomplete="name" required></label>
        <label class="field"><span>Your Email</span><input type="email" name="email" autocomplete="email" required></label>
        <label class="field"><span>Your Message</span><textarea name="message" rows="6" required></textarea></label>
        <p class="form-error" data-form-error role="alert" hidden></p>
        <button type="submit" class="btn btn-dark"><span${mark("contact.button")}>${text("contact.button")}</span>${ICONS.arrow}</button>
      </form>
    </section>`,

      pay: () => (canPay ? `<section class="section wrap">
      <div class="collar pay" style="--n:2" data-pay data-venmo="${esc(venmo)}" data-price="${price}">
        <span class="strap" aria-hidden="true"></span>
        <div class="plan"><div class="tag-hold" data-reveal><div class="tag" data-tag><span class="tag-ring" aria-hidden="true"></span><p class="tag-disc" role="status"><b data-total>$${price}</b><span data-count>1 visit</span><span data-tip-line hidden></span></p></div></div></div>
        <div class="pay-form" data-reveal>
          <div class="pay-part" data-booked hidden>
            <h2>Your visits</h2>
            <dl class="booked"><div><dt>Dates</dt><dd data-dates></dd></div><div><dt>Each day</dt><dd data-per-day></dd></div><div><dt>Visits</dt><dd><span data-in-all></span> at $${price} each</dd></div></dl>
            <p class="pay-small">Something not right? <a href="/contact">Contact us</a> before you pay.</p>
          </div>
          <div class="pay-part" data-choose><h2 id="pay-visits">How many visits?</h2>
          <div class="steps"><button type="button" data-step="-1" aria-label="One less visit"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button><input data-visits inputmode="numeric" maxlength="2" autocomplete="off" value="1" aria-labelledby="pay-visits"><button type="button" data-step="1" aria-label="One more visit"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><span>$${price} each</span></div></div>
          ${tips.length ? `<fieldset class="tips">
            <legend${mark("pay.tips")}>Add a tip?</legend>
            <div class="tip-row">${tips.map((t) => `<label><input type="radio" name="tip" value="${t}" autocomplete="off"><span data-each="${t}">$${t}</span></label>`).join("")}</div>
            <div class="tip-row"><label><input type="radio" name="tip" value="" autocomplete="off" checked><span>No tip</span></label><label><input type="radio" name="tip" value="own" autocomplete="off"><span>Custom</span></label></div>
            <label class="tip-own" data-own hidden>Tip amount<span>$<input inputmode="numeric" autocomplete="off" placeholder="0"></span></label>
          </fieldset>` : ""}
          <a class="btn btn-dark" data-pay-link href="${venmo ? `https://venmo.com/${venmo}` : "#"}"${mark("pay.venmo")}>Pay with Venmo</a>
          <p class="pay-small">You'll finish paying in Venmo.</p>
          <div class="pay-scan" data-scan hidden><svg role="img" aria-label="Code to scan with your phone"><path/></svg><p><b>On a computer?</b>Scan this with your phone to pay.</p></div>
        </div>
      </div>
      <div class="price-note is-plain" data-unbooked data-reveal>${el("h2", "pay.note.title")}${el("p", "pay.note.text")}</div>
    </section>` : ""),
    };

    const page = (id) => {
      const p = PAGES.find((x) => x.id === id);
      const title = esc(plain(c[id].tab));
      const description = esc(plain(id === "home" ? c.home.intro : `${c[id].heading}. ${c[id].intro}`));
      const url = SITE_URL + (p.href === "/" ? "/" : p.href);
      return `<!DOCTYPE html>
<html lang="en"${opts.preview ? ' class="is-preview"' : ""}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${opts.preview ? '\n  <base href="/">' : ""}
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta name="color-scheme" content="only light">
  <meta name="theme-color" content="#ffc93c">
  <meta name="cm-version" content="${esc(c.updated)}">
  ${p.unlisted ? '<meta name="robots" content="noindex">\n  ' : ""}<link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(c.site.name)}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE_URL}/${esc(c.about.photo)}">
  <link rel="icon" type="image/png" sizes="32x32" href="/cat-tab-32.png">
  <link rel="icon" type="image/png" sizes="96x96" href="/cat-tab-96.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/cat-icon-180.png">
  <link rel="manifest" href="site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gabarito:wght@500..900&family=Onest:wght@400..700&display=swap">
  <link rel="stylesheet" href="assets/site.css">
  <script src="assets/numbers.js" defer></script>
  <script src="assets/reviews.js" defer></script>
  <script src="assets/play.js" defer></script>${id === "pay" ? '\n  <script src="assets/qr.js" defer></script>' : ""}
  <script src="assets/site.js" defer></script>
</head>
<body data-page="${id}">
  <a class="skip-link" href="#main">Skip to content</a>
  ${header(p)}
  <main id="main">
    ${id === "home" ? "" : band(p)}
    ${main[id]()}
  </main>
  ${footer(p)}
  <div class="toast" data-toast role="status" aria-live="polite"></div>
</body>
</html>
`;
    };

    return { page, text, all: () => Object.fromEntries(PAGES.map((p) => [p.file, page(p.id)])) };
  }

  globalThis.CMRender = { PAGES, PAY, create, plain, venmoName, visitPrice, tipChoices };
})();
