/* The pretend checkout for trying the card button (Card button: Test, in the editor).
   Nothing here is ever sent or saved. Only Stripe's published test numbers can be typed, so a real card never fits. */
(() => {
  const $ = (q) => document.querySelector(q);
  const CARDS = {
    "4242424242424242": "ok", "5555555555554444": "ok", "378282246310005": "ok", "6011111111111117": "ok",
    "4000000000000002": "Your card was declined. Try a different one.",
    "4000000000009995": "Your card doesn't have enough money. Try a different one.",
    "4000002500003155": "ask",
  };
  let order = null;
  try { order = JSON.parse(sessionStorage.getItem("cm-test")); } catch {}
  if (!(order?.visits > 0 || order?.fees > 0) || !(order.price > 0)) return location.replace("/pay");

  const money = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const total = money(order.visits * order.price + (order.fees || 0) + order.tip * 100);
  $("[data-total]").textContent = total;
  $("[data-go]").textContent = `Pay ${total}`;
  const line = (name, small, cost) => {
    const li = document.createElement("li"), left = document.createElement("span"), right = document.createElement("span");
    left.textContent = name;
    right.textContent = cost;
    if (small) left.append(Object.assign(document.createElement("small"), { textContent: small }));
    li.append(left, right);
    $("[data-lines]").append(li);
  };
  if (order.visits) line("Cat sitting visit", `${order.visits} at ${money(order.price)} each`, money(order.visits * order.price));
  if (order.fees) line("Fees", "", money(order.fees));
  if (order.tip) line("Tip", "", money(order.tip * 100));

  const form = $("form"), box = (n) => form.elements[n], wrong = $(".wrong"), go = $(".go"), fills = [...document.querySelectorAll("[data-fill]")];
  const digits = (v) => v.replace(/\D/g, "");
  const spaced = (d) => (/^3[47]/.test(d) ? d.replace(/^(\d{4})(\d{1,6})?(\d{1,5})?.*/, (_, a, b, c) => [a, b, c].filter(Boolean).join(" ")) : d.replace(/(\d{4})(?=\d)/g, "$1 "));
  const say = (text, bad) => {
    form.querySelectorAll(".is-bad").forEach((el) => el.classList.remove("is-bad"));
    wrong.hidden = !text;
    wrong.textContent = text || "";
    if (bad) { bad.classList.add("is-bad"); bad.focus(); }
  };
  const press = (b) => fills.forEach((f) => f.setAttribute("aria-pressed", String(f === b)));
  press();

  box("num").addEventListener("input", (e) => {
    let d = digits(e.target.value);
    const real = d && !Object.keys(CARDS).some((n) => n.startsWith(d));
    if (real) d = ""; // the moment it stops matching a test card, it's gone
    e.target.value = spaced(d);
    press();
    say(real ? "Only made-up test cards work here, like 4242 4242 4242 4242. Please don't type a real card." : "");
  });
  box("exp").addEventListener("input", (e) => {
    let d = digits(e.target.value).slice(0, 4);
    if (/^[2-9]/.test(d)) d = `0${d}`.slice(0, 4);
    e.target.value = d.length > 2 || (d.length === 2 && e.inputType !== "deleteContentBackward") ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
  });
  box("code").addEventListener("input", (e) => { e.target.value = digits(e.target.value).slice(0, 4); });
  box("land").addEventListener("change", () => { box("zip").placeholder = box("land").value === "US" ? "ZIP" : "Postal code"; });

  fills.forEach((b) => b.addEventListener("click", () => {
    const next = String((new Date().getFullYear() + 3) % 100).padStart(2, "0");
    for (const [n, v] of Object.entries({ who: "test@example.com", num: spaced(b.dataset.fill), exp: `12 / ${next}`, code: "123", holder: "Test Person", land: "US", zip: "12345" })) box(n).value = v;
    press(b);
    say("");
  }));

  const problem = () => {
    if (!/^\S+@\S+\.\S+$/.test(box("who").value.trim())) return ["Type an email. A made-up one is fine.", box("who")];
    if (!CARDS[digits(box("num").value)]) return ["That card number isn't finished.", box("num")];
    const [mm, yy] = [digits(box("exp").value).slice(0, 2), digits(box("exp").value).slice(2)], now = new Date();
    if (!(mm >= 1 && mm <= 12) || yy.length < 2) return ["Check the expiration date.", box("exp")];
    if (2000 + Number(yy) < now.getFullYear() || (2000 + Number(yy) === now.getFullYear() && Number(mm) < now.getMonth() + 1)) return ["That card has expired.", box("exp")];
    if (box("code").value.length < (/^3/.test(box("num").value) ? 4 : 3)) return ["The security code isn't finished.", box("code")];
    if (!box("holder").value.trim()) return ["Type the name on the card. A made-up one is fine.", box("holder")];
    if (box("land").value === "US" ? !/^\d{5}(-\d{4})?$/.test(box("zip").value.trim()) : box("zip").value.trim().length < 3) return [`Check the ${box("land").value === "US" ? "ZIP" : "postal"} code.`, box("zip")];
    return null;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const busy = (on) => {
    go.toggleAttribute("aria-busy", on);
    if (on) go.setAttribute("aria-busy", "true");
    $("[data-go]").textContent = on ? "Processing" : `Pay ${total}`;
  };
  const done = () => { sessionStorage.removeItem("cm-test"); location.href = "/pay?paid-test"; };

  const dialog = $("dialog");
  const ask = (title, text, yes, no) => new Promise((resolve) => {
    $("#ask-title").textContent = title;
    $("[data-ask]").textContent = text;
    $("[data-yes]").textContent = yes;
    $("[data-no]").textContent = no;
    dialog.returnValue = "";
    dialog.onclose = () => resolve(dialog.returnValue === "yes");
    dialog.showModal();
  });
  $("[data-yes]").addEventListener("click", () => dialog.close("yes"));
  $("[data-no]").addEventListener("click", () => dialog.close("no"));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (go.hasAttribute("aria-busy")) return;
    const bad = problem();
    if (bad) return say(...bad);
    say("");
    busy(true);
    await sleep(1100);
    const result = CARDS[digits(box("num").value)];
    if (result === "ok") return done();
    if (result === "ask") {
      if (await ask("Is this you?", `Some banks check before a card is used. This is a pretend check for ${total}.`, "Yes, approve it", "No, stop it")) return done();
      busy(false);
      return say("Your bank didn't approve it. Try again or use a different card.", box("num"));
    }
    busy(false);
    say(result, box("num"));
  });
  document.querySelectorAll("[data-wallet]").forEach((b) => b.addEventListener("click", async () => {
    if (go.hasAttribute("aria-busy")) return;
    const name = b.dataset.wallet;
    if (!(await ask(name, `On the real checkout, ${name} opens here with the person's own card. This one is pretend.`, `Pretend to pay ${total}`, "Cancel"))) return;
    say("");
    busy(true);
    await sleep(900);
    done();
  }));
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
})();
