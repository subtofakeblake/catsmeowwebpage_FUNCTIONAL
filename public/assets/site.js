(() => {
  "use strict";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const root = document.documentElement;
  const isPreview = root.classList.contains("is-preview");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const Play = globalThis.CMPlay;
  const SVGNS = "http://www.w3.org/2000/svg";
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const make = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  /* ---------- Ages, years and the © year ---------- */
  let ages = {};
  const showAges = () => $$("[data-age]").forEach((n) => { n.textContent = ages[n.dataset.age] ?? n.textContent; });
  const updateNumbers = () => {
    const N = globalThis.CMNumbers;
    $$("[data-years]").forEach((n) => { n.textContent = N.years(n.dataset.years); });
    $$("[data-year]").forEach((n) => { n.textContent = N.year(); });
    showAges();
    // The page already carries the ages from the last publish, so if this fails nothing looks broken.
    if ($("[data-age]")) fetch("/api/ages").then((r) => r.json()).then((now) => { ages = now; showAges(); }).catch(() => {});
  };

  let toastTimer;
  const toast = (msg) => {
    const t = $("[data-toast]");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), 3400);
  };

  /* ---------- Visit counter (no cookies, nothing personal) ---------- */
  let arrived = true; // only the first page of a visit says which site the visitor came from
  const count = (type) => {
    try {
      if (isPreview || !/(^|\.)catsmeowhighlands\.com$/.test(location.hostname) || localStorage.getItem("cm-owner") === "1") return;
      let from = "";
      try { const r = new URL(document.referrer); if (arrived && r.hostname !== location.hostname) from = r.hostname; } catch {}
      arrived = false;
      navigator.sendBeacon("/api/hit", JSON.stringify({ type, page: document.body.dataset.page, from, small: innerWidth < 760 }));
    } catch {}
  };

  /* ---------- Smooth wheel scrolling ---------- */
  const setupScroll = () => {
    const on = () => !still.matches && !isPreview;
    const sync = () => root.classList.toggle("has-smooth", on());
    sync();
    still.addEventListener("change", sync);
    let cur = 0, target = 0, wrote = 0, raf = 0, last = 0;
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
    const tick = (now) => {
      raf = 0;
      if (Math.abs(scrollY - wrote) > 2) return stop();
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      cur += (target - cur) * (1 - Math.exp(-dt * 8.5));
      const done = Math.abs(target - cur) < 0.35;
      if (done) cur = target;
      scrollTo(0, cur);
      wrote = scrollY;
      if (done) return stop();
      raf = requestAnimationFrame(tick);
    };
    const scrollsInside = (el, dy) => {
      for (; el && el !== document.body && el !== root; el = el.parentElement) {
        if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll|overlay/.test(getComputedStyle(el).overflowY)) continue;
        if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
      }
      return false;
    };
    addEventListener("wheel", (e) => {
      if (!on() || e.defaultPrevented || e.ctrlKey || e.metaKey || root.style.overflow === "hidden" || $("dialog[open]")) return;
      let dy = e.deltaY;
      if (!dy || Math.abs(e.deltaX) > Math.abs(dy)) return;
      if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= innerHeight;
      if (scrollsInside(e.target, dy)) return;
      e.preventDefault();
      if (!raf) { cur = target = wrote = scrollY; last = 0; raf = requestAnimationFrame(tick); }
      target = clamp(target + dy, 0, root.scrollHeight - innerHeight);
    }, { passive: false });
    addEventListener("touchstart", stop, { passive: true });
  };

  /* ---------- Navigation: a pill that flows between the links ---------- */
  const setupNav = (nav) => {
    const pill = $(".nav-pill", nav), links = $$("a", nav);
    const current = () => links.find((a) => a.getAttribute("aria-current"));
    let active = current();
    let L = 0, R = 0, vL = 0, vR = 0, tL = 0, tR = 0, lead = 0, raf = 0, last = 0;
    const paint = () => {
      const squash = Math.min(0.1, Math.abs(vL + vR) / 24000);
      pill.style.width = `${Math.max(0, R - L).toFixed(2)}px`;
      pill.style.transform = `translate3d(${L.toFixed(2)}px,0,0) scale(1,${(1 - squash).toFixed(4)})`;
    };
    const frame = (now) => {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      const kL = lead < 0 ? 560 : 190, kR = lead > 0 ? 560 : 190;
      const cL = 1.48 * Math.sqrt(kL), cR = 1.48 * Math.sqrt(kR);
      const steps = Math.ceil(dt * 240), h = dt / steps;
      for (let s = 0; s < steps; s++) {
        vL += (kL * (tL - L) - cL * vL) * h; L += vL * h;
        vR += (kR * (tR - R) - cR * vR) * h; R += vR * h;
      }
      if (Math.abs(tL - L) + Math.abs(tR - R) < 0.05 && Math.abs(vL) + Math.abs(vR) < 2) {
        L = tL; R = tR; vL = vR = 0; raf = 0; last = 0;
        return paint();
      }
      paint();
      raf = requestAnimationFrame(frame);
    };
    const move = (link, animate = true) => {
      if (!link) return pill.classList.remove("is-on");
      const l = link.offsetLeft, r = l + link.offsetWidth;
      if (!animate || !pill.classList.contains("is-on") || still.matches) {
        cancelAnimationFrame(raf); raf = 0; last = 0;
        L = tL = l; R = tR = r; vL = vR = 0;
        paint();
      } else {
        lead = Math.sign(l + r - tL - tR);
        tL = l; tR = r;
        if (!raf) raf = requestAnimationFrame(frame);
      }
      pill.classList.add("is-on");
    };
    move(active, false);
    links.forEach((a) => {
      a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") move(a); });
      a.addEventListener("focus", () => { if (a.matches(":focus-visible")) move(a); });
    });
    nav.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") move(active); });
    nav.addEventListener("focusout", () => move(active));
    document.addEventListener("cm:page", () => { active = current(); move(active); });
    addEventListener("pageshow", (e) => { if (e.persisted) move(active, false); });
    addEventListener("resize", () => move(active, false));
    document.fonts?.ready.then(() => move(active, false));
  };

  /* ---------- Header: steps aside while you read down, comes back when you scroll up ---------- */
  const setupHeader = () => {
    const header = $("[data-header]");
    let last = scrollY, turned = scrollY, down = false;
    addEventListener("scroll", () => {
      const y = scrollY, nowDown = y > last;
      if (y === last) return;
      if (nowDown !== down) { down = nowDown; turned = last; }
      last = y;
      if (y < 140) header.classList.remove("is-away");
      else if (down && y - turned > 50) header.classList.add("is-away");
      else if (!down && turned - y > 30) header.classList.remove("is-away");
    }, { passive: true });
    header.addEventListener("focusin", () => header.classList.remove("is-away"));
  };

  const setupGlass = () => {
    const glass = $$("[data-glass]");
    if (finePointer.matches) glass.forEach((el) => el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${(e.clientX - r.left).toFixed(1)}px`);
      el.style.setProperty("--gy", `${(e.clientY - r.top).toFixed(1)}px`);
    }, { passive: true }));
    // Chrome can bend what is behind the glass. Safari and Firefox keep the frosted version from the stylesheet.
    if (!navigator.userAgentData || !CSS.supports("backdrop-filter", "url(#a) blur(1px)")) return;
    const node = (tag, attrs, parent) => {
      const n = document.createElementNS(SVGNS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      parent?.appendChild(n);
      return n;
    };
    const defs = node("svg", { width: 0, height: 0, "aria-hidden": "true" });
    defs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
    document.body.appendChild(defs);
    const lensMap = (w, h, radius, bevel) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d"), img = ctx.createImageData(w, h), px = img.data;
      const hw = w / 2, hh = h / 2;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - hw, dy = y + 0.5 - hh;
        const qx = Math.abs(dx) - (hw - radius), qy = Math.abs(dy) - (hh - radius);
        let edge, nx = 0, ny = 0;
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(qx, qy);
          edge = radius - len; nx = (qx / len) * Math.sign(dx); ny = (qy / len) * Math.sign(dy);
        } else if (qx > qy) { edge = radius - qx; nx = Math.sign(dx); } else { edge = radius - qy; ny = Math.sign(dy); }
        const t = clamp(1 - edge / bevel, 0, 1), m = t * t * t * (3 - 2 * t), i = (y * w + x) * 4;
        px[i] = 128 - nx * m * 127; px[i + 1] = 128 - ny * m * 127; px[i + 2] = 128; px[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return c.toDataURL();
    };
    glass.forEach((el, n) => {
      const id = `lens-${n}`;
      const filter = node("filter", { id, x: 0, y: 0, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" }, defs);
      const map = node("feImage", { x: 0, y: 0, result: "map", preserveAspectRatio: "none" }, filter);
      node("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: 24, xChannelSelector: "R", yChannelSelector: "G" }, filter);
      let size = "";
      new ResizeObserver(() => {
        const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
        if (!w || !h || size === `${w}x${h}`) return;
        size = `${w}x${h}`;
        [filter, map].forEach((x) => { x.setAttribute("width", w); x.setAttribute("height", h); });
        const radius = Math.min(h, w) / 2;
        map.setAttribute("href", lensMap(w, h, radius, Math.min(radius * 0.9, 22)));
        el.style.setProperty("--lens", `url(#${id})`);
        el.classList.add("has-lens");
      }).observe(el);
    });
  };

  /* ---------- Reviews ---------- */
  const { config: FIREBASE, load: loadReviews, forget: forgetReviews, sentOn, day, nice, when, same, shortName } = globalThis.CMReviews;

  const stars = (n) => {
    const wrap = make("div", "stars");
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", `${n} out of 5 stars`);
    for (let i = 1; i <= 5; i++) {
      const s = document.createElementNS(SVGNS, "svg");
      s.setAttribute("viewBox", "0 0 24 24");
      if (i > n) s.setAttribute("class", "off");
      const p = document.createElementNS(SVGNS, "path");
      p.setAttribute("d", "M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z");
      s.appendChild(p);
      wrap.appendChild(s);
    }
    return wrap;
  };

  const SORTS = {
    latest: (a, b) => b.at - a.at,
    oldest: (a, b) => a.at - b.at,
    highest: (a, b) => b.rating - a.rating,
    lowest: (a, b) => a.rating - b.rating,
  };
  const showReviews = async () => {
    const list = $("[data-reviews]");
    if (!list) return;
    const avg = $("[data-average]");
    try {
      const hidden = new Set(list.dataset.hidden.split(",").filter(Boolean));
      const dates = JSON.parse(list.dataset.dates || "{}");
      const all = (await loadReviews()).filter((r) => !hidden.has(r.id)).map((r) => ({ ...r, at: when(r, dates), day: day(r, dates) }));
      const shown = [...all].sort(SORTS[$("[data-sort]")?.value || "latest"]).slice(0, Number(list.dataset.limit) || undefined);
      // Reviews are typed by visitors, so they only ever go in as text, never as HTML.
      list.replaceChildren(...shown.map((r, i) => {
        const card = make("article", "review");
        card.style.setProperty("--d", i);
        const from = make("footer");
        from.append(make("span", "", r.author));
        if (r.day) { const t = make("time", "", nice(r.day)); t.dateTime = r.day; from.append(t); }
        card.append(stars(r.rating), make("p", "", `“${r.text}”`), from);
        if (isPreview) card.dataset.c = `reviews.dates.${r.id}`; // clicking it in the editor opens its date
        return card;
      }));
      if (!shown.length) list.append(make("p", "reviews-note", "No reviews yet."));
      if (avg) {
        avg.replaceChildren();
        if (all.length) {
          const mean = all.reduce((s, r) => s + r.rating, 0) / all.length;
          avg.append("Average Rating:", make("b", "", mean.toFixed(1)), stars(Math.round(mean)));
        }
      }
    } catch {
      list.replaceChildren(make("p", "reviews-note", "Reviews couldn't load. Please refresh the page to try again."));
    }
    list.setAttribute("aria-busy", "false");
  };

  // Reviews people left on Google that aren't on our site yet. Asked for once per visit, and never saved.
  let googleReviews = null;
  const showGoogle = async () => {
    const box = $("[data-google]");
    if (!box || isPreview) return;
    googleReviews ||= fetch("/api/google").then((res) => (res.ok ? res.json() : { reviews: [] })).catch(() => ({ reviews: [] }));
    const [{ reviews }, ours] = await Promise.all([googleReviews, loadReviews().catch(() => [])]);
    const more = reviews.filter((r) => !ours.some((o) => same(o, r))).sort((a, b) => b.at - a.at);
    const link = (href, words, cls = "") => Object.assign(make(href ? "a" : "span", cls, words), href && { href, target: "_blank", rel: "noopener" });
    $("[data-google-list]", box).replaceChildren(...more.map((r, i) => {
      const card = make("article", "review"), from = make("footer"), who = link(r.profile, "", "review-who");
      card.style.setProperty("--d", i);
      if (r.photo) { const face = Object.assign(new Image(36, 36), { alt: "", referrerPolicy: "no-referrer", onerror: () => face.remove(), src: r.photo }); who.append(face); }
      who.append(make("span", "", r.author));
      from.append(who);
      if (r.at) { const t = make("time", "", nice(sentOn(r))); t.dateTime = sentOn(r); from.append(t); }
      card.append(stars(r.rating), ...(r.text ? [make("p", "", `“${r.text}”`)] : []), from);
      if (r.link) card.append(link(r.link, "See it on Google Maps", "review-link"));
      return card;
    }));
    box.hidden = !more.length;
  };

  // Posting uses Firebase's own library, the same way the old site did. It only downloads when the form opens.
  let firebasePromise = null;
  const firebase = () => (firebasePromise ||= (async () => {
    const base = "https://www.gstatic.com/firebasejs/10.11.0";
    const [app, store] = await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-firestore.js`)]);
    const db = store.getFirestore(app.initializeApp(FIREBASE));
    return (review) => store.addDoc(store.collection(db, "reviews"), { ...review, createdAt: store.serverTimestamp() });
  })().catch((e) => { firebasePromise = null; throw e; }));

  const setupReviewForm = () => {
    const dialog = $("[data-review-dialog]"), form = $("[data-review-form]");
    if (!dialog) return;
    const error = $("[data-form-error]", form), submit = $("[type=submit]", form);
    $("[data-add-review]").addEventListener("click", () => {
      if (isPreview) return;
      dialog.showModal();
      firebase().catch(() => {});
    });
    $("[data-close]", dialog).addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    $("[data-sort]").addEventListener("change", showReviews);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const review = { author: shortName(String(data.get("author") || "")), rating: Number(data.get("rating")), text: String(data.get("text") || "").trim() };
      error.hidden = !!(review.author && review.rating && review.text);
      if (!error.hidden) { error.textContent = "Please add your name, a star rating and your review."; return; }
      submit.setAttribute("aria-busy", "true");
      try {
        await (await firebase())(review);
        count("review");
        form.reset();
        dialog.close();
        toast("Thanks for your review!");
        forgetReviews();
        showReviews();
      } catch {
        error.textContent = "Your review didn't send. Please check your connection and try again.";
        error.hidden = false;
      }
      submit.removeAttribute("aria-busy");
    });
  };

  /* ---------- Contact form ---------- */
  const setupContact = () => {
    const form = $("[data-contact-form]");
    if (!form) return;
    form.noValidate = true;
    const error = $("[data-form-error]", form), submit = $("[type=submit]", form);
    form.addEventListener("input", (e) => e.target.closest(".field")?.classList.remove("is-bad"));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (isPreview) return;
      const bad = $$("input, textarea", form).filter((f) => { const no = !f.value.trim() || !f.checkValidity(); f.closest(".field").classList.toggle("is-bad", no); return no; });
      error.hidden = !bad.length;
      if (bad.length) {
        error.textContent = bad.length === 1 && bad[0].type === "email" && bad[0].value.trim() ? "That email address doesn't look right." : "Please fill in every box.";
        bad[0].focus();
        return;
      }
      submit.setAttribute("aria-busy", "true");
      try {
        const res = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error();
      } catch {
        error.textContent = "Your message didn't send. Please check your connection and try again.";
        error.hidden = false;
        submit.removeAttribute("aria-busy");
        return;
      }
      // It's sent, so nothing after this may say it wasn't.
      const done = $("[data-form-done]");
      form.replaceWith(done);
      done.hidden = false;
      done.focus({ preventScroll: true });
      count("message");
      Play.purr();
    });
  };

  /* ---------- Speech bubble: grows and shrinks to fit each line. Petting the cat brings up the next one. ---------- */
  let bubbleTimer, nextLine = () => {};
  const setupBubble = () => {
    clearInterval(bubbleTimer);
    const box = $("[data-bubble]"), lines = $$("p", box || document.createElement("i"));
    if (!lines.length) return;
    let i = 0;
    const fit = () => {
      box.style.setProperty("--bw", `${lines[i].offsetWidth}px`);
      box.style.setProperty("--bh", `${lines[i].offsetHeight}px`);
    };
    nextLine = () => {
      lines[i].classList.remove("is-on");
      i = (i + 1) % lines.length;
      lines[i].classList.add("is-on");
      fit();
    };
    const again = () => { clearInterval(bubbleTimer); if (lines.length > 1) bubbleTimer = setInterval(() => { if (!document.hidden) nextLine(); }, 4600); };
    again();
    fit();
    box.onclick = () => { if (!isPreview && !Play.calm.matches) { nextLine(); again(); } };
    document.fonts?.ready.then(fit);
    new ResizeObserver(fit).observe(box.parentElement);
  };
  document.addEventListener("cm:pet", (e) => { if ($("[data-bubble]")?.parentElement.contains(e.detail)) nextLine(); });

  /* ---------- Services: tap a tab or swipe the list. The yellow pill follows your finger. ---------- */
  const setupTabs = () => {
    const box = $("[data-tabs]");
    if (!box) return;
    const tabs = $$("[role=tab]", box), panels = $$("[role=tabpanel]", box), bar = $(".segmented", box), row = $(".panels", box);
    let now = Math.max(0, tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
    const mix = (list, at, get) => { const a = Math.floor(at), b = Math.min(list.length - 1, a + 1); return get(list[a]) + (get(list[b]) - get(list[a])) * (at - a); };
    const mark = (i) => tabs.forEach((t, n) => { t.setAttribute("aria-selected", String(n === i)); t.tabIndex = n === i ? 0 : -1; });
    const follow = () => {
      const at = clamp(row.scrollLeft / (row.clientWidth || 1), 0, tabs.length - 1);
      bar.style.setProperty("--sx", `${mix(tabs, at, (t) => t.offsetLeft)}px`);
      bar.style.setProperty("--sw", `${mix(tabs, at, (t) => t.offsetWidth)}px`);
      row.style.setProperty("--ph", `${mix(panels, at, (p) => p.scrollHeight)}px`);
      if (Math.round(at) !== now) { now = Math.round(at); mark(now); }
    };
    const pick = (i, focus) => {
      if (focus) tabs[i].focus({ preventScroll: true });
      row.scrollTo({ left: i * row.clientWidth, behavior: still.matches || isPreview ? "instant" : "smooth" });
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => pick(i));
      t.addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (step) { e.preventDefault(); pick((i + step + tabs.length) % tabs.length, true); }
      });
    });
    row.addEventListener("scroll", follow, { passive: true });
    // Puts the open tab back in place when the page changes width, for example when a tablet is turned.
    let wide = -1;
    const sizes = new ResizeObserver(() => { if (row.clientWidth !== wide) { wide = row.clientWidth; row.scrollLeft = now * wide; } follow(); });
    sizes.observe(bar);
    sizes.observe(row);
  };

  /* ---------- A booking, for the client's own page and for paying once the visits are done ---------- */
  const getBooking = async (id) => { // null means it didn't load
    try {
      const res = await fetch("/api/booking", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }), signal: AbortSignal.timeout(15000) }), b = await res.json();
      return b.error === "gone" || (res.ok && b.days) ? b : null;
    } catch { return null; }
  };
  const GONE = "This link doesn't work anymore. Contact us and we'll send you a new one.";
  // This device remembers which pictures, videos and incidents it has shown.
  const looked = {};
  const seenOn = (id) => { try { return JSON.parse(localStorage.getItem(`cm-seen-${id}`)) || []; } catch { return looked[id] || []; } };
  const seenKey = (x) => CMNumbers.incidents.key(x);
  const feeWords = (i) => `${CMNumbers.money(i.fee)}${i.left ? "" : ", paid"}`;
  const incidentCount = (list) => `${list.length} new incident${list.length === 1 ? "" : "s"}`;
  const owedFees = (b) => b.incidents.reduce((n, i) => n + (i.left || 0), 0);
  let brought = null; // the booking that sent someone to the Pay page, so it's there right away
  let checkBooking = null, moveTo = (url) => location.replace(url); // setupPages has a smoother way
  // An open booking checks for changes every 10 seconds, so what we add in Admin shows up by itself.
  // It rests while the page isn't on screen, and slows to once a minute if nobody has touched it for 10 minutes.
  let used = performance.now(), ticks = 0, asking = false;
  const idle = () => performance.now() - used > 6e5;
  const lookAgain = async (back) => {
    if (document.hidden || asking || !checkBooking) return;
    asking = true;
    try { await checkBooking(back); } finally { asking = false; }
  };
  setInterval(() => { if (!idle() || ++ticks % 6 === 0) lookAgain(); }, 1e4);
  document.addEventListener("visibilitychange", () => { used = performance.now(); lookAgain(true); });
  for (const type of ["pointermove", "pointerdown", "keydown", "scroll"]) addEventListener(type, () => { const was = idle(); used = performance.now(); if (was) lookAgain(); }, { passive: true });
  // What we added since this page last looked, in a few words.
  const whatsNew = (old, b) => {
    const today = CMNumbers.trips.today(), marks = (x) => x.days.find(([d]) => d === today)?.[2].filter(Boolean) || [];
    const added = (key) => b[key].filter((x) => !old[key].some((y) => seenKey(y) === seenKey(x)));
    const visits = marks(b), last = Math.max(0, ...visits.map((m) => Date.parse(m) || 0)), media = added("media"), incidents = added("incidents");
    return [
      visits.length > marks(old).length && (Date.now() - last < 6e5 ? "We just visited!" : "We visited today!"),
      media.length && `${CMNumbers.media.count(media, "new ")}.`,
      incidents.length && `${incidentCount(incidents)}.`,
    ].filter(Boolean).join(" ");
  };
  // Chrome keeps what you're looking at in place when something is added above it. Where that's missing, this does it.
  const keepPlace = (change) => {
    if (CSS.supports("overflow-anchor", "auto") || scrollY < 1) return change();
    const spots = [];
    for (let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); el && el !== document.body; el = el.parentElement) spots.push([el, el.getBoundingClientRect().top]);
    change();
    const [el, y] = spots.find(([el]) => el.isConnected) || [];
    if (el) scrollBy({ top: el.getBoundingClientRect().top - y, behavior: "instant" });
  };

  /* ---------- Pay page: the total follows the number of visits, and Venmo opens with it filled in ---------- */
  let followLink = null, wake = null, payFor = null;
  addEventListener("pageshow", (e) => { if (e.persisted) wake?.(); }); // back from Stripe with the Back button
  addEventListener("hashchange", () => followLink?.());
  const setupPay = () => {
    const pay = $("[data-pay]"), onVisits = document.body.dataset.page === "visits"; // on a booking's page the number of visits is already set
    followLink = payFor = checkBooking = null;
    if (!pay) return;
    // Stripe sends people back here: /pay?paid when it's done, /pay?back if they changed their mind. The pretend checkout uses /pay?paid-test.
    const kept = "cm-pay";
    if (/^\?paid(-test)?$/.test(location.search)) {
      sessionStorage.removeItem(kept);
      $("#main h1").textContent = "Thank You!";
      $(".band .lede").textContent = location.search === "?paid" ? "Your payment has been sent." : "This was only a test, so no money was sent.";
      pay.closest(".section").hidden = true;
      $("[data-paid]").hidden = false;
      return;
    }
    if (location.search === "?back") {
      const from = sessionStorage.getItem(kept) || "/pay";
      if (from.startsWith("/visits")) return location.replace(from);
      history.replaceState(history.state, "", from);
    }
    const { venmo } = pay.dataset, inCents = (rate) => Math.round(CMNumbers.rates.price(rate, pay.dataset.price) * 100); // in cents, so every total is exact
    let rate = 0, price = inCents(rate), fees = 0; // some clients have a rate of their own, or owe us for something like a vet bill
    const box = $("[data-visits]", pay), go = $("[data-pay-link]", pay), card = $("[data-pay-card]", pay), oops = $("[data-oops]", pay), scan = $("[data-scan]", pay), hold = $(".tag-hold", pay), total = $("[data-total]", pay), feeLine = $("[data-fee-line]", pay);
    const [bookedPart, choosePart, unbooked] = ["[data-booked]", "[data-choose]", "[data-unbooked]"].map((q) => $(q));
    const title = $("#main h1"), lede = $(".band .lede"), usual = [title.textContent, lede.textContent], help = $("[data-help]");
    let saved = "", had = ""; // the booking this link is for, and how it looked last time
    let order = null, spot = ""; // what the card button sends, and the address that brings this same choice back
    let most = 99, trip = null, visits = 1, drawn = false;
    const amount = (cents) => (cents / 100).toFixed(cents % 100 ? 2 : 0);
    const draw = () => {
      const sum = visits * price + fees, words = `${visits} visit${visits === 1 ? "" : "s"}`;
      total.textContent = `$${amount(sum)}`;
      total.style.setProperty("--fit", Math.min(1, 4.6 / total.textContent.replace(".", "").length).toFixed(3)); // long totals get smaller to stay on the tag
      feeLine.hidden = !fees || !visits;
      feeLine.textContent = `+ ${CMNumbers.money(fees)} in fees`;
      $("[data-count]", pay).textContent = !visits ? "in fees" : onVisits && rate ? `${words} at $${amount(price)} each` : words;
      order = { visits, ...(rate && { rate }), ...(fees && { fees }) };
      spot = onVisits ? `/visits${location.search && "?see"}${location.hash}` : `/pay#${saved ? `for-${saved}` : trip ? CMNumbers.booking.write(trip) : visits}`;
      if (go) $("[data-pay-words]", go).textContent = `Pay $${amount(sum)} with Venmo`;
      if (card) $("[data-card-words]", card).textContent = `Pay $${amount(sum)} by card`;
      // "Private" keeps it out of Venmo's public feed, so nobody can see that a house is empty.
      if (venmo) go.href = `https://venmo.com/${venmo}?${new URLSearchParams({ txn: "pay", amount: (sum / 100).toFixed(2), note: CMNumbers.paying(visits, fees), audience: "private" })}`;
      $$("[data-step]", pay).forEach((b) => { b.disabled = Number(b.dataset.step) < 0 ? visits === 1 : visits === most; });
      const codeFor = (path) => globalThis.CMQR?.(`https://catsmeowhighlands.com${path}`);
      const code = codeFor(spot) || (trip && codeFor(`/pay#${CMNumbers.booking.write({ ...trip, name: "" })}`)); // a long name doesn't fit in the scan code
      if (code) {
        $("svg", scan).setAttribute("viewBox", `0 0 ${code.size} ${code.size}`);
        $("path", scan).setAttribute("d", code.path);
      }
      scan.hidden = !code;
      if (drawn && hold) Play.swingIn(hold);
      drawn = true;
    };
    const rest = () => card?.removeAttribute("aria-busy");
    card?.addEventListener("click", async () => {
      if (isPreview || card.getAttribute("aria-busy")) return;
      if (pay.dataset.cards === "test") {
        sessionStorage.setItem(kept, spot);
        sessionStorage.setItem("cm-test", JSON.stringify({ ...order, price }));
        location.href = "/test-checkout";
        return;
      }
      card.setAttribute("aria-busy", "true");
      oops.hidden = true;
      try {
        const res = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(order), signal: AbortSignal.timeout(15000) });
        const { url } = res.ok ? await res.json() : {};
        if (!url?.startsWith("https://")) throw new Error(`checkout ${res.status}`);
        sessionStorage.setItem(kept, spot); // only in this tab, so the Back button finds the same dates
        location.href = url;
      } catch { rest(); oops.hidden = false; }
    });
    wake = rest;

    const within = (n) => Math.min(most, Math.max(fees ? 0 : 1, n));
    const setVisits = (n, typing) => {
      const next = within(n);
      if (typing && next === visits) return;
      visits = next;
      if (box && !typing) box.value = visits;
      draw();
    };
    if (onVisits) payFor = (n, its, extra) => {
      const same = n === visits && its === rate && extra === fees && drawn;
      fees = extra;
      most = 999;
      rate = its;
      price = inCents(rate);
      if (!same) setVisits(n);
    };
    $$("[data-step]", pay).forEach((b) => b.addEventListener("click", () => setVisits(visits + Number(b.dataset.step))));
    box?.addEventListener("focus", () => box.select());
    box?.addEventListener("input", () => {
      box.value = box.value.replace(/\D/g, "");
      if (Number(box.value)) setVisits(Number(box.value), true);
    });
    box?.addEventListener("blur", () => { box.value = visits; });
    box?.addEventListener("keydown", (e) => {
      const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (by) { e.preventDefault(); setVisits(visits + by); }
    });

    if (onVisits) return;
    // catsmeowhighlands.com/pay#3 starts at 3 visits. Links from when we had tips end in something like t15, and that part is skipped.
    // Links made in Admin are a code with the dates too (see numbers.js), and then the number of visits is already set.
    // A booking's own page sends people to /pay#for-code once the visits are done, and everything comes from the booking.
    const follow = () => {
      const { hash } = location, simple = hash.match(/^#(\d{1,3})(?:t\d{1,5})?$/), mine = hash.match(/^#for-([0-9a-v]{16})(?:t\d{1,5})?$/);
      if (!simple && (hash.length < 2 || document.getElementById(hash.slice(1)))) return false;
      [title.textContent, lede.textContent] = usual;
      saved = mine?.[1] || "";
      had = "";
      help.hidden = true;
      seeVisits.hidden = $("[data-already]").hidden = !saved;
      seeVisits.replaceChildren();
      pay.parentElement.hidden = false;
      $("[data-paid]").hidden = true;
      pay.hidden = !!saved;
      if (saved) {
        unbooked.hidden = $("[data-lost]").hidden = true;
        lede.textContent = "Getting your visits.";
        openBooking();
        return true;
      }
      const made = simple ? null : CMNumbers.booking.read(hash);
      $("[data-lost]").hidden = !!(simple || made);
      fill(made, made?.visits ?? Number(simple?.[1] ?? 1));
      return true;
    };
    const seeVisits = make("div", "trip-news");
    lede.setAttribute("role", "status");
    lede.after(seeVisits);
    seeVisits.hidden = true;
    const openBooking = async () => {
      const id = saved, b = brought?.id === id ? brought.b : await getBooking(id);
      brought = null;
      if (id !== saved || !pay.isConnected || JSON.stringify(b) === had) return;
      if (!b?.days) {
        if (had && !b) return; // keep what's already on the page
        had = "";
        title.textContent = usual[0];
        lede.textContent = b ? GONE : "Your visits didn't load. Check your internet and try again.";
        pay.parentElement.hidden = help.hidden = false;
        pay.hidden = seeVisits.hidden = $("[data-paid]").hidden = true;
        $("a", help).hidden = !b;
        $("[data-again]", help).hidden = !!b;
        return;
      }
      const added = had && whatsNew(JSON.parse(had), b), T = CMNumbers.trips, sum = T.total(b), of = b.cats ? ` with ${b.cats}` : "", last = b.days.at(-1)[0];
      had = JSON.stringify(b);
      title.textContent = b.paid ? "Thank You!" : b.visitsPaid ? "Fees to Pay" : usual[0];
      lede.textContent = b.paid ? "Your visits are all paid."
        : b.days.every(([, , marks]) => marks.every(Boolean)) ? `Your ${sum === 1 ? "visit" : `${sum} visits`}${of} ${sum === 1 ? "is" : "are"} done. Thank you for having us!`
        : T.over(b.days) ? `Your booked dates ended on ${T.say(last)}. Thank you for having us!` : usual[1];
      const old = seenOn(id), isNew = (x) => !old.includes(seenKey(x)), link = (words, to, cls = "") => Object.assign(make("a", `btn btn-dark ${cls}`, words), { href: `/visits?see${to && `=${to}`}#${id}` });
      const incidents = b.incidents.filter(isNew), media = b.media.filter(isNew), news = [incidents.length && link(incidentCount(incidents), "incidents", "trip-alert"), media.length && link(CMNumbers.media.count(media, "new "), "pictures", "trip-new")].filter(Boolean);
      seeVisits.replaceChildren(...(news.length ? news : [link("See your visits", "")]));
      seeVisits.hidden = false;
      help.hidden = true;
      pay.hidden = false;
      pay.parentElement.hidden = !!b.paid;
      $("[data-paid]").hidden = !b.paid;
      fill(b, b.visitsPaid ? 0 : sum, owedFees(b));
      if (added) toast(added);
    };
    $("[data-again]", help).addEventListener("click", () => follow());
    checkBooking = () => had && openBooking();
    // Puts a booking, or just a number of visits, on the page.
    const fill = (made, n, extra = 0) => {
      trip = made;
      fees = extra;
      most = trip ? 999 : 99;
      rate = trip?.rate || 0;
      price = inCents(rate);
      bookedPart.hidden = !trip;
      choosePart.hidden = unbooked.hidden = !!trip;
      if (trip) {
        $("[data-for]", bookedPart).hidden = !trip.name;
        $("[data-client]", bookedPart).textContent = trip.name;
        const cats = $("[data-of]", bookedPart);
        cats.hidden = !trip.cats;
        $("dt", cats).textContent = CMNumbers.incidents.names(trip.cats).length > 1 ? "Cats" : "Cat";
        $("dd", cats).textContent = trip.cats;
        const T = CMNumbers.trips, days = T.marked(trip), odd = T.except(trip);
        $("[data-date-word]", bookedPart).textContent = days.length === 1 ? "Date" : "Dates";
        $("[data-dates]", bookedPart).textContent = days.length ? T.dates(days, trip.every) : CMNumbers.booking.dates(trip.from, trip.to, trip.every);
        const one = days.length === 1 && days[0]; // a single day says it all in one line
        $("[data-except]", bookedPart).hidden = !!one || !odd.length;
        $("[data-except] dd", bookedPart).replaceChildren(...odd.map((words) => make("span", "", words)));
        $("[data-per-day]", bookedPart).textContent = one ? `${one[1]} visit${one[1] === 1 ? "" : "s"}${one[3] ? `, ${T.half[one[3]]}` : ""}` : `${trip.each} visit${trip.each === 1 ? "" : "s"}`;
        $("[data-in-all]", bookedPart).textContent = trip.visits ?? T.total(trip);
        $("[data-in-all]", bookedPart).nextSibling.data = ` at $${amount(price)} each${trip.visitsPaid ? ", paid" : ""}`;
        const cost = $("[data-fees]", bookedPart), extras = CMNumbers.incidents.sort(trip.incidents || []).filter((i) => i.fee).reverse();
        cost.hidden = !extras.length;
        $("dt", cost).textContent = extras.length === 1 ? "Fee" : "Fees";
        $("dd", cost).replaceChildren(...extras.map((i) => {
          const one = make("span", "fee", feeWords(i));
          one.append(make("small", "", CMNumbers.incidents.say(i)));
          return one;
        }));
      }
      setVisits(n);
    };
    if (!follow()) setVisits(1);
    followLink = follow;
  };

  /* ---------- A client's own page: /visits#code. We make it in Admin, and it fills in as we visit. ---------- */
  const setupVisits = () => {
    const box = $("[data-trip]"), T = CMNumbers.trips;
    if (!box) return;
    const title = $("#main h1"), lede = $(".band .lede"), card = $("[data-booking]", box), help = $("[data-help]", box), list = $("[data-days]", box), more = $("[data-more]", box), note = $("[data-note]", box), again = $("[data-again]", box);
    const payBox = $("[data-trip-pay]"), paw = $("svg", list), empty = lede.textContent;
    let shown = null, drew = "", all = false, leaving = 0;
    lede.setAttribute("role", "status");
    list.replaceChildren();
    const part = (half) => (half ? ` ${T.half[half]}` : "");
    const near = ([date, , , half]) => (T.until(date) === 1 ? `tomorrow${part(half)}` : `on ${T.say(date, { weekday: "long" })}${part(half)}, ${T.say(date, { month: "long", day: "numeric" })}`);
    const visits = (n) => `${n} visit${n === 1 ? "" : "s"}`;
    const times = (marks) => marks.filter((m) => typeof m === "string").map(T.time).join(" and ");
    // What's going on right now, in a sentence.
    const status = ({ cats, days }) => {
      const now = T.today(), who = cats ? ` ${cats}` : "", first = days[0][0], wait = T.until(first), next = days.find(([d]) => d > now), day = days.find(([d]) => d === now);
      if (wait > 0) return `We start visiting${who} ${near(days[0])}${wait === 1 ? `, ${T.say(first)}` : `. That's in ${wait} days`}.`;
      if (T.until(days.at(-1)[0]) < 0) return `Your booked dates ended on ${T.say(days.at(-1)[0])}. Thank you for having us!`;
      if (!day) return `No visit today. Our next one is ${near(next)}.`;
      const done = day[2].filter(Boolean), left = day[1] - done.length, at = times(done);
      if (!done.length) return `We're visiting${who} ${day[3] ? `today, in the${part(day[3])}` : day[1] === 1 ? "today" : day[1] === 2 ? "twice today" : `${day[1]} times today`}.`;
      return `We visited${who} today${at ? ` at ${at}` : ""}. ${left ? `${left} more to go today.` : next ? `Our next visit is ${near(next)}.` : "That was the last visit."}`;
    };
    const row = ([date, n, marks, half], now) => {
      const done = marks.filter(Boolean).length, at = times(marks), today = date === now, li = make("li", `${done === n ? "is-done" : ""}${today ? " is-today" : ""}`), words = make("div"), paws = make("span", "paws");
      const said = done ? `Visited${at ? ` at ${at}` : ""}${done < n && date >= now ? `, ${n - done} more today` : ""}` : date < now ? "Not marked yet" : today ? `Today, ${half ? `in the${part(half)}` : visits(n)}` : half ? `${half === "am" ? "Morning" : "Afternoon"} visit` : visits(n);
      words.append(make("b", "", T.say(date, { weekday: "short", month: "short", day: "numeric" })), make("span", "", said));
      marks.forEach((m, i) => {
        const p = paw.cloneNode(true), was = shown?.days.find(([d]) => d === date)?.[2][i];
        if (m) p.classList.add("is-on");
        if (m && shown && !was) p.classList.add("is-new");
        paws.append(p);
      });
      li.append(words, paws);
      return li;
    };
    // Once the visits are done, this link opens the Pay page. "?see" is the way back here from there.
    const toPay = (b) => {
      const pay = payBox && $("[data-pay]", payBox); // not there while paying is turned off
      return pay && !b.paid && !isPreview && !location.search.startsWith("?see") && T.over(b.days) && !viewer.open;
    };
    const goPay = (b) => {
      brought = { id: location.hash.slice(1), b };
      moveTo(`/pay#for-${brought.id}`);
    };
    // Someone who's watching sees the last visit get marked first.
    const leaveSoon = () => {
      if (!leaving && toPay(shown)) leaving = setTimeout(() => { leaving = 0; if (box.isConnected && shown && toPay(shown)) goPay(shown); }, 4e3);
    };
    const draw = (b) => {
      if (!shown && toPay(b)) return goPay(b);
      const now = T.today(), { days } = b, sum = days.reduce((n, d) => n + d[1], 0), done = days.reduce((n, d) => n + d[2].filter(Boolean).length, 0), wait = T.until(days[0][0]);
      title.textContent = b.name ? `Hi, ${b.name}!` : "Your Visits";
      const said = status(b);
      if (lede.textContent !== said) lede.textContent = said;
      const [big, small] = wait > 0 ? [`${wait}`, wait === 1 ? "day to go" : "days to go"] : wait === 0 && !done ? ["Today", "first visit"] : [`${done} of ${sum}`, "visits done"];
      const tag = $("[data-big]", card), before = tag.textContent;
      tag.textContent = big;
      tag.style.setProperty("--fit", Math.min(1, 4.4 / big.length).toFixed(3));
      $("[data-small]", card).textContent = small;
      $("[data-cats]", card).textContent = b.cats || "Your dates";
      $("[data-when]", card).textContent = `${T.dates(days, b.every)}, ${visits(sum)}`;
      // A long booking shows the days around today, with a button for the rest.
      const from = Math.max(0, Math.min(days.length - 7, days.findIndex(([d]) => d >= now) < 0 ? days.length : days.findIndex(([d]) => d >= now) - 2)), cut = days.length > 10 && !all;
      list.replaceChildren(...(cut ? days.slice(from, from + 7) : days).map((d) => row(d, now)));
      more.hidden = !cut;
      more.textContent = `Show all ${days.length} days`;
      note.hidden = !b.note;
      $("p", note).textContent = b.note;
      card.hidden = false;
      help.hidden = true;
      if (payBox) {
        const pay = $("[data-pay]", payBox); // not there while paying is turned off
        payBox.hidden = !pay && !b.paid;
        if (pay) pay.hidden = b.paid;
        $("[data-paid]", payBox).hidden = !b.paid;
        if (pay) $("h2", pay).textContent = b.visitsPaid ? "Fees to pay" : "Pay for your visits";
        if (!b.paid) payFor?.(b.visitsPaid ? 0 : sum, b.rate || 0, owedFees(b));
      }
      drawIncidents(b.incidents || []);
      drawShots(b.media || []);
      if (shown && before !== big) Play.swingIn($(".tag-hold", card));
      const added = shown && whatsNew(shown, b), to = !shown && { "?see=incidents": told, "?see=pictures": gallery }[location.search];
      shown = b;
      if (to && !to.hidden) goTo(to)();
      if (added) toast(`${added}${toPay(b) ? " Opening your Pay page." : ""}`);
      leaveSoon();
    };
    // Pictures and videos, newest first. The top says how many are new on this device.
    const M = CMNumbers.media, gallery = $("[data-media]"), shots = $("[data-shots]", gallery), moreShots = $("[data-shots-more]", gallery), viewer = $("[data-viewer]", gallery), stage = $("[data-stage]", viewer);
    const news = make("div", "trip-news"), alert = make("button", "btn btn-dark trip-alert"), newest = make("button", "btn btn-dark trip-new"), told = $("[data-incidents]", card);
    news.append(alert, newest);
    lede.after(news);
    let media = [], allShots = false, open = -1;
    newest.type = alert.type = "button";
    news.hidden = newest.hidden = alert.hidden = true;
    const mine = () => location.hash.slice(1), seen = () => seenOn(mine());
    const saveSeen = (list) => { looked[mine()] = [...new Set([...seen(), ...list.map(seenKey)])]; try { localStorage.setItem(`cm-seen-${mine()}`, JSON.stringify(looked[mine()])); } catch {} };
    // Something counts as seen once most of it, or half a screen of it, has been in view for a moment.
    const whenSeen = (el, list) => {
      let wait;
      new IntersectionObserver(([e]) => { clearTimeout(wait); if (e.isIntersecting && (e.intersectionRatio >= 0.6 || e.intersectionRect.height > innerHeight / 2) && list().length) wait = setTimeout(() => saveSeen(list()), 900); }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] }).observe(el);
    };
    let happened = [];
    const drawIncidents = (list) => {
      happened = CMNumbers.incidents.sort(list);
      const old = seen(), fresh = happened.filter((i) => !old.includes(seenKey(i)));
      told.hidden = !happened.length;
      alert.hidden = !fresh.length;
      alert.textContent = incidentCount(fresh);
      $("ul", told).replaceChildren(...happened.map((i) => {
        const li = make("li"), says = make("p", "", CMNumbers.incidents.say(i));
        if (fresh.includes(i)) says.prepend(make("em", "", "New"), " ");
        li.append(says);
        if (i.more) li.append(make("p", "more", i.more));
        if (i.fee) li.append(make("p", "fee", `Fee: ${feeWords(i)}`));
        return li;
      }));
    };
    const goTo = (el) => () => el.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" });
    const addedOn = (m) => T.say(T.today(new Date(m.added)), { weekday: "short", month: "short", day: "numeric" });
    const nameOf = (m) => (m.kind === "video" ? "Video" : "Picture");
    const words = $("[data-viewer-words]", viewer), said = () => `${media.length > 1 ? `${open + 1} of ${media.length}, ` : ""}${addedOn(media[open])}`;
    const setTurns = () => $$("[data-turn]", viewer).forEach((b) => { b.disabled = !media[open + Number(b.dataset.turn)]; });
    const cells = new Map();
    const cellOf = (m) => {
      const li = make("li"), button = make("button", "shot"), img = make("img");
      button.type = "button";
      Object.assign(img, { alt: "", loading: "lazy", src: `/api/media/${m.id}/small` });
      button.append(img);
      if (m.kind === "video") button.append(make("i", "", m.secs ? `${Math.floor(m.secs / 60)}:${String(m.secs % 60).padStart(2, "0")}` : ""));
      button.addEventListener("click", () => show(media.findIndex((x) => x.id === m.id)));
      li.append(button, make("span", "", addedOn(m)));
      cells.set(m.id, li);
      return li;
    };
    const drawShots = (list) => {
      const watching = viewer.open && media[open], plain = watching && words.textContent === said();
      media = [...list].sort((a, b) => b.added.localeCompare(a.added));
      gallery.hidden = !media.length;
      const old = seen(), fresh = media.filter((m) => !old.includes(m.id)), few = innerWidth < 700 ? 6 : 8, cut = media.length > few && !allShots;
      newest.hidden = !fresh.length;
      newest.textContent = M.count(fresh, "new ");
      news.hidden = newest.hidden && alert.hidden;
      $("[data-media-title]", gallery).textContent = media.every((m) => m.kind === "video") ? "Videos" : media.some((m) => m.kind === "video") ? "Pictures and videos" : "Pictures";
      moreShots.hidden = !cut;
      moreShots.textContent = `Show all ${media.length}`;
      const want = (cut ? media.slice(0, few) : media).map((m) => {
        const came = shown && !cells.has(m.id), li = cells.get(m.id) || cellOf(m), button = li.firstChild, isNew = fresh.includes(m);
        li.classList.toggle("is-in", !!came);
        button.setAttribute("aria-label", `Open ${isNew ? "new " : ""}${nameOf(m).toLowerCase()} from ${addedOn(m)}`);
        $("em", button)?.remove();
        if (isNew) button.append(make("em", "", "New"));
        return li;
      });
      for (const li of [...shots.children]) if (!want.includes(li)) li.remove();
      want.forEach((li, i) => { if (shots.children[i] !== li) shots.insertBefore(li, shots.children[i] || null); });
      if (!watching) return;
      const at = media.findIndex((m) => m.id === watching.id);
      if (at < 0) return viewer.close(); // it was deleted
      open = at;
      if (plain) words.textContent = said();
      setTurns();
    };
    // Shows one of them big. A video that won't play while it loads gets loaded whole first.
    const show = (i) => {
      open = i;
      const m = media[i], src = `/api/media/${m.id}`, el = make(m.kind === "video" ? "video" : "img");
      words.textContent = said();
      setTurns();
      if (m.kind === "video") {
        Object.assign(el, { controls: true, playsInline: true, autoplay: true, poster: `${src}/small`, src });
        el.addEventListener("error", async () => {
          const pieces = [];
          try {
            for (let n = 0; n * M.PART < m.size; n++) {
              if (!el.isConnected) return;
              words.textContent = `Loading, ${Math.floor(((n * M.PART) / m.size) * 100)}%`;
              const res = await fetch(`${src}/${n}`);
              if (!res.ok) throw 0;
              pieces.push(await res.blob());
            }
            if (!el.isConnected) return;
            const url = URL.createObjectURL(new Blob(pieces, { type: "video/mp4" }));
            el.addEventListener("error", () => { if (el.isConnected) words.textContent = "This browser can't play this video. Try a newer phone or computer."; }, { once: true });
            el.dataset.url = url;
            el.src = url;
            words.textContent = said();
          } catch { if (el.isConnected) words.textContent = "The video didn't load. Check your internet and try again."; }
        }, { once: true });
      } else Object.assign(el, { alt: `Picture from ${addedOn(m)}`, src });
      clearStage();
      stage.append(el);
      if (!viewer.open) viewer.showModal();
    };
    const clearStage = () => {
      const old = stage.firstElementChild;
      if (old?.dataset.url) URL.revokeObjectURL(old.dataset.url);
      if (old?.pause) { stage.replaceChildren(); old.pause(); old.removeAttribute("src"); old.load(); }
      stage.replaceChildren();
    };
    const turn_ = (by) => { if (media[open + by]) show(open + by); };
    $$("[data-turn]", viewer).forEach((b) => b.addEventListener("click", () => turn_(Number(b.dataset.turn))));
    $("[data-viewer-close]", viewer).addEventListener("click", () => viewer.close());
    viewer.addEventListener("close", clearStage);
    viewer.addEventListener("click", (e) => { if (e.target === stage || e.target === viewer) viewer.close(); });
    viewer.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") turn_(1); if (e.key === "ArrowLeft") turn_(-1); });
    let touch = null;
    stage.addEventListener("touchstart", (e) => { touch = e.touches.length === 1 && e.target.tagName !== "VIDEO" ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
    stage.addEventListener("touchend", (e) => {
      if (!touch) return;
      const [dx, dy] = [e.changedTouches[0].clientX - touch[0], e.changedTouches[0].clientY - touch[1]];
      touch = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) turn_(dx < 0 ? 1 : -1);
    });
    newest.addEventListener("click", goTo(gallery));
    alert.addEventListener("click", goTo(told));
    moreShots.addEventListener("click", () => { allShots = true; drawShots(media); });
    whenSeen(shots, () => media);
    whenSeen(told, () => happened);
    const stop = (words, retry) => {
      shown = null;
      drew = "";
      title.textContent = "Your Visits";
      lede.textContent = words;
      card.hidden = true;
      if (payBox) payBox.hidden = true;
      drawIncidents([]);
      drawShots([]);
      help.hidden = false;
      $("a", help).hidden = retry;
      again.hidden = !retry;
    };
    let turn = 0;
    const load = async (fresh, back) => {
      const id = location.hash.slice(1), mine = ++turn;
      if (id === "main") return; // the "Skip to content" link
      if (!id) return stop(empty);
      if (fresh) { stop("Getting your dates."); help.hidden = true; }
      const b = await getBooking(id);
      if (mine !== turn || !box.isConnected) return;
      if (b && !b.days) return stop(GONE);
      if (b) {
        const looks = JSON.stringify([b, T.today()]);
        if (back && toPay(b)) return goPay(b);
        if (looks === drew && !back) return leaveSoon(); // nothing changed
        drew = looks;
        return keepPlace(() => draw(b));
      }
      if (!shown) stop("Your dates didn't load. Check your internet and try again.", true); // otherwise keep what's already on the page
    };
    more.addEventListener("click", () => { all = true; draw(shown); $("li", list).scrollIntoView({ block: "center" }); });
    again.addEventListener("click", () => load(true));
    followLink = () => { all = allShots = false; load(true); };
    checkBooking = (back) => shown && load(false, back);
    load(true);
  };

  /* ---------- Everything inside the page. The editor's preview calls this again after each change. ---------- */
  let revealer, reviewsUp;
  const mount = () => {
    updateNumbers();
    Play.mount();
    setupBubble();
    setupTabs();
    reviewsUp = showReviews();
    showGoogle();
    setupReviewForm();
    setupContact();
    setupPay();
    setupVisits();
    if (isPreview || still.matches || !("IntersectionObserver" in window)) return;
    revealer?.disconnect();
    revealer = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      revealer.unobserve(e.target);
      Play.swingIn(e.target);
    }), { rootMargin: "0px 0px -8% 0px" });
    root.classList.add("js-reveal");
    $$("[data-reveal]").forEach((el) => revealer.observe(el));
  };

  // Opened straight from a folder there is no server to turn /about into about.html, so do it here.
  if (location.protocol === "file:") {
    addEventListener("click", (e) => {
      const a = e.target.closest?.('a[href^="/"]');
      if (!a) return;
      e.preventDefault();
      location.href = a.getAttribute("href") === "/" ? "index.html" : `${a.getAttribute("href").slice(1)}.html`;
    });
  }

  /* ---------- Tabs switch right away ----------
     Every page has its own address and file. Once the first one is up, the others are fetched quietly,
     and clicking a link swaps the middle of the page instead of loading everything again. */
  const setupPages = () => {
    if (isPreview || location.protocol === "file:") return;
    const HOUR = 36e5, FRESH = 6e4;
    const keyOf = (path) => path.replace(/(index)?(\.html)?\/?$/, "") || "/";
    const known = new Set($$(".site-header a").map((a) => keyOf(a.pathname)));
    if (/^(pay|visits)$/.test(document.body.dataset.page)) known.add("/pay").add("/visits");
    const pages = new Map(), kept = [];
    let now = keyOf(location.pathname), turn = 0, entry = 0, entries = 0, shown = 0;
    const spots = new Map(); // how far down each step of the history was
    const keepSpot = () => { if (shown === entry) spots.set(entry, scrollY); };
    if (!known.has(now)) return;

    const fetchPage = async (key) => {
      const res = await fetch(key);
      if (!res.ok) throw new Error(`${key} ${res.status}`);
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      if (!$("#main", doc) || !$(".site-footer", doc)) throw new Error(`${key} is not a page`);
      $$("#main img", doc).forEach((img) => {
        const ahead = new Image();
        ahead.sizes = img.sizes; ahead.srcset = img.srcset; ahead.src = img.getAttribute("src");
        kept.push(ahead);
      });
      return doc;
    };
    const get = (key) => {
      let p = pages.get(key);
      if (!p) {
        p = { at: performance.now(), doc: fetchPage(key) };
        pages.set(key, p);
        p.doc.catch(() => pages.delete(key));
      }
      return p.doc;
    };
    // After a while, or when someone comes back to this tab, pick up anything newly published.
    const refresh = () => known.forEach((key) => {
      const p = pages.get(key);
      if (p && performance.now() - p.at < FRESH) return;
      fetchPage(key).then((doc) => pages.set(key, { at: performance.now(), doc: Promise.resolve(doc) })).catch(() => {});
    });

    const goTo = (hash, y) => {
      const spot = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
      if (spot) spot.scrollIntoView({ block: "start", behavior: "instant" });
      else scrollTo({ top: y, behavior: "instant" });
    };
    const settle = (hash, y) => {
      goTo(hash, y);
      // What you can already see is part of the page's own animation, so it doesn't fade in a second time.
      $$("[data-reveal]:not(.is-in)").forEach((el) => {
        if (el.getBoundingClientRect().top > innerHeight) return;
        revealer?.unobserve(el);
        el.classList.add("is-in", "is-now");
        Play.swingIn(el);
      });
    };
    const swap = async (doc, key, hash, y, step) => {
      shown = step;
      root.classList.add("is-quick");
      $("#main").replaceWith(document.importNode($("#main", doc), true));
      $(".site-footer").replaceWith(document.importNode($(".site-footer", doc), true));
      document.title = doc.title;
      document.body.dataset.page = doc.body.dataset.page;
      for (const [sel, attr] of [["meta[name=description]", "content"], ["link[rel=canonical]", "href"]]) $(sel).setAttribute(attr, $(sel, doc).getAttribute(attr));
      $$(".site-header a, .dock a").forEach((a) => {
        if (a.matches(".brand")) return;
        if (keyOf(a.pathname) === key) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
      $("[data-header]").classList.remove("is-away");
      mount();
      settle(hash, y);
      document.dispatchEvent(new CustomEvent("cm:page"));
      const title = $("#main h1");
      title.tabIndex = -1;
      title.focus({ preventScroll: true }); // so screen readers and the Tab key carry on from the new page
      count("view");
      // Reviews are usually here already. Once they are in, the page has its full height.
      await Promise.race([reviewsUp, new Promise((r) => setTimeout(r, 60))]);
      settle(hash, y);
    };
    // The yellow stretches, the cat glides and the words fade (see "Moving between pages" in site.css).
    let moving = null;
    const within = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    // Anything scrolled out of view comes and goes with the rest of the page instead of flying across it.
    const onlyVisible = () => $$("#main :is(.hero, .band, .hero-copy, .band-copy, .cat, .bubble, .yarn)").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight) el.style.viewTransitionName = "none";
    });
    const show = (doc, key, hash, y, plain) => {
      now = key;
      const step = entry;
      if (plain || still.matches || !document.startViewTransition) return swap(doc, key, hash, y, step);
      root.classList.remove("is-arriving");
      root.classList.add("is-moving");
      onlyVisible();
      const move = moving = document.startViewTransition(async () => {
        root.classList.add("is-arriving");
        await swap(doc, key, hash, y, step);
        onlyVisible();
      });
      move.ready.catch(() => {}); // a faster click simply takes over
      move.finished.finally(() => {
        if (moving !== move) return;
        moving = null;
        root.classList.remove("is-moving", "is-arriving");
        $$("#main [style*=view-transition-name]").forEach((el) => { el.style.viewTransitionName = ""; });
      });
    };
    // Safari doesn't pass clicks through to the page while it animates, so find the tab that was clicked.
    const linkAt = (e) => e.target.closest?.("a[href]")
      ?? (moving && e.target === root ? $$(".site-header a, .dock a").find((a) => a.checkVisibility() && within(a.getBoundingClientRect(), e.clientX, e.clientY)) : null);

    addEventListener("click", async (e) => {
      const a = linkAt(e);
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target || a.origin !== location.origin || a.getAttribute("href").startsWith("#")) return;
      const url = new URL(a.href), key = keyOf(url.pathname);
      // A tab left open for an hour loads the normal way once, so it also gets any new design.
      if (!known.has(key) || performance.now() > HOUR) return;
      e.preventDefault();
      if (key === now && !url.hash) { turn++; return scrollTo({ top: 0, behavior: still.matches ? "instant" : "smooth" }); }
      const mine = ++turn;
      let doc;
      try { doc = await get(key); } catch { if (mine === turn) location.href = url; return; }
      if (mine !== turn) return;
      history.scrollRestoration = "manual";
      keepSpot();
      entry = ++entries;
      history.pushState({ entry }, "", url);
      show(doc, key, url.hash, 0);
    });
    addEventListener("popstate", async (e) => {
      const key = keyOf(location.pathname), mine = ++turn;
      if (e.state?.entry == null) { if (key !== now) location.reload(); return; } // a link to a spot on this same page
      keepSpot();
      entry = e.state.entry;
      const y = spots.get(entry) ?? 0;
      let doc;
      try { doc = await get(key); } catch { if (mine === turn) location.reload(); return; }
      if (mine !== turn) return;
      // Swiping back on a phone already comes with its own animation.
      show(doc, key, spots.has(entry) ? "" : location.hash, y, e.hasUAVisualTransition);
    });
    // Goes to another page in place of this one, so the Back button doesn't come back here.
    moveTo = async (to) => {
      const url = new URL(to, location), key = keyOf(url.pathname), mine = ++turn;
      let doc;
      try { doc = performance.now() < HOUR && await get(key); } catch {}
      if (mine !== turn) return;
      if (!doc) return location.replace(url);
      history.replaceState({ entry }, "", url);
      show(doc, key, url.hash, 0);
    };
    // Reloading, or coming back from another site, keeps your place the way the browser normally does.
    entries = entry = shown = history.state?.entry ?? 0;
    history.replaceState({ entry }, "");
    addEventListener("pagehide", () => { history.scrollRestoration = "auto"; });
    addEventListener("pageshow", (e) => { if (e.persisted && turn) history.scrollRestoration = "manual"; });

    const ready = (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || a.origin !== location.origin) return;
      const key = keyOf(a.pathname);
      if (known.has(key)) get(key).catch(() => {});
      if (key === "/" || key === "/reviews") loadReviews().catch(() => {});
    };
    for (const type of ["pointerover", "pointerdown", "focusin"]) addEventListener(type, ready, { passive: true });
    const all = () => { if (!navigator.connection?.saveData) known.forEach((key) => get(key).catch(() => {})); };
    if (document.readyState === "complete") all(); else addEventListener("load", all);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && pages.size) refresh(); });
  };

  $$("[data-nav]").forEach(setupNav);
  setupHeader();
  setupGlass();
  setupScroll();
  mount();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) updateNumbers(); });
  count("view");
  setupPages();

  globalThis.CM = { mount };
})();
