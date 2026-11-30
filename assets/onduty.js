/* OnDuty landing: the live phone in the hero, the story phones and the recipes. No dependencies. */
(function () {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (r, s) => (s === undefined ? document.querySelector(r) : r.querySelector(s));
  const $$ = (r, s) => [...(s === undefined ? document.querySelectorAll(r) : r.querySelectorAll(s))];
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  // the app's no-bounce .spring(duration: 0.3), close enough as an ease-out
  const settle = t => 1 - Math.pow(1 - t, 4);
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* Times of day in the visitor's own 12- or 24-hour style, with a two-digit hour and no AM/PM,
     as the iPhone draws its status bar and its alarm clock. */
  const hm = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
  const clockText = d => hm.formatToParts(d).filter(p => p.type !== "dayPeriod").map(p => p.value).join("").trim();
  const hms = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const secondsText = d => hms.formatToParts(d).filter(p => p.type !== "dayPeriod").map(p => p.value).join("").trim();
  const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
  const lockDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const duration = s => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);

  /* ---------- one phone: every OnDuty screen the page shows, in one component ---------- */
  function Device(wrap, opts = {}) {
    const dev = $(wrap, ".dev"), scr = $(dev, ".scr"), q = s => $(scr, s);
    let timers = [], frames = [], ticker = 0, fixed = null, visible = false;
    const later = (ms, fn) => { const id = setTimeout(fn, reduce ? 0 : ms); timers.push(id); return id; };
    const tween = (dur, fn, done) => {
      if (reduce) { fn(1); if (done) done(); return; }
      const t0 = performance.now();
      const step = now => { const k = clamp((now - t0) / dur); fn(k); if (k < 1) frames.push(requestAnimationFrame(step)); else if (done) done(); };
      frames.push(requestAnimationFrame(step));
    };
    function clear() {
      timers.forEach(clearTimeout); frames.forEach(cancelAnimationFrame); clearInterval(cycleId);
      timers = []; frames = []; cycleId = 0;
    }

    /* screens: the next one fades in over the one before, which stays opaque until it is covered */
    let cur = $(scr, ".s.on");
    function show(name, instant) {
      const next = q(`[data-s="${name}"]`);
      if (next === cur) return;
      const prev = cur; cur = next;
      if (instant) {
        scr.classList.add("instant");
        $$(scr, ".s").forEach(s => s.classList.remove("on", "was"));
        next.classList.add("on");
        void scr.offsetWidth; scr.classList.remove("instant");
        return;
      }
      $$(scr, ".s.was").forEach(s => { if (s !== prev) s.classList.remove("was"); });
      if (prev) { prev.classList.add("was"); prev.classList.remove("on"); }
      next.classList.add("on");
      setTimeout(() => { if (prev && prev !== cur) prev.classList.remove("was"); }, 330);
    }

    /* the status bar clock (and the ringing clock) at the visitor's time, or at a scene's fixed time */
    const nowEl = q("[data-now]"), clockEl = q("[data-clock]");
    function tick() {
      const t = fixed || clockText(new Date());
      if (nowEl.textContent !== t) nowEl.textContent = t;
      if (!fixed && clockEl.textContent !== t) clockEl.textContent = t;
    }
    function setTime(t) { fixed = t; if (t) { nowEl.textContent = t; clockEl.textContent = t; } else tick(); }
    function run(on) {
      visible = on; clearInterval(ticker); ticker = 0;
      if (on) { tick(); ticker = setInterval(tick, 1000); }
    }
    new IntersectionObserver(es => es.forEach(e => run(e.isIntersecting))).observe(wrap);

    /* ringing */
    const ring = q('[data-s="ring"]');
    function ringing(o) {
      q("[data-title]").textContent = o.title || "Checkout down";
      q("[data-since]").textContent = o.since;
      if (o.clock) setTime(o.clock); else setTime(null);
      reset();
      ring.classList.add("ringing");
      show("ring", o.instant);
    }

    /* slide to stop: RingingView's numbers. 370 pt track, 88 pt knob, 274 pt of travel, 85 % to complete */
    const slide = q("[data-slide]"), knob = q("[data-knob]"), lab = q("[data-lab]"), touch = $(slide, ".touch");
    const TRAVEL = 274;
    let pos = 0, drag = null, busy = false, armed = false;
    function place(p) {
      pos = p;
      const x = (p * TRAVEL).toFixed(2);
      knob.style.transform = touch.style.transform = `translateX(${x}px)`;
      lab.style.opacity = busy ? 1 : Math.max(1 - p * 1.6, 0);
      const a = p >= .85;
      if (a !== armed) {
        armed = a; knob.classList.toggle("armed", a);
        if (opts.onArm) opts.onArm(a);
        if (a && drag && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* not allowed */ } }
      }
    }
    function reset() { busy = false; lab.textContent = "slide to stop"; slide.classList.remove("auto", "nudge"); place(0); }
    function springBack() { const from = pos; tween(300, k => place(from * (1 - settle(k)))); }
    function complete() {
      if (busy) return;
      const from = pos; busy = true; lab.textContent = "Stopping…"; lab.style.opacity = 1;
      ring.classList.remove("ringing");
      tween(120 * (1 - from) + 1, k => place(from + (1 - from) * easeOut(k)), () => { if (opts.onDone) opts.onDone(); });
    }
    function tapNudge() {
      if (busy) return;
      tween(150, k => place(easeOut(k) * 18 / TRAVEL), () => later(200, springBack));
    }
    function nudge() { if (!busy && !drag && pos === 0) restart(slide, "nudge"); }
    function autoSlide(dur, done) {
      slide.classList.add("auto");
      tween(dur, k => place(easeInOut(k)), () => { slide.classList.remove("auto"); complete(); if (done) done(); });
    }
    if (opts.live) {
      knob.addEventListener("pointerdown", e => {
        if (busy) return;
        e.preventDefault(); e.stopPropagation();
        knob.setPointerCapture(e.pointerId);
        slide.classList.remove("nudge"); frames.forEach(cancelAnimationFrame); frames = [];
        drag = { x: e.clientX, p0: pos, k: scr.getBoundingClientRect().width / 402, moved: 0 };
        if (opts.onTouch) opts.onTouch();
      });
      knob.addEventListener("pointermove", e => {
        if (!drag) return;
        const dx = e.clientX - drag.x;
        drag.moved = Math.max(drag.moved, Math.abs(dx));
        place(clamp(drag.p0 + dx / (TRAVEL * drag.k)));
      });
      const release = () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (d.moved < 6) { tapNudge(); return; }
        if (pos >= .85) complete(); else springBack();
      };
      knob.addEventListener("pointerup", release);
      knob.addEventListener("pointercancel", release);
      knob.addEventListener("lostpointercapture", release);
      // a tap on the track nudges the knob to show it moves
      slide.addEventListener("pointerdown", e => { if (e.target === knob) return; if (opts.onTouch) opts.onTouch(); tapNudge(); });
      // Enter, Space or the right arrow complete it, as the app's VoiceOver action does
      knob.addEventListener("keydown", e => {
        if (!["Enter", " ", "ArrowRight"].includes(e.key)) return;
        e.preventDefault(); if (opts.onTouch) opts.onTouch(); complete();
      });
      knob.addEventListener("click", e => e.preventDefault());
    } else {
      knob.tabIndex = -1;
    }

    /* Home: "On / duty." and the LAST ALARM card */
    const pstop = q("[data-pstop]"), tile = q("[data-tile]"), act = q("[data-act]"), newEl = q("[data-new]");
    function home(o, arrive) {
      q("[data-cap]").textContent = o.cap || "Last alarm";
      q("[data-proj]").textContent = o.proj;
      q("[data-tstate]").textContent = o.state || "";
      q("[data-ttime]").textContent = o.time;
      q("[data-topic]").textContent = o.topic;
      tile.classList.toggle("amber", o.kind === "amber");
      tile.classList.toggle("read", !!o.read);
      pstop.classList.toggle("urgent", o.stop === "urgent");
      pstop.classList.toggle("breathe", o.stop !== "urgent");
      act.classList.toggle("on", !!o.act);
      if (newEl.textContent !== o.count) { newEl.textContent = o.count; if (arrive) restart(newEl, "roll"); }
      if (arrive) restart(tile, "arrive");
    }

    /* the alarm's ticket */
    const ticket = q('[data-s="ticket"]'), tk = q("[data-tk]");
    q("[data-date]").textContent = dayMonth.format(new Date());
    q("[data-lkdate]").textContent = lockDate.format(new Date());
    function openTicket(instant) {
      ticket.classList.remove("play"); tk.classList.remove("play");
      show("ticket", instant);
      if (!instant) { void tk.offsetWidth; ticket.classList.add("play"); tk.classList.add("play"); }
    }
    /* the ticket's own route: when it was sent, each step's time, and when it was answered; "Open
       link" only when the alert sent a link, as the app draws it (AlarmDetailView's DetailBar) */
    const linkBtn = q("[data-link]");
    function fillTicket(o) {
      q("[data-tktime]").textContent = o.time;
      $$(scr, "[data-dur]").forEach((el, k) => (el.textContent = o.durs[k]));
      q("[data-sent]").textContent = o.sent;
      q("[data-onit]").textContent = o.onit;
      linkBtn.hidden = !o.link;
    }

    /* the lock screen at the visitor's own time, before the alarm lights it */
    function lock(t) {
      setTime(t);
      q("[data-lktime]").textContent = t;
      show("lock", !cur || cur.dataset.s === "lock");
    }

    /* History: the tabs step through the projects; tiles outside the filter fade, the rest close up */
    const tabs = $$(scr, ".hs-tabs span"), rule = q("[data-rule]"), tiles = $$(scr, ".hs-list .tile");
    const FILTER = [null, "Payments", "Website", "Backups"];
    let cycleId = 0, fi = 0;
    function filter(i) {
      fi = i;
      tabs.forEach((t, k) => t.classList.toggle("on", k === i));
      const t = tabs[i], move = () => { rule.style.width = t.offsetWidth + "px"; rule.style.transform = `translateX(${t.offsetLeft}px)`; };
      if (reduce) { rule.style.opacity = 0; setTimeout(() => { move(); rule.style.opacity = 1; }, 200); } else move();
      let y = 0;
      tiles.forEach(el => {
        const keep = !FILTER[i] || el.dataset.p === FILTER[i];
        if (keep) { el.style.transform = `translateY(${y}px)`; el.style.opacity = 1; y += 85; }
        else el.style.opacity = 0;
      });
    }
    function history(play) {
      setTime("14:54");
      show("hist", !play);
      filter(0);
      if (play) cycleId = setInterval(() => filter((fi + 1) % FILTER.length), 1800);
    }

    /* the lock screen: the island says Silent, then the alarm rings anyway, with Silent still on
       the island for over a second, so one frame shows both */
    function lockThenRing(play) {
      setTime("03:14");
      show("lock", !play);
      if (!play) return;
      later(400, () => dev.classList.add("isl"));
      later(1500, () => ringing({ clock: "03:14", since: "03:14" }));
      later(2700, () => dev.classList.remove("isl"));
    }

    /* the story scenes */
    const RESULT = {
      curl: { kind: "ember", proj: "Payments", topic: "Checkout down" },
      gha: { kind: "amber", proj: "CI · Build failed", topic: "acme/web" },
      grafana: { kind: "ember", proj: "Infra", topic: "DB disk 95%" },
      kuma: { kind: "ember", proj: "Website", topic: "api.example.com is down" }
    };
    const QUIET = { cap: "Last alarm", proj: "Payments", time: "Yesterday", topic: "Refunds are slow", kind: "amber", count: "4 new", stop: "breathe", act: false };
    function arrival(key) {
      const r = RESULT[key] || RESULT.curl, loud = r.kind === "ember";
      home({ cap: loud ? "Now" : "Last alarm", proj: r.proj, state: loud ? "· Now" : "", time: "03:14", topic: r.topic, kind: r.kind, count: "5 new", stop: loud ? "urgent" : "breathe", act: loud }, true);
    }
    let sceneNo = -1, recipe = "curl";
    function scene(n, play) {
      clear(); sceneNo = n; dev.classList.remove("isl"); ring.classList.remove("ringing");
      if (n === 0) {
        setTime("03:14"); home(QUIET); show("home", !play);
        if (play) later(900, () => arrival(recipe));
      } else if (n === 1) {
        lockThenRing(play);
      } else if (n === 2) {
        ringing({ clock: "03:15", since: "03:14", instant: !play });
        if (play) later(900, () => autoSlide(1500, () => {
          if (opts.onAnswer) opts.onAnswer();
          later(300, () => openTicket());
        }));
      } else {
        history(play);
      }
    }
    function setRecipe(key) { recipe = key; if (sceneNo === 0) { clear(); arrival(key); } }

    return { show, ringing, reset, nudge, home, lock, ticket: fillTicket, openTicket, scene, setRecipe, clear, setTime, isBusy: () => busy, slide, knob };
  }

  /* ---------- hero: curl types, the phone lights and rings until the visitor slides ---------- */
  const hero = $("[data-hero]"), heroWrap = $('[data-dev="hero"]');
  const story = $("[data-story]");
  // a pristine copy of the phone for the story, taken before the hero's phone starts changing
  const DEV_HTML = $(heroWrap, ".dev").outerHTML;
  const typed = $("[data-typed]"), out = $("[data-out]"), term = $("[data-term]"), stopEl = $("[data-stop]");
  const hint = $("[data-hint]"), rep = $("[data-heroRep]"), again = $("[data-again]");
  const CMD = typed.textContent;
  // The whole command is always laid out and only the part not typed yet is hidden, so the block
  // has its final size from the first frame and nothing around it moves while it types (it grew
  // from one line to two and, centred on phones, slid sideways). The caret sits between the two
  // parts and takes no room of its own (its negative margin in onduty.css).
  const typedDone = document.createElement("span"), typedRest = document.createElement("span");
  typedRest.className = "rest";
  typed.textContent = "";
  typed.append(typedDone, $(term, ".caret"), typedRest);
  const typeTo = n => { typedDone.textContent = CMD.slice(0, n); typedRest.textContent = CMD.slice(n); };
  typeTo(CMD.length);
  const HINT = "Slide to stop. On a real alarm, that means On it.";
  // the curl plays twice at most; after that the phone stays ringing with the stop beating
  let engaged = false, ringAt = new Date(), loop = [], loops = 0, nudged = false, heroOn = true;
  const MAX_LOOPS = 2;
  let sayTimer = 0;
  function say(t) {
    if (hint.dataset.say === t) return;
    hint.dataset.say = t; clearTimeout(sayTimer);
    if (reduce) { hint.textContent = t; return; }
    hint.style.opacity = 0;
    sayTimer = setTimeout(() => { hint.textContent = t; hint.style.transition = "opacity .5s ease"; hint.style.opacity = 1; setTimeout(() => (hint.style.transition = ""), 520); }, 260);
  }
  hint.dataset.say = HINT; hint.textContent = HINT;
  const setState = s => { hero.dataset.state = s; };
  const loopLater = (ms, fn) => loop.push(setTimeout(fn, ms));
  const clearLoop = () => { loop.forEach(clearTimeout); loop = []; };

  const phone = Device(heroWrap, {
    live: true,
    onTouch: engage,
    onArm: a => say(a ? "Let go." : HINT),
    onDone: answered
  });

  function light() {
    ringAt = new Date();
    phone.ringing({ since: clockText(ringAt) });
    setState("ring");
    stopEl.className = "stop urgent";
    if (!engaged && !reduce && loops < MAX_LOOPS) loopLater(6200, () => { if (!engaged && heroOn) cycle(); });
    maybeNudge();
  }
  function cycle() {
    clearLoop();
    loops++;
    setState("idle");
    phone.lock(clockText(new Date()));
    typeTo(0); out.classList.add("off"); term.classList.add("typing");
    // the first run is quick, so the phone rings at about 1.6 s, as its fade-in ends; a later run
    // takes its time
    const first = loops === 1, perChar = first ? 22 : 35;
    let i = 0;
    const type = () => {
      if (i <= CMD.length) { typeTo(i++); loopLater(perChar, type); return; }
      loopLater(160, () => { term.classList.remove("typing"); out.classList.remove("off"); });
      loopLater(first ? 350 : 600, light);
    };
    loopLater(first ? 150 : 500, type);
  }
  function engage() {
    if (engaged) return;
    engaged = true;
    if (hero.dataset.state === "idle") { clearLoop(); typeTo(CMD.length); term.classList.remove("typing"); out.classList.remove("off"); light(); }
    else clearLoop();
  }
  function answered() {
    engaged = true; clearLoop();
    const secs = Math.max(1, Math.round((Date.now() - ringAt.getTime()) / 1000));
    setState("answered");
    stopEl.className = "stop breathe";
    say(`On it after ${duration(secs)}. Every repeat is cancelled.`);
    $$(rep, "s").forEach((s, k) => (s.textContent = clockText(new Date(ringAt.getTime() + (k + 1) * 5 * 60000))));
    rep.classList.remove("done"); rep.hidden = false; again.hidden = false;
    setTimeout(() => rep.classList.add("done"), reduce ? 0 : 420);
    // On it opens that alarm's ticket, as the app does: sent 1 s before the phone had it, 2 s to
    // the alarm, then the visitor's own time to answer
    const sent = new Date(ringAt.getTime() - 3000), onit = new Date(ringAt.getTime() + secs * 1000);
    phone.ticket({ time: clockText(sent), durs: ["1 s", "2 s", duration(secs)], sent: secondsText(sent), onit: secondsText(onit), link: false });
    setTimeout(() => phone.openTicket(), reduce ? 0 : 300);
  }
  again.addEventListener("click", () => {
    rep.hidden = true; again.hidden = true; rep.classList.remove("done");
    say(HINT);
    light();
    phone.knob.focus({ preventScroll: true });
  });
  $(heroWrap, ".dev").addEventListener("pointerenter", engage);
  phone.knob.addEventListener("focus", engage);

  // teach the slide once it is on screen: the knob nudges 18 px twice
  function maybeNudge() {
    if (nudged || reduce || hero.dataset.state !== "ring") return;
    const r = phone.slide.getBoundingClientRect();
    if (r.top > 0 && r.bottom < innerHeight) { nudged = true; setTimeout(() => phone.nudge(), 500); }
  }
  addEventListener("scroll", maybeNudge, { passive: true });

  // pause the loop while the hero is off screen
  new IntersectionObserver(es => es.forEach(e => {
    heroOn = e.isIntersecting;
    if (!heroOn && !engaged) { clearLoop(); if (hero.dataset.state === "idle") { typeTo(CMD.length); term.classList.remove("typing"); out.classList.remove("off"); light(); } }
    else if (heroOn && !engaged && !reduce && loops < MAX_LOOPS && hero.dataset.state === "ring") { clearLoop(); loopLater(3000, () => { if (!engaged && heroOn) cycle(); }); }
  })).observe(hero);

  if (reduce) { light(); } else { cycle(); }

  /* size: on wide screens the phone takes the height the stage leaves under the header once the hint
     and the room kept for the answer's payoff (the repeats, Ring again) are counted, so the phone and
     that payoff are both on the first screen of a laptop window (1280 x 720, 1470 x 830) */
  const wide = () => innerWidth >= 900;
  const heroHead = $(hero, ".site"), heroStage = $("[data-stage]"), hintCol = $(hero, ".hintcol");
  function sizeHero() {
    let h = Math.min(620, innerWidth * 1.52);
    if (wide()) {
      const px = (el, prop) => parseFloat(getComputedStyle(el)[prop]) || 0;
      const room = innerHeight - heroHead.offsetHeight - px(heroStage, "paddingBottom") - px(hintCol, "marginTop") - hintCol.offsetHeight;
      h = clamp(room, 420, 660);
    }
    heroWrap.style.setProperty("--s", (h / 894).toFixed(4));
  }

  /* ---------- story: four chapters beside one phone ---------- */
  const steps = $$(story, ".step"), dots = $$(story, ".dots i"), sticky = $(story, ".sticky");
  const stepRep = $("[data-stepRep]");
  const strike = on => { if (on) { stepRep.classList.remove("done"); void stepRep.offsetWidth; stepRep.classList.add("done"); } else stepRep.classList.remove("done"); };
  function mount(wrap, opts) {
    wrap.innerHTML = DEV_HTML;
    wrap.inert = true;
    return Device(wrap, opts);
  }
  const storyWrap = $(story, '[data-dev="story"]');
  const storyDev = mount(storyWrap, { onAnswer: () => strike(true) });
  const storyH = () => clamp(innerHeight - 160, 400, 660);
  storyDev.scene(0, false);

  const inline = $$(story, ".devwrap.inline").map(w => {
    const n = +w.dataset.scene, d = mount(w, { onAnswer: n === 2 ? () => strike(true) : null });
    d.scene(n, false);
    new IntersectionObserver(es => es.forEach(e => {
      if (wide()) return;
      if (n === 2) strike(false);
      d.scene(n, e.isIntersecting);
    }), { rootMargin: "-25% 0px -25% 0px" }).observe(w);
    return { w, d, n };
  });

  let cur = -1, live = false;
  steps.forEach(st => { st.style.setProperty("--sb", st.dataset.bg); st.style.setProperty("--sf", st.dataset.fg); st.style.setProperty("--ss", st.dataset.sub); });
  function syncStory() {
    if (!wide()) { if (live) { live = false; sticky.classList.remove("live"); storyDev.clear(); } cur = -1; return; }
    const line = innerHeight * .5;
    let n = 0;
    steps.forEach((s, i) => { if (s.getBoundingClientRect().top < line) n = i; });
    const inView = steps[0].getBoundingClientRect().top < innerHeight * .7 && story.getBoundingClientRect().bottom > innerHeight * .3;
    if (inView !== live) {
      live = inView; sticky.classList.toggle("live", live);
      if (!live) { storyDev.clear(); cur = -1; return; }
    }
    if (!live || n === cur) return;
    cur = n;
    dots.forEach((d, i) => d.classList.toggle("on", i === n));
    const ds = steps[n].dataset;
    story.style.setProperty("--bg", ds.bg); story.style.setProperty("--fg", ds.fg); story.style.setProperty("--sub", ds.sub);
    if (n === 2) strike(false);
    storyDev.scene(n, true);
  }
  addEventListener("scroll", syncStory, { passive: true });

  /* ---------- wide screens: one chapter per swipe, as Detent's story moves ----------
     A chapter taller than the window first shows its own end, so nothing is skipped. */
  let animating = false, target = 0, glideId = 0;
  let lastWheel = -1e4, lastDir = 0, lastFresh = -1e4, peak = 0, recent = [], used = false;
  function glide(to, dur = 760) {
    const moving = animating, curve = moving ? easeOut : easeInOut;
    if (moving) dur = 640;
    const from = scrollY, t0 = performance.now(), id = ++glideId;
    animating = true; target = to;
    const go = now => {
      if (id !== glideId) return; // a newer swipe took over
      const k = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + (to - from) * curve(k));
      if (k < 1) requestAnimationFrame(go); else { animating = false; syncStory(); }
    };
    requestAnimationFrame(go);
  }
  function pageTarget(dir, y) {
    const max = document.documentElement.scrollHeight - innerHeight;
    const secs = steps.map(el => {
      const r = el.getBoundingClientRect(), top = Math.min(max, Math.round(r.top + scrollY));
      return { top, end: Math.min(max, Math.max(top, Math.round(r.bottom + scrollY - innerHeight))) };
    });
    const first = secs[0].top, last = secs[secs.length - 1];
    if (dir > 0) {
      if (y < first - 2) {
        // from the hero into chapter 1; a window too short for the slider first shows the slider
        const bottom = phone.slide.getBoundingClientRect().bottom + scrollY;
        return bottom > y + innerHeight ? Math.min(first, Math.round(bottom + 16 - innerHeight)) : first;
      }
      let i = 0; secs.forEach((c, k) => { if (c.top <= y + 2) i = k; });
      if (secs[i].end > y + 2) return secs[i].end;
      return i < secs.length - 1 ? secs[i + 1].top : null;                    // past the last: scroll on
    }
    if (y > last.end + 2) return y < last.end + innerHeight * .95 ? last.end : null;
    if (y <= first + 2) return y > 2 && first <= innerHeight * 1.5 ? 0 : null; // from chapter 1 back to the hero
    let i = 0; secs.forEach((c, k) => { if (c.top < y - 2) i = k; });
    return y <= secs[i].end + 2 ? secs[i].top : secs[i].end;
  }
  /* A trackpad keeps sending a swipe's momentum after the fingers lift. A new swipe is a pause,
     a turn the other way, or a rise out of a dip in that momentum (Detent's detector). */
  addEventListener("wheel", e => {
    if (!wide() || reduce || e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    const now = e.timeStamp, a = Math.abs(e.deltaY), dir = Math.sign(e.deltaY), gap = now - lastWheel;
    lastWheel = now;
    if (!dir || (gap <= 160 && dir !== lastDir && a < 4)) { if (used || animating) e.preventDefault(); return; }
    const low = recent.length ? Math.min(...recent) : 0, settled = now - lastFresh > 420;
    const fresh = gap > 160 || dir !== lastDir || (settled && ((gap > 60 && a > 4) || (a > 10 && a > low * 2.5 && low < peak * .5)));
    lastDir = dir;
    if (fresh) { lastFresh = now; used = false; peak = a; recent = [a]; }
    else { peak = Math.max(peak, a); recent.push(a); if (recent.length > 4) recent.shift(); }
    if (used || (animating && !fresh)) { e.preventDefault(); return; }
    const to = pageTarget(dir, animating ? target : scrollY);
    if (to === null) { if (animating) e.preventDefault(); return; }
    e.preventDefault(); used = true; glide(to);
  }, { passive: false });
  addEventListener("keydown", e => {
    if (!wide() || reduce || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("button, a, input, textarea, [role=tab]")) return;
    const dir = ["ArrowDown", "PageDown", " "].includes(e.key) ? 1 : ["ArrowUp", "PageUp"].includes(e.key) ? -1 : 0;
    if (!dir) return;
    if (e.repeat && animating) { e.preventDefault(); return; }
    const to = pageTarget(dir, animating ? target : scrollY);
    if (to !== null) { e.preventDefault(); glide(to); }
  });

  function sizeAll() {
    sizeHero();
    storyWrap.style.setProperty("--s", (storyH() / 894).toFixed(4));
    const iw = Math.min(250, innerWidth * .64);
    inline.forEach(({ w }) => w.style.setProperty("--s", (iw / 422).toFixed(4)));
    placeRule();
    cur = -1; syncStory();
  }

  /* ---------- recipes: tabs, copy, and the phone shows what each one sends ---------- */
  const tabBtns = $$("[data-recipes] [role=tab]"), tabRule = $("[data-tabrule]");
  function placeRule() {
    const t = tabBtns.find(b => b.getAttribute("aria-selected") === "true");
    if (!t) return;
    const move = () => { tabRule.style.width = t.offsetWidth + "px"; tabRule.style.transform = `translateX(${t.offsetLeft}px)`; };
    if (reduce && tabRule.style.width) { tabRule.style.opacity = 0; setTimeout(() => { move(); tabRule.style.opacity = 1; }, 200); } else move();
  }
  function select(btn, focus) {
    tabBtns.forEach(b => {
      const on = b === btn;
      b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1;
      $("#" + b.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) btn.focus();
    placeRule();
    const key = btn.dataset.tab;
    storyDev.setRecipe(key);
    inline[0].d.setRecipe(key);
  }
  tabBtns.forEach((b, i) => {
    b.addEventListener("click", () => select(b));
    b.addEventListener("keydown", e => {
      const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabBtns.length - 1 }[e.key];
      if (k === undefined) return;
      e.preventDefault(); select(tabBtns[(k + tabBtns.length) % tabBtns.length], true);
    });
  });
  if (navigator.clipboard) {
    $$("[data-recipes] .code").forEach(box => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "copy"; b.textContent = "Copy";
      b.setAttribute("aria-label", "Copy");
      b.addEventListener("click", () => {
        const text = box.dataset.copy || $(box, "code").textContent;
        navigator.clipboard.writeText(text).then(() => {
          b.textContent = "Copied"; b.setAttribute("data-done", "");
          setTimeout(() => { b.textContent = "Copy"; b.removeAttribute("data-done"); }, 1600);
        });
      });
      box.appendChild(b);
    });
  }

  /* ---------- privacy: the three statements rise as they come into view ---------- */
  const privacy = $(".privacy");
  privacy.classList.add("ready");
  new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { privacy.classList.add("in"); o.disconnect(); } }), { rootMargin: "0px 0px -20% 0px" }).observe(privacy);

  /* the overscroll below the footer is ember, above the header obsidian (see html.at-end) */
  new IntersectionObserver(es => es.forEach(e => document.documentElement.classList.toggle("at-end", e.isIntersecting))).observe($(".end"));

  addEventListener("resize", sizeAll);
  sizeAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeAll);
})();
