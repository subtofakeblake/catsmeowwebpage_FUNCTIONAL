/* The parts you can play with: the cat, its ball of yarn, and the price tags.
   Only on computers. Phones and tablets get a calm page where the cat sits still. */
(() => {
  "use strict";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const isPreview = document.documentElement.classList.contains("is-preview");
  const calm = matchMedia("(max-width: 1000px), (hover: none), (prefers-reduced-motion: reduce)"); // same as in site.css
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  /* Runs step(seconds) every frame until it returns false. Calling the result again wakes it up. */
  const loop = (step) => {
    let raf = 0, last = 0;
    const frame = (now) => {
      const dt = clamp((now - last) / 1000, 0.001, 0.033);
      last = now;
      raf = step(dt) ? requestAnimationFrame(frame) : 0;
    };
    return () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  };

  /* ---------- The cat watches you ---------- */
  let cats = [], ballMoving = false;
  const turnHeads = loop((dt) => {
    const k = 1 - Math.exp(-dt * 8.5);
    let moving = false;
    for (const c of cats) {
      c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k;
      if (Math.abs(c.tx - c.x) + Math.abs(c.ty - c.y) > 0.003) moving = true;
      c.el.style.setProperty("--hx", c.x.toFixed(3));
      c.el.style.setProperty("--hy", c.y.toFixed(3));
    }
    return moving;
  });
  const lookAt = (x, y) => {
    if (calm.matches) return;
    for (const c of cats) {
      const r = c.el.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height * 0.42);
      const d = Math.hypot(dx, dy) || 1, pull = Math.min(1, d / 260);
      c.tx = (dx / d) * pull; c.ty = (dy / d) * pull;
    }
    turnHeads();
  };

  /* ---------- Petting ---------- */
  const heart = (x, y) => {
    const n = document.createElement("div");
    n.className = "heart";
    n.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20.500S3.500 15.300 3.500 9.300A4.600 4.600 0 0 1 12 6.900a4.600 4.600 0 0 1 8.500 2.400c0 6-8.500 11.200-8.500 11.200z"/></svg>';
    n.style.left = `${x}px`; n.style.top = `${y}px`;
    document.body.append(n);
    const drift = Math.random() * 60 - 30, size = 0.75 + Math.random() * 0.6;
    n.animate([
      { transform: "translate(-50%, -50%) scale(.2)", opacity: 0 },
      { transform: `translate(calc(-50% + ${drift * 0.4}px), calc(-50% - 34px)) scale(${size})`, opacity: 1, offset: 0.25 },
      { transform: `translate(calc(-50% + ${drift}px), calc(-50% - 120px)) scale(${size}) rotate(${drift * 0.5}deg)`, opacity: 0 },
    ], { duration: 1300, easing: "cubic-bezier(.2, .7, .3, 1)" }).finished.finally(() => n.remove());
  };
  const purr = (cat, ms = 1500) => {
    cat.el.classList.add("is-purring");
    clearTimeout(cat.purrTimer);
    cat.purrTimer = setTimeout(() => cat.el.classList.remove("is-purring"), ms);
  };
  const setupPetting = (cat) => {
    const head = $("[data-cat-head]", cat.el);
    let stroke = 0, at = 0;
    head.addEventListener("pointermove", (e) => {
      if (calm.matches || e.buttons) return;
      if (e.timeStamp - at > 450) stroke = 0;
      at = e.timeStamp;
      stroke += Math.hypot(e.movementX, e.movementY);
      if (stroke < 260) return;
      stroke = 120;
      purr(cat);
      heart(e.clientX, e.clientY - 12);
    });
    head.addEventListener("click", (e) => {
      if (isPreview || calm.matches) return;
      purr(cat, 1900);
      [0, 130, 260].forEach((ms) => setTimeout(() => heart(e.clientX + Math.random() * 50 - 25, e.clientY - 14), ms));
      document.dispatchEvent(new CustomEvent("cm:pet", { detail: cat.el }));
    });
  };

  /* ---------- The ball of yarn: drag it, throw it, and the cat bats it back ---------- */
  const ROLL = 1.15; // how quickly the ball slows down on the ledge
  const setupYarn = () => {
    const el = $("[data-yarn]"), hero = el?.closest(".hero"), thread = $("[data-thread] path");
    const cat = hero && cats.find((c) => hero.contains(c.el));
    if (!cat || isPreview || calm.matches) return;
    const ball = { x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0 }; // y is the height above the ledge
    let W = 0, H = 0, r = 0, rest = 0, pawL = 0, pawR = 0, held = null, touched = false, seen = true, nextBat = 0;

    const measure = () => {
      const h = hero.getBoundingClientRect(), c = cat.el.getBoundingClientRect();
      W = h.width; H = h.height; r = el.offsetWidth / 2;
      pawL = c.left - h.left + c.width * 0.25; pawR = c.left - h.left + c.width * 0.75;
      rest = Math.max(r + 14, pawL - r * 3);
    };
    const draw = () => {
      const floor = H - 2, up = H - ball.y - r;
      el.style.transform = `translate3d(${(ball.x - r).toFixed(1)}px, ${(-ball.y).toFixed(1)}px, 0) rotate(${ball.turn.toFixed(3)}rad)`;
      thread.setAttribute("d", `M-10 ${floor}C${(ball.x * 0.6).toFixed(1)} ${floor} ${(ball.x - r * 1.4 - ball.y * 0.2).toFixed(1)} ${floor} ${(ball.x - r * 0.5).toFixed(1)} ${(up + r * 0.84).toFixed(1)}`);
    };
    const bat = () => {
      nextBat = performance.now() + 1000;
      cat.el.classList.remove("is-batting", "is-right");
      cat.el.getBoundingClientRect(); // starts the paw again if it was still moving
      cat.el.classList.add("is-batting");
      cat.el.classList.toggle("is-right", ball.x > (pawL + pawR) / 2);
      setTimeout(() => {
        if (held) return;
        ball.vx = -(W * 0.45 + Math.random() * W * 0.4);
        ball.vy = 420 + Math.random() * 320;
        ball.spin = ball.vx / r;
        roll();
      }, 130);
      setTimeout(() => cat.el.classList.remove("is-batting", "is-right"), 460);
    };
    const roll = loop((dt) => {
      if (!el.isConnected) return (ballMoving = false); // the page was switched
      if (!held) {
        ball.vy -= 2600 * dt;
        ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.turn += ball.spin * dt;
        if (ball.y <= 0) {
          ball.y = 0;
          ball.vy = ball.vy < -150 ? -ball.vy * 0.5 : 0;
          ball.vx *= Math.exp(-dt * ROLL);
          ball.spin = ball.vx / r;
        }
        if (ball.y > H - r * 2) { ball.y = H - r * 2; ball.vy = -Math.abs(ball.vy) * 0.4; }
        if (ball.x < r && ball.vx < 0) { ball.x = r; ball.vx *= -0.7; }
        if (ball.x > W - r && ball.vx > 0) { ball.x = W - r; ball.vx *= -0.7; }
        const inReach = ball.y < r * 1.3 && ball.x > pawL - r * 1.2 && ball.x < pawR + r;
        if (touched && inReach && Math.abs(ball.vx) < 1300 && performance.now() > nextBat) bat();
      }
      draw();
      ballMoving = seen && (!!held || ball.y > 0 || ball.vy !== 0 || Math.abs(ball.vx) > 7); // once it's off screen, the cats watch the cursor again
      if (ballMoving) { const h = hero.getBoundingClientRect(); lookAt(h.left + ball.x, h.top + H - ball.y - r); }
      return ballMoving;
    });

    const spot = (e) => { const h = hero.getBoundingClientRect(); return { x: e.clientX - h.left, y: H - (e.clientY - h.top) - r }; };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const p = spot(e);
      held = { dx: ball.x - p.x, dy: ball.y - p.y, x0: ball.x, y0: ball.y, far: 0, t: e.timeStamp };
      ball.vx = ball.vy = ball.spin = 0;
      touched = true;
      el.classList.add("is-held");
      roll();
    });
    el.addEventListener("pointermove", (e) => {
      if (!held) return;
      const p = spot(e), x = clamp(p.x + held.dx, r, W - r), y = clamp(p.y + held.dy, 0, H - r * 2);
      const dt = Math.max(0.004, (e.timeStamp - held.t) / 1000);
      ball.vx += ((x - ball.x) / dt - ball.vx) * 0.45; ball.vy += ((y - ball.y) / dt - ball.vy) * 0.45;
      ball.turn += (x - ball.x) / r;
      ball.x = x; ball.y = y; held.t = e.timeStamp;
      held.far = Math.max(held.far, Math.hypot(x - held.x0, y - held.y0));
    });
    const drop = (e) => {
      if (!held) return;
      if (held.far < 6) { ball.vx = (Math.random() < 0.5 ? -1 : 1) * 320; ball.vy = 720; } // a tap makes it hop
      else if (e.timeStamp - held.t > 80) ball.vx = ball.vy = 0; // held still before letting go
      ball.vx = clamp(ball.vx, -2600, 2600); ball.vy = clamp(ball.vy, -2600, 2200);
      ball.spin = ball.vx / r;
      held = null;
      el.classList.remove("is-held");
      roll();
    };
    el.addEventListener("pointerup", drop);
    el.addEventListener("pointercancel", drop);

    measure();
    ball.x = -r;
    ball.vx = (rest + r) * ROLL; // rolls in from the side and stops right by the cat
    draw();
    el.classList.add("is-ready");
    setTimeout(roll, 700);
    new ResizeObserver(() => {
      const before = rest;
      measure();
      if (!touched && !ballMoving && Math.abs(ball.x - before) < 20) ball.x = rest;
      ball.x = Math.min(ball.x, W - r);
      draw();
    }).observe(hero);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) roll(); else ballMoving = false; }).observe(hero);
  };

  /* ---------- Price tags swing ---------- */
  let tags = [];
  const swing = loop((dt) => {
    let moving = false;
    for (const t of tags) {
      if (!t.held) {
        t.v += (-52 * t.a - 2.1 * t.v) * dt;
        t.a += t.v * dt;
        if (Math.abs(t.a) + Math.abs(t.v) > 0.03) moving = true; else t.a = t.v = 0;
      }
      t.hold.style.setProperty("--swing", `${t.a.toFixed(3)}deg`);
    }
    return moving;
  });
  const nudge = (t, v) => {
    if (calm.matches || t.held) return;
    t.v = clamp(t.v + v, -75, 75);
    swing();
  };
  const setupTag = (t) => {
    const angle = (e) => {
      const hook = t.hold.querySelector(".tag-hook").getBoundingClientRect(); // it swings from a bit past the middle of this
      return (-Math.atan2(e.clientX - (hook.left + hook.width / 2), Math.max(24, e.clientY - hook.top - hook.height * 0.55)) * 180) / Math.PI;
    };
    t.el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") nudge(t, e.movementX < 0 ? 34 : -34); });
    t.el.addEventListener("pointerdown", (e) => {
      if (isPreview || calm.matches || e.button) return;
      t.el.setPointerCapture(e.pointerId);
      t.held = { off: t.a - angle(e), t: e.timeStamp, far: 0 };
      t.v = 0;
    });
    t.el.addEventListener("pointermove", (e) => {
      if (!t.held) return;
      const a = clamp(angle(e) + t.held.off, -64, 64), dt = Math.max(0.004, (e.timeStamp - t.held.t) / 1000);
      t.v += ((a - t.a) / dt - t.v) * 0.4;
      t.held.far += Math.abs(a - t.a);
      t.a = a; t.held.t = e.timeStamp;
      t.hold.style.setProperty("--swing", `${a.toFixed(3)}deg`);
    });
    const release = (e) => {
      if (!t.held) return;
      const tap = t.held.far < 3 && e.type === "pointerup";
      t.held = null;
      t.v = clamp(t.v, -320, 320);
      if (tap) t.v = 70;
      swing();
    };
    t.el.addEventListener("pointerup", release);
    t.el.addEventListener("pointercancel", release);
  };

  /* ---------- Start ---------- */
  const mount = () => {
    ballMoving = false;
    cats = $$("[data-cat]").map((el) => ({ el, x: 0, y: 0, tx: 0, ty: 0 }));
    tags = $$("[data-tag]").map((el) => ({ el, hold: el.parentElement, a: 0, v: 0, held: null }));
    cats.forEach(setupPetting);
    tags.forEach(setupTag);
    setupYarn();
  };
  const aim = (e) => { if (!ballMoving) lookAt(e.clientX, e.clientY); };
  addEventListener("pointermove", aim, { passive: true });
  addEventListener("pointerdown", aim, { passive: true });
  // While someone fills in a form, the cat watches what they type.
  const read = (e) => {
    if (!e.target.matches?.("input:not([type=radio]), textarea")) return;
    const r = e.target.getBoundingClientRect();
    lookAt(r.left + Math.min(r.width, 24 + (e.target.value.length % 60) * 9), r.top + r.height / 2);
  };
  addEventListener("focusin", read);
  addEventListener("input", read);

  let scrollLast = scrollY;
  addEventListener("scroll", () => {
    const dy = scrollY - scrollLast;
    scrollLast = scrollY;
    tags.forEach((t, i) => nudge(t, clamp(dy * 0.16, -9, 9) * (i % 2 ? -1 : 1)));
  }, { passive: true });

  globalThis.CMPlay = {
    mount,
    calm,
    swingIn: (box) => tags.filter((t) => box.contains(t.el)).forEach((t) => nudge(t, 46)),
    purr: () => cats.forEach((c) => purr(c, 3200)),
  };
})();
