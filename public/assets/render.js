/* Turns content.json into the finished HTML pages.
   Used by build.mjs on a computer and by cm-editor.html in the browser, so both always match. */
(() => {
  const N = globalThis.CMNumbers;
  // How a tag hangs from the collar. A loop sewn around the strap holds a D-ring, and a round ring links that to the hole in the tag.
  // The round ring is drawn twice, because its left half passes in front of the D-ring and the tag, and its right half goes behind them.
  const metal = (d) => `<path class="metal" d="${d}"/><path class="shine" d="${d}"/>`;
  const TAG_HOOK = `<svg class="tag-ring" viewBox="-24 0 48 84" aria-hidden="true">${metal("M0 43.5a15 15 0 0 1 0 30a15 15 0 0 1 0-30z")}</svg><svg class="tag-hook" viewBox="-24 0 48 84" aria-hidden="true">${metal("M-15 31h30a5 5 0 0 1 5 5c0 8-9 12.5-20 12.5S-20 44-20 36a5 5 0 0 1 5-5z")}<rect class="loop" x="-11" y="-2" width="22" height="39" rx="5"/><rect class="stitch" x="-7" y="3" width="14" height="20" rx="2"/></svg>`;
  const TAG_FRONT = `<svg class="tag-ring" viewBox="-24 0 48 84" aria-hidden="true">${metal("M0 43.5a15 15 0 0 0 0 30")}</svg>`;
  const SITE_URL = "https://catsmeowhighlands.com";

  const PAGES = [
    { id: "home", file: "index.html", href: "/", nav: "Home", icon: "house" },
    { id: "about", file: "about.html", href: "/about", nav: "About", icon: "cat" },
    { id: "services", file: "services.html", href: "/services", nav: "Services", icon: "clipboard" },
    { id: "pricing", file: "pricing.html", href: "/pricing", nav: "Pricing", icon: "dollar" },
    { id: "reviews", file: "reviews.html", href: "/reviews", nav: "Reviews", icon: "star" },
    { id: "contact", file: "contact.html", href: "/contact", nav: null, name: "Contact" },
    { id: "pay", file: "pay.html", href: "/pay", nav: null, name: "Pay", unlisted: true }, // only for people who get the link
    { id: "visits", file: "visits.html", href: "/visits", nav: null, name: "Visits", unlisted: true }, // a client's own booking, made in Admin
  ];

  // The Pay page's first wording, for versions of the site from before it existed.
  const PAY = {
    tab: "Pay for Your Visits",
    heading: "Pay for Your Visits",
    intro: "Already picked your dates with us? You can pay right here.",
    venmo: "",
    cards: "", // the card button: "on" needs the STRIPE_KEY setting in Netlify, "test" opens the pretend checkout
    tips: "2, 5, 10",
    note: { title: "Haven't booked yet?", text: "[Contact us](/contact) first so we can make sure we're free on your dates." },
  };
  // A booking's page. site.js fills in the rest from the code in the link.
  const VISITS = { tab: "Your Cat Sitting Visits", heading: "Your Visits", intro: "Open the link we sent you to see your dates here." };
  // Takes a Venmo name however it was pasted (@name, or a link to the profile) and gives back just the name.
  const venmoName = (raw) => {
    const name = String(raw ?? "").trim().match(/^(?:(?:https?:\/\/)?(?:www\.|account\.)?venmo\.com\/(?:u\/)?)?@?([\w-]{3,30})\/?(?:\?.*)?$/i)?.[1];
    return name && !/^(code|business|venmo)$/i.test(name) ? name : "";
  };
  // Only takes links that open Google Maps or a Google review box.
  const googleLink = (raw) => {
    try {
      const u = new URL(String(raw ?? "").trim()), h = u.hostname.replace(/^www\./, "");
      const ok = /^(g\.page|maps\.app\.goo\.gl|share\.google|maps\.google\.com)$/.test(h) || (/^(google\.com|goo\.gl)$/.test(h) && u.pathname.startsWith("/maps")) || (h === "search.google.com" && u.pathname.startsWith("/local/"));
      return u.protocol === "https:" && ok ? u.href : "";
    } catch { return ""; }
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
    cat: svg('<path d="M5.300 9.900 5.700 3.300 9.900 6.300a10.500 10.500 0 0 1 4.200 0L18.300 3.300l.4 6.600c.7 1.100 1 2.200 1 3.400 0 4-3.300 6.900-7.700 6.900s-7.700-2.900-7.700-6.900c0-1.200.3-2.300 1-3.400z"/><path d="M9 11.900v.6M15 11.900v.6M11.500 15.300h1l-.5.500z"/><path stroke-width="1.400" d="M.9 12.300l2 .4M1 16.400l2.100-.7M23.100 12.300l-2 .4M23 16.400l-2.100-.7"/>'),
    house: svg('<path d="M4 11l8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5V14h5v6.5"/>'),
    clipboard: svg('<path d="M8.500 4.500H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6.500a2 2 0 0 0-2-2h-1.500"/><rect x="8.500" y="2.800" width="7" height="3.600" rx="1.200"/><path fill="none" d="M8.800 13.700l2.300 2.300 4.200-4.700"/>'),
    dollar: svg('<circle cx="12" cy="12" r="10.5" stroke="none"/><path fill="none" d="M12 2.800v18.400M16.600 7.600C16 6 14.300 5.200 12 5.200c-2.700 0-4.600 1.200-4.600 3.300 0 4.700 9.500 2.300 9.500 7 0 2.200-2 3.500-4.900 3.500-2.600 0-4.400-1-5-2.700"/>'),
    star: svg('<path d="M12 3.800l2.500 5.100 5.700.800-4.100 4 1 5.600-5.100-2.700-5.100 2.700 1-5.600-4.100-4 5.700-.800z"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    paw: '<svg class="paw" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="43" rx="16" ry="13"/><ellipse cx="12.500" cy="25" rx="6.500" ry="8.500" transform="rotate(-24 12.500 25)"/><ellipse cx="25" cy="13.500" rx="6.800" ry="9"/><ellipse cx="39" cy="13.500" rx="6.800" ry="9"/><ellipse cx="51.500" cy="25" rx="6.500" ry="8.500" transform="rotate(24 51.500 25)"/></svg>',
  };
  const HELP = (hidden) => `<div class="trip-help" data-help${hidden}><a class="btn btn-dark" href="/contact">Contact us</a><button type="button" class="btn btn-dark" data-again hidden>Try again</button></div>`;
  const PAID = `<p class="trip-paid" data-paid hidden>${ICONS.paw}<span>All paid. Thank you!</span></p>`;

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

  // Its body goes on below y=250, behind the footer, so there's no gap when it leans.
  const NIGHT_CAT = `<svg class="night-cat" data-cat viewBox="0 0 520 250" aria-hidden="true"><g data-cat-head>
        <path d="M15 274L20 250c18-84 48-128 78-150L88 22C86 4 100-2 114 8l66 46c50-14 110-14 160 0l66-46c14-10 28-4 26 14l-10 78c30 22 60 66 78 150l5 24z" fill="var(--ink)"/>
        <g class="cat-eye" style="transform-origin:190px 148px"><circle cx="190" cy="148" r="30" fill="var(--yellow)"/><g class="cat-pupil"><circle cx="190" cy="148" r="17" fill="var(--ink)"/><circle cx="184" cy="141" r="6" fill="#fff"/></g></g>
        <g class="cat-eye" style="transform-origin:330px 148px"><circle cx="330" cy="148" r="30" fill="var(--yellow)"/><g class="cat-pupil"><circle cx="330" cy="148" r="17" fill="var(--ink)"/><circle cx="324" cy="141" r="6" fill="#fff"/></g></g>
        <path class="cat-happy" d="M162 156c8-28 48-28 56 0M302 156c8-28 48-28 56 0" fill="none" stroke="var(--yellow)" stroke-width="9" stroke-linecap="round"/>
        <path d="M249 186c5-4 17-4 22 0 3 5-5 13-11 15-6-2-14-10-11-15z" fill="var(--pink)"/>
        <path d="M156 204c-34-3-68 2-100 14M160 218c-28 6-54 16-78 30M364 204c34-3 68 2 100 14M360 218c28 6 54 16 78 30" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>
      </g></svg>`;

  // Shapes from Simple Icons (CC0). The names and logos belong to their companies.
  const VENMO = `<svg class="venmo" viewBox="-2.05 8.35 7.5 7.5" aria-hidden="true"><path d="M2.543 10.009c.089.186.146.412.146.743 0 .606-.429 1.494-.777 2.06l-.373-2.989L0 9.969l.705 4.2h1.757c.77-1.01 1.718-2.448 1.718-3.554 0-.347-.073-.622-.235-.889l-1.402.283Z"/></svg>`;
  const STRIPE = `<svg class="stripe" viewBox="-7 -7 38 38" aria-hidden="true"><path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"/></svg>`;
  const GOOGLE = `<svg class="google" viewBox="0 0 48 48" aria-hidden="true"><path fill="#ea4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285f4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#fbbc05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34a853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  const CARDS = `<ul class="pay-marks">
      <li><svg viewBox="2.6 5.4 18.8 13.2" role="img" aria-label="Apple Pay"><path d="M6.86 8.53c-.3.016-.668.199-.88.456-.191.22-.36.58-.316.918.338.03.675-.169.888-.418.205-.258.345-.603.308-.955zm2.207.42v5.493h.852v-1.877h1.18c1.078 0 1.835-.739 1.835-1.812 0-1.07-.742-1.805-1.808-1.805zm.852.719h.982c.739 0 1.161.396 1.161 1.089 0 .692-.422 1.092-1.164 1.092h-.979zm-3.154.3c-.45.01-.83.28-1.05.28-.235 0-.593-.264-.981-.257a1.446 1.446 0 0 0-1.23.747c-.527.908-.139 2.255.374 2.995.249.366.549.769.944.754.373-.014.52-.242.973-.242.454 0 .586.242.98.235.41-.007.667-.366.915-.733.286-.417.403-.82.41-.841-.007-.008-.79-.308-.797-1.209-.008-.754.615-1.113.644-1.135-.352-.52-.9-.578-1.09-.593a1.123 1.123 0 0 0-.092-.002zm8.204.397c-.99 0-1.606.533-1.652 1.256h.777c.072-.358.369-.586.845-.586.502 0 .803.266.803.711v.309l-1.097.064c-.951.054-1.488.484-1.488 1.184 0 .72.548 1.207 1.332 1.207.526 0 1.032-.281 1.264-.727h.019v.659h.788v-2.76c0-.803-.62-1.317-1.591-1.317zm1.94.072l1.446 4.009c0 .003-.073.24-.073.247-.125.41-.33.571-.711.571-.069 0-.206 0-.267-.015v.666c.06.011.267.019.335.019.83 0 1.226-.312 1.568-1.283l1.5-4.214h-.868l-1.012 3.259h-.015l-1.013-3.26zm-1.167 2.189v.316c0 .521-.45.917-1.024.917-.442 0-.731-.228-.731-.579 0-.342.278-.56.769-.593z"/></svg></li>
      <li><svg viewBox="-1 4 26 16" role="img" aria-label="Google Pay"><clipPath id="g-shape"><path d="M3.963 7.235A3.963 3.963 0 00.422 9.419a3.963 3.963 0 000 3.559 3.963 3.963 0 003.541 2.184c1.07 0 1.97-.352 2.627-.957.748-.69 1.18-1.71 1.18-2.916a4.722 4.722 0 00-.07-.806H3.964v1.526h2.14a1.835 1.835 0 01-.79 1.205c-.356.241-.814.379-1.35.379-1.034 0-1.911-.697-2.225-1.636a2.375 2.375 0 010-1.517c.314-.94 1.191-1.636 2.225-1.636a2.152 2.152 0 011.52.594l1.132-1.13a3.808 3.808 0 00-2.652-1.033z"/></clipPath><g clip-path="url(#g-shape)"><path fill="#ea4335" d="M0 5h9v4L3.96 11.2 0 8.6z"/><path fill="#fbbc04" d="M0 8.6l3.96 2.6L0 14z"/><path fill="#34a853" d="M0 13.8l3.96-2.6 3 3.4L5 17H0z"/><path fill="#4285f4" d="M3.6 10h5v6L3.6 12z"/></g><path fill="#5f6368" d="M10.464 7.785v6.9h.886V11.89h1.465c.603 0 1.11-.196 1.522-.588a1.911 1.911 0 00.635-1.464 1.92 1.92 0 00-.635-1.456 2.125 2.125 0 00-1.522-.598zm2.427.85a1.156 1.156 0 01.823.365 1.176 1.176 0 010 1.686 1.171 1.171 0 01-.877.357H11.35V8.635h1.487a1.156 1.156 0 01.054 0zm4.124 1.175c-.842 0-1.477.308-1.907.925l.781.491c.288-.417.68-.626 1.175-.626a1.255 1.255 0 01.856.323 1.009 1.009 0 01.366.785v.202c-.34-.193-.774-.289-1.3-.289-.617 0-1.11.145-1.479.434-.37.288-.554.677-.554 1.165a1.476 1.476 0 00.525 1.156c.35.308.785.463 1.305.463.61 0 1.098-.27 1.465-.81h.038v.655h.848v-2.909c0-.61-.19-1.09-.568-1.44-.38-.35-.896-.525-1.551-.525zm2.263.154l1.946 4.422-1.098 2.38h.915L24 9.963h-.965l-1.368 3.391h-.02l-1.406-3.39zm-2.146 2.368c.494 0 .88.11 1.156.33 0 .372-.147.696-.44.973a1.413 1.413 0 01-.997.414 1.081 1.081 0 01-.69-.232.708.708 0 01-.293-.578c0-.257.12-.47.363-.647.24-.173.54-.26.9-.26Z"/></svg></li>
      <li><svg viewBox="-3 3 30 18" role="img" aria-label="Visa"><path fill="#1a1f71" d="M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z"/></svg></li>
      <li><svg viewBox="0 0 30 18" role="img" aria-label="Mastercard"><circle cx="11" cy="9" r="6" fill="#eb001b"/><circle cx="19" cy="9" r="6" fill="#f79e1b"/><path fill="#ff5f00" d="M15 4.53a6 6 0 0 1 0 8.94 6 6 0 0 1 0-8.94z"/></svg></li>
      <li><svg viewBox="-1.5 4 27 16" role="img" aria-label="American Express"><path fill="#016fd0" d="M-2 3h28v18H-2z"/><path fill="#fff" d="M0 8h23.8v8.6H0z"/><path fill="#016fd0" d="M16.015 14.378c0-.32-.135-.496-.344-.622-.21-.12-.464-.135-.81-.135h-1.543v2.82h.675v-1.027h.72c.24 0 .39.024.478.125.12.13.104.38.104.55v.35h.66v-.555c-.002-.25-.017-.376-.108-.516-.06-.08-.18-.18-.33-.234l.02-.008c.18-.072.48-.297.48-.747zm-.87.407l-.028-.002c-.09.053-.195.058-.33.058h-.81v-.63h.824c.12 0 .24 0 .33.05.098.048.156.147.15.255 0 .12-.045.215-.134.27zM20.297 15.837H19v.6h1.304c.676 0 1.05-.278 1.05-.884 0-.28-.066-.448-.187-.582-.153-.133-.392-.193-.73-.207l-.376-.015c-.104 0-.18 0-.255-.03-.09-.03-.15-.105-.15-.21 0-.09.017-.166.09-.21.083-.046.177-.066.272-.06h1.23v-.602h-1.35c-.704 0-.958.437-.958.84 0 .9.776.855 1.407.87.104 0 .18.015.225.06.046.03.082.106.082.18 0 .077-.035.15-.08.18-.06.053-.15.07-.277.07zM0 0v10.096L.81 8.22h1.75l.225.464V8.22h2.043l.45 1.02.437-1.013h6.502c.295 0 .56.057.756.236v-.23h1.787v.23c.307-.17.686-.23 1.12-.23h2.606l.24.466v-.466h1.918l.254.465v-.466h1.858v3.948H20.87l-.36-.6v.585h-2.353l-.256-.63h-.583l-.27.614h-1.213c-.48 0-.84-.104-1.08-.24v.24h-2.89v-.884c0-.12-.03-.12-.105-.135h-.105v1.036H6.067v-.48l-.21.48H4.69l-.202-.48v.465H2.235l-.256-.624H1.4l-.256.624H0V24h23.786v-7.108c-.27.135-.613.18-.973.18H21.09v-.255c-.21.165-.57.255-.914.255H14.71v-.9c0-.12-.018-.12-.12-.12h-.075v1.022h-1.8v-1.066c-.298.136-.643.15-.928.136h-.214v.915h-2.18l-.54-.617-.57.6H4.742v-3.93h3.61l.518.602.554-.6h2.412c.28 0 .74.03.942.225v-.24h2.177c.202 0 .644.045.903.225v-.24h3.265v.24c.163-.164.508-.24.803-.24h1.89v.24c.194-.15.464-.24.84-.24h1.176V0H0zM21.156 14.955c.004.005.006.012.01.016.01.01.024.01.032.02l-.042-.035zM23.828 13.082h.065v.555h-.065zM23.865 15.03v-.005c-.03-.025-.046-.048-.075-.07-.15-.153-.39-.215-.764-.225l-.36-.012c-.12 0-.194-.007-.27-.03-.09-.03-.15-.105-.15-.21 0-.09.03-.16.09-.204.076-.045.15-.05.27-.05h1.223v-.588h-1.283c-.69 0-.96.437-.96.84 0 .9.78.855 1.41.87.104 0 .18.015.224.06.046.03.076.106.076.18 0 .07-.034.138-.09.18-.045.056-.136.07-.27.07h-1.288v.605h1.287c.42 0 .734-.118.9-.36h.03c.09-.134.135-.3.135-.523 0-.24-.045-.39-.135-.526zM18.597 14.208v-.583h-2.235V16.458h2.235v-.585h-1.57v-.57h1.533v-.584h-1.532v-.51M13.51 8.787h.685V11.6h-.684zM13.126 9.543l-.007.006c0-.314-.13-.5-.34-.624-.217-.125-.47-.135-.81-.135H10.43v2.82h.674v-1.034h.72c.24 0 .39.03.487.12.122.136.107.378.107.548v.354h.677v-.553c0-.25-.016-.375-.11-.516-.09-.107-.202-.19-.33-.237.172-.07.472-.3.472-.75zm-.855.396h-.015c-.09.054-.195.056-.33.056H11.1v-.623h.825c.12 0 .24.004.33.05.09.04.15.128.15.25s-.047.22-.134.266zM15.92 9.373h.632v-.6h-.644c-.464 0-.804.105-1.02.33-.286.3-.362.69-.362 1.11 0 .512.123.833.36 1.074.232.238.645.31.97.31h.78l.255-.627h1.39l.262.627h1.36v-2.11l1.272 2.11h.95l.002.002V8.786h-.684v1.963l-1.18-1.96h-1.02V11.4L18.11 8.744h-1.004l-.943 2.22h-.3c-.177 0-.362-.03-.468-.134-.125-.15-.186-.36-.186-.662 0-.285.08-.51.194-.63.133-.135.272-.165.516-.165zm1.668-.108l.464 1.118v.002h-.93l.466-1.12zM2.38 10.97l.254.628H4V9.393l.972 2.205h.584l.973-2.202.015 2.202h.69v-2.81H6.118l-.807 1.904-.876-1.905H3.343v2.663L2.205 8.787h-.997L.01 11.597h.72l.26-.626h1.39zm-.688-1.705l.46 1.118-.003.002h-.915l.457-1.12zM11.856 13.62H9.714l-.85.923-.825-.922H5.346v2.82H8l.855-.932.824.93h1.302v-.94h.838c.6 0 1.17-.164 1.17-.945l-.006-.003c0-.78-.598-.93-1.128-.93zM7.67 15.853l-.014-.002H6.02v-.557h1.47v-.574H6.02v-.51H7.7l.733.82-.764.824zm2.642.33l-1.03-1.147 1.03-1.108v2.253zm1.553-1.258h-.885v-.717h.885c.24 0 .42.098.42.344 0 .243-.15.372-.42.372zM9.967 9.373v-.586H7.73V11.6h2.237v-.58H8.4v-.564h1.527V9.88H8.4v-.507"/></svg></li>
      <li><svg viewBox="-1.6 4 27.2 16" role="img" aria-label="Discover"><path d="M9.38 9.999c-1.124 0-2.025.884-2.025 1.99 0 1.118.878 1.984 2.007 1.984.319 0 .593-.063.93-.221v-.873c-.296.297-.559.416-.895.416-.747 0-1.277-.542-1.277-1.312 0-.73.547-1.306 1.243-1.306.354 0 .622.126.93.428v-.873a1.898 1.898 0 0 0-.913-.233zm-3.352 1.545c-.445-.165-.576-.273-.576-.479 0-.239.233-.422.553-.422.222 0 .405.091.598.308l.388-.508a1.665 1.665 0 0 0-1.117-.422c-.673 0-1.186.467-1.186 1.089 0 .524.239.792.936 1.043.291.103.438.171.513.217a.456.456 0 0 1 .222.394c0 .308-.245.536-.576.536-.354 0-.639-.177-.809-.507l-.479.461c.342.502.752.724 1.317.724.771 0 1.311-.513 1.311-1.249-.002-.603-.252-.876-1.095-1.185zM24 10.3a.29.29 0 0 1-.288.291.29.29 0 0 1-.291-.291v-.003A.29.29 0 1 1 24 10.3zm-.059.001a.235.235 0 0 0-.231-.239.234.234 0 0 0-.232.239c0 .132.104.239.232.239a.235.235 0 0 0 .231-.239zM3.472 13.887h.742v-3.803h-.742v3.803zm12.702-1.248l-1.014-2.554h-.81l1.614 3.9h.399l1.643-3.9h-.804l-1.028 2.554zm2.166 1.248h2.104v-.644h-1.362v-1.027h1.312v-.644h-1.312v-.844h1.362v-.644H18.34v3.803zm5.409-3.557l.11.138h-.097l-.094-.13v.13h-.08v-.334h.107c.081 0 .126.036.126.103.001.046-.025.08-.072.093zm-.006-.092c0-.029-.021-.043-.06-.043h-.014v.087h.014c.039 0 .06-.014.06-.044zm-1.228 2.047l1.197 1.602H22.8l-1.027-1.528h-.097v1.528h-.741v-3.803h1.1c.855 0 1.346.411 1.346 1.123 0 .583-.308.965-.866 1.078zm.103-1.038c0-.37-.251-.563-.713-.563h-.228v1.152h.217c.473-.001.724-.207.724-.589zm-19.487.742a1.91 1.91 0 0 1-.69 1.46c-.365.303-.781.439-1.357.439H.001v-3.803H1.09c1.202 0 2.041.781 2.041 1.904zm-.764-.006c0-.364-.154-.718-.411-.947-.245-.222-.536-.308-1.015-.308H.742v2.515h.199c.479 0 .782-.092 1.015-.302.256-.228.411-.593.411-.958z"/><circle cx="12.56" cy="12" r="2.02" fill="#f47216"/></svg></li>
    </ul>`;

  function create(content, opts = {}) {
    const c = { ...content, pay: { ...PAY, ...content.pay }, visits: VISITS };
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
    const cards = /^(on|test)$/.test(c.pay.cards), trying = c.pay.cards === "test", canPay = opts.preview || ((venmo || cards) && price);

    // Tips and ways to pay, for the Pay page and for the bottom of a booking.
    const payChoices = !canPay ? "" : `${tips.length ? `<fieldset class="tips">
            <legend${mark("pay.tips")}>Add a tip?</legend>
            <div class="tip-row">${tips.map((t) => `<label><input type="radio" name="tip" value="${t}" autocomplete="off"><span data-each="${t}">$${t}</span></label>`).join("")}</div>
            <div class="tip-row"><label><input type="radio" name="tip" value="" autocomplete="off" checked><span>No tip</span></label><label><input type="radio" name="tip" value="own" autocomplete="off"><span>Custom</span></label></div>
            <label class="tip-own" data-own hidden>Tip amount<span>$<input inputmode="numeric" autocomplete="off" placeholder="0"></span></label>
          </fieldset>` : ""}
          <div class="pay-ways">
            ${venmo || !cards ? `<a class="btn btn-dark" data-pay-link href="${venmo ? `https://venmo.com/${venmo}` : "#"}"${mark("pay.venmo")}>${VENMO}<span data-pay-words>Pay with Venmo</span></a>` : ""}
            ${cards ? `<button type="button" class="btn btn-line pay-card" data-pay-card${mark("pay.cards")}>${trying ? `<span class="pay-test">Test</span>` : ""}<span data-card-words>Pay by card</span>${CARDS}</button>
            <p class="pay-oops" data-oops role="alert" hidden>That didn't open. ${venmo ? "Try again, or pay with Venmo." : `Try again, or <a href="/contact">contact us</a>.`}</p>
            ${trying ? `<p class="pay-small">We're still testing the card button, so it doesn't take real money yet.${venmo ? " Please pay with Venmo." : ""}</p>` : `<p class="pay-small pay-by">${STRIPE}<span>Secure checkout by Stripe. We never see your card number.</span></p>`}` : `<p class="pay-small">You'll finish paying in Venmo.</p>`}
          </div>
          <div class="pay-scan" data-scan hidden><svg role="img" aria-label="Code to scan with your phone"><path/></svg><p><b>On a computer?</b>Scan this with your phone to pay.</p></div>`;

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
          <div class="tag-hold" data-reveal>${TAG_HOOK}<div class="tag" data-tag><p class="tag-disc"${mark(`pricing.plans.${i}.price`)}><b>${esc(amount)}</b>${per ? `<span>${esc(per)}</span>` : ""}</p>${TAG_FRONT}</div></div>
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
        <div class="review-do">
          <button class="btn btn-dark" type="button" data-add-review>Add Review</button>${googleLink(c.reviews.google) ? `
          <a class="btn btn-line" href="${esc(googleLink(c.reviews.google))}" target="_blank" rel="noopener"${mark("reviews.google")}>${GOOGLE}<span>Review Us on Google</span></a>` : ""}
        </div>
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
      ${HELP(" hidden")}
      <div class="collar pay" style="--n:2" data-pay data-venmo="${esc(venmo)}" data-price="${price}" data-cards="${cards ? c.pay.cards : "off"}">
        <span class="strap" aria-hidden="true"></span>
        <div class="plan"><div class="tag-hold" data-reveal>${TAG_HOOK}<div class="tag" data-tag><p class="tag-disc" role="status"><b data-total>$${price}</b><span data-count>1 visit</span><span data-fee-line hidden></span><span data-tip-line hidden></span></p>${TAG_FRONT}</div></div></div>
        <div class="pay-form" data-reveal>
          <p class="pay-lost" data-lost role="alert" hidden>This payment link didn't work. <a href="/contact">Contact us</a> and we'll send you a new one.</p>
          <div class="pay-part" data-booked hidden>
            <h2>Your visits</h2>
            <dl class="booked"><div data-for hidden><dt>For</dt><dd data-client></dd></div><div data-of hidden><dt></dt><dd></dd></div><div><dt data-date-word>Dates</dt><dd data-dates></dd></div><div><dt>Each day</dt><dd data-per-day></dd></div><div data-except hidden><dt>Except</dt><dd></dd></div><div><dt>Visits</dt><dd><span data-in-all></span> at $${price} each</dd></div><div data-fees hidden><dt></dt><dd></dd></div></dl>
            <p class="pay-small">Something not right? <a href="/contact">Contact us</a> before you pay.<span data-already hidden> Already paid? You don't need to pay again. We'll mark it here soon.</span></p>
          </div>
          <div class="pay-part" data-choose><h2 id="pay-visits">How many visits?</h2>
          <div class="steps"><button type="button" data-step="-1" aria-label="One less visit"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button><input data-visits inputmode="numeric" maxlength="2" autocomplete="off" value="1" aria-labelledby="pay-visits"><button type="button" data-step="1" aria-label="One more visit"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><span>$${price} each</span></div></div>
          ${payChoices}
        </div>
      </div>
      <div class="price-note is-plain" data-unbooked data-reveal>${el("h2", "pay.note.title")}${el("p", "pay.note.text")}</div>
    </section>` : ""),
      visits: () => `<section class="section wrap" data-trip>
      ${HELP("")}
      <div class="collar pay trip" style="--n:2" data-booking hidden>
        <span class="strap" aria-hidden="true"></span>
        <div class="plan"><div class="tag-hold" data-reveal>${TAG_HOOK}<div class="tag" data-tag><p class="tag-disc"><b data-big></b><span data-small></span></p>${TAG_FRONT}</div></div></div>
        <div class="trip-days" data-reveal>
          <h2 data-cats></h2>
          <p class="trip-dates" data-when></p>
          <ol class="days" data-days>${ICONS.paw}</ol>
          <button type="button" class="btn btn-line" data-more hidden></button>
          <div class="trip-note trip-incidents" data-incidents hidden><h3>Incidents</h3><ul></ul></div>
          <div class="trip-note" data-note hidden><h3>From us</h3><p></p></div>
        </div>
      </div>
    </section>
    <section class="section wrap shots-part" data-media hidden>
      <h2 data-media-title></h2>
      <ul class="shots" data-shots></ul>
      <button type="button" class="btn btn-line" data-shots-more hidden></button>
      <dialog class="viewer" data-viewer aria-label="Pictures and videos">
        <div class="viewer-stage" data-stage></div>
        <button type="button" class="icon-btn" data-viewer-close aria-label="Close">${ICONS.close}</button>
        <div class="viewer-bar"><button type="button" class="icon-btn is-back" data-turn="-1" aria-label="The one before">${ICONS.arrow}</button><p data-viewer-words aria-live="polite"></p><button type="button" class="icon-btn" data-turn="1" aria-label="The next one">${ICONS.arrow}</button></div>
      </dialog>
    </section>
    ${canPay ? `<section class="section wrap" data-trip-pay hidden>
      <div class="trip-pay" data-pay data-venmo="${esc(venmo)}" data-price="${price}" data-cards="${cards ? c.pay.cards : "off"}">
        <div class="trip-owed"><h2>Pay for your visits</h2><p role="status"><b data-total>$${price}</b><span data-count>1 visit</span><span data-fee-line hidden></span><span data-tip-line hidden></span></p></div>
        <div class="pay-form">
          ${payChoices}
        </div>
      </div>
      ${PAID}
    </section>` : `<section class="section wrap" data-trip-pay hidden>${PAID}</section>`}`,
    };

    // Tells search engines our name and which picture is our logo.
    const about = () => {
      const us = { name: plain(c.site.name), alternateName: ["The Cat's Meow Highlands", new URL(SITE_URL).hostname], url: `${SITE_URL}/` };
      return `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": [
        { "@type": "WebSite", ...us },
        { "@type": "Organization", ...us, logo: `${SITE_URL}/android-chrome-512x512.png` },
      ] }).replace(/</g, "\\u003c")}</script>\n  `;
    };

    const page = (id) => {
      const p = PAGES.find((x) => x.id === id);
      const title = esc(plain(c[id].tab));
      const description = esc(plain(c[id].description?.trim() || (id === "home" ? c.home.intro : `${c[id].heading}. ${c[id].intro}`)));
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
  <meta property="og:image" content="${SITE_URL}/assets/share.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(c.site.name)} logo, a black and white cat with a bow tie">
  <meta name="twitter:card" content="summary_large_image">
  ${id === "home" ? about() : ""}<link rel="icon" type="image/png" sizes="32x32" href="/cat-tab-32.png">
  <link rel="icon" type="image/png" sizes="96x96" href="/cat-tab-96.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/cat-icon-180.png">
  <link rel="manifest" href="site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gabarito:wght@500..900&family=Onest:wght@400..700&display=swap">
  <link rel="stylesheet" href="assets/site.css">
  <script src="assets/numbers.js" defer></script>
  <script src="assets/reviews.js" defer></script>
  <script src="assets/play.js" defer></script>${/^(pay|visits)$/.test(id) ? '\n  <script src="assets/qr.js" defer></script>' : ""}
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

  globalThis.CMRender = { PAGES, PAY, create, plain, venmoName, googleLink, visitPrice, tipChoices };
})();
