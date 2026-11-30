/* OnDuty landing: the live phone in the hero and the route its request takes, the product panels'
   phones and tabs, the sticky section bar. No dependencies. */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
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
    let timers = [], frames = [], ticker = 0, fixed = null;
    // screen and state changes keep their timing under Reduce Motion: they are cross-fades, which it
    // allows; only the knob's travel (tween) jumps to its end
    const later = (ms, fn) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
    const tween = (dur, fn, done) => {
      if (reduce) { fn(1); if (done) done(); return; }
      const t0 = performance.now();
      const step = now => { const k = clamp((now - t0) / dur); fn(k); if (k < 1) frames.push(requestAnimationFrame(step)); else if (done) done(); };
      frames.push(requestAnimationFrame(step));
    };
    function clear() {
      timers.forEach(clearTimeout); frames.forEach(cancelAnimationFrame);
      timers = []; frames = [];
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
      scr.classList.toggle("from-lock", !!prev && prev.dataset.s === "lock");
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
      clearInterval(ticker); ticker = 0;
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
        // a tick when it arms; only after the visitor has interacted once, or Chrome logs an intervention
        const active = !navigator.userActivation || navigator.userActivation.hasBeenActive;
        if (a && drag && active && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* not allowed */ } }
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
    const lockEl = q('[data-s="lock"]'), focusPill = q(".lk-focus"), lkNote = q("[data-lknote]");
    function lock(t, instant) {
      setTime(t);
      q("[data-lktime]").textContent = t;
      show("lock", instant || !cur || cur === lockEl);
    }

    /* History: the tabs step through the projects; tiles outside the filter fade, the rest close up */
    const tabs = $$(scr, ".hs-tabs span"), rule = q("[data-rule]"), tiles = $$(scr, ".hs-list .tile");
    const FILTER = [null, "Payments", "CI", "Infra"];
    // skip: one tile left out of the list (its place closed up), for an update that has not arrived yet
    function filter(i, instant, skip) {
      tabs.forEach((t, k) => t.classList.toggle("on", k === i));
      const t = tabs[i], move = () => { rule.style.width = t.offsetWidth + "px"; rule.style.transform = `translateX(${t.offsetLeft}px)`; };
      if (reduce && !instant) { rule.style.opacity = 0; setTimeout(() => { move(); rule.style.opacity = 1; }, 200); } else move();
      let y = 0;
      tiles.forEach(el => {
        const keep = el !== skip && (!FILTER[i] || el.dataset.p === FILTER[i]);
        if (keep) { el.style.transform = `translateY(${y}px)`; el.style.opacity = 1; y += 85; }
        else { el.style.opacity = 0; if (el === skip) el.style.transform = "translateY(0px)"; }
      });
    }
    function history(project, play, t) {
      setTime(t || "14:54");
      const was = cur === q('[data-s="hist"]');
      show("hist", !play);
      filter(Math.max(0, FILTER.indexOf(project)), !play && !was);
    }
    /* where a quiet update goes: History opens on All without it, then its amber tile arrives at the top
       and the rest move down a place */
    function arrival() {
      const top = tiles[0];
      setTime("14:42");
      scr.classList.add("instant"); filter(0, true, top); void scr.offsetWidth; scr.classList.remove("instant");
      show("hist");
      later(450, () => { filter(0, false); restart(top, "arrive"); });
    }

    /* the lock screen at night: on silent the island says Silent, in Sleep Focus its pill lights; that
       frame holds for 1.6 s, then the alarm rings anyway, with Silent still on the island for a while.
       Without play it shows that frame still (the note beside the phone says the rest). */
    const cue = m => { if (opts.onCue) opts.onCue(m); };
    function lockThenRing(play, mode) {
      lockEl.classList.remove("quiet"); lkNote.classList.remove("on");
      setTime("03:14");
      q("[data-lktime]").textContent = "03:14";
      show("lock", !play);
      if (!play) {
        focusPill.classList.toggle("hl", mode === "sleep");
        dev.classList.toggle("isl", mode === "silent");
        cue(mode);
        return;
      }
      if (mode === "sleep") {
        later(350, () => { focusPill.classList.add("hl"); cue("sleep"); });
        later(1950, () => ringing({ clock: "03:14", since: "03:14" }));
      } else {
        later(400, () => { dev.classList.add("isl"); cue("silent"); });
        later(2000, () => ringing({ clock: "03:14", since: "03:14" }));
        later(3300, () => dev.classList.remove("isl"));
      }
    }

    /* a quiet update: the lock screen at the afternoon's time, and a banner slides down; nothing rings */
    function quiet(play) {
      setTime("14:42");
      q("[data-lktime]").textContent = "14:42";
      lockEl.classList.add("quiet");
      lkNote.classList.remove("on");
      show("lock", !play);
      if (!play) { lkNote.classList.add("on"); return; }
      // the banner slides down (it has landed by 1 s); 1.6 s later History shows where it went
      later(700, () => lkNote.classList.add("on"));
      later(2600, arrival);
    }

    /* the product panels' scenes */
    const TICKET = { time: "03:14", durs: ["1 s", "2 s", "1 min 3 s"], sent: "03:14:07", onit: "03:15:13" };
    function scene(name, play) {
      clear(); dev.classList.remove("isl"); ring.classList.remove("ringing");
      focusPill.classList.remove("hl"); linkBtn.classList.remove("tap");
      if (name === "quiet") quiet(play);
      else if (name === "silent" || name === "sleep") lockThenRing(play, name);
      else if (name === "repeat") ringing({ clock: "03:19", since: "03:14", instant: !play });
      else if (name === "slide") {
        ringing({ clock: "03:15", since: "03:14", instant: !play });
        if (play && !reduce) later(900, () => autoSlide(1500, () => {
          if (opts.onAnswer) opts.onAnswer();
          later(500, () => { fillTicket({ ...TICKET, link: false }); openTicket(); });
        }));
      } else if (name === "ticket" || name === "link") {
        fillTicket({ ...TICKET, link: name === "link" });
        openTicket(!play);
        if (name === "link" && play && !reduce) later(1700, () => linkBtn.classList.add("tap"));
      } else history(name, play);
    }

    return { show, ringing, reset, nudge, home, lock, ticket: fillTicket, openTicket, scene, clear, setTime, isBusy: () => busy, slide, knob, dev };
  }

  /* ---------- hero: curl types, the request travels, the phone rings until the visitor slides ---------- */
  const hero = $("[data-hero]"), heroWrap = $('[data-dev="hero"]'), stage = $("[data-stage]");
  // a pristine copy of the phone for the product panels, taken before the hero's phone starts changing
  const DEV_HTML = $(heroWrap, ".dev").outerHTML;
  const typed = $("[data-typed]"), out = $("[data-out]"), term = $("[data-term]"), stopEl = $("[data-stop]");
  const hint = $("[data-hint]"), rep = $("[data-heroRep]"), again = $("[data-again]");
  const CMD = typed.textContent;
  // The whole command is always laid out and only the part not typed yet is hidden, so the card has
  // its final size from the first frame and nothing around it moves while it types. The caret sits
  // between the two parts and takes no room of its own (its negative margin in onduty.css).
  const typedDone = document.createElement("span"), typedRest = document.createElement("span");
  typedRest.className = "rest";
  typed.textContent = "";
  typed.append(typedDone, $(term, ".caret"), typedRest);
  const typeTo = n => { typedDone.textContent = CMD.slice(0, n); typedRest.textContent = CMD.slice(n); };
  typeTo(CMD.length);
  const HINT = "Slide to stop. On a real alarm, that means On it.";
  // the curl plays twice at most; after that the phone stays ringing with the stop beating
  let engaged = false, loop = [], loops = 0, nudged = false, heroOn = true;
  // sentAt: when the request left (the Sent hop and the ticket show it); litAt: when the phone began to
  // ring on screen (the visitor's "On it after N s" counts from there). The ticket's route between the
  // two is the demo's sample timing: 1 s to the phone, 2 s to the alarm.
  let sentAt = 0, litAt = Date.now();
  const MAX_LOOPS = 2;
  // under 900 px the request waits at Sent until the phone itself is on screen (onward then runs)
  let started = false, phoneSeen = innerWidth >= 900, waitPhone = null;
  // the H1's stop beats while a ring is actually happening on screen; left alone after the last loop it
  // calms to a slow breath after about 10 s
  let calm = false, calmTimer = 0;
  function stopBeat() { stopEl.className = hero.dataset.state !== "ring" || !heroOn ? "stop" : calm ? "stop breathe" : "stop urgent"; }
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
  const clearLoop = () => { loop.forEach(clearTimeout); loop = []; waitPhone = null; };
  // the waiting lock screen is dimmed like an always-on display until the request reaches the phone
  const lockScr = $(heroWrap, '[data-s="lock"]');
  const wake = on => lockScr.classList.toggle("wake", on);
  // no time on the Sent hop until the request is sent; the hop keeps a real time's width (sizeAll)
  const NO_TIME = "--:--:--";

  /* the route: Sent → Phone → Alarm → (the phone), and On it after the visitor's slide. The cards
     light in that order; the hairline between them is drawn from their real positions. */
  const hopPath = $("[data-hoppath]");
  const hop = Object.fromEntries($$("[data-hop]").map(el => [el.dataset.hop, el]));
  const hopSent = $("[data-hop-sent]"), hopOnit = $("[data-hop-onit]");
  const SEGS = ["s0", "s1", "s2", "s3", "s4", "s5"], segOn = new Set();
  function drawPath() {
    const sr = stage.getBoundingClientRect();
    const R = el => { const r = el.getBoundingClientRect(); return { l: r.left - sr.left, t: r.top - sr.top, r: r.right - sr.left, b: r.bottom - sr.top, cy: (r.top + r.bottom) / 2 - sr.top }; };
    const T = R(term), H = ["sent", "phone", "alarm", "onit"].map(k => R(hop[k])), P = R(heroWrap), K = R(phone.knob), N = R(hint);
    const ax = h => h.l + 18; // the icon's centre
    const rad = 10;
    const elbow = (x, y0, x1, y1) => `M${x} ${y0}V${y1 - rad}Q${x} ${y1} ${x + rad} ${y1}H${x1}`;
    // wide screens lay the hops in one row (straight segments); one column stacks them (elbows)
    const row = Math.abs(H[1].cy - H[0].cy) < 2;
    const side = P.l > H[2].r + 24;
    const d = {
      s0: `M${ax(H[0])} ${T.b}V${H[0].t}`,
      s1: row ? `M${H[0].r} ${H[0].cy}H${H[1].l}` : elbow(ax(H[0]), H[0].b, H[1].l, H[1].cy),
      s2: row ? `M${H[1].r} ${H[1].cy}H${H[2].l}` : elbow(ax(H[1]), H[1].b, H[2].l, H[2].cy),
      // into the phone's side where it sits beside the hops; in one column, down into its top
      s3: side ? `M${H[2].r} ${H[2].cy}H${P.l + 4}` : `M${ax(H[2])} ${H[2].b}V${P.t - 6}`,
      // On it sits under Alarm on wide screens, beside it in one column
      // (rows compared by offsetTop: On it is lowered 6 px until it lights)
      s4: side ? `M${ax(H[2])} ${H[2].b}V${H[3].t}` : hop.onit.offsetTop === hop.alarm.offsetTop ? `M${H[2].r} ${H[2].cy}H${H[3].l}` : "",
      // wide screens: from the hint in the left column to the phone's edge, level with the knob
      s5: side ? `M${Math.round(N.r) + 14} ${K.cy}H${P.l + 4}` : ""
    };
    // On it's hairline has no dashed preview: it only draws once the visitor has answered
    hopPath.innerHTML = SEGS.map(k => d[k] ? `${k === "s4" ? "" : `<path class="base${k === "s5" ? " s5b" : ""}" d="${d[k]}"/>`}<path class="lit${segOn.has(k) ? " on" : ""}" data-seg="${k}" pathLength="1" d="${d[k]}"/>` : "").join("");
  }
  function seg(k, on) {
    if (on) segOn.add(k); else segOn.delete(k);
    const p = $(hopPath, `[data-seg="${k}"]`);
    if (p) p.classList.toggle("on", on);
  }
  function hopsReset() {
    hopPath.classList.add("instant");
    SEGS.forEach(k => seg(k, false));
    Object.values(hop).forEach(el => el.classList.remove("lit"));
    void hopPath.getBoundingClientRect();
    hopPath.classList.remove("instant");
  }
  function hopsAll() {
    hopPath.classList.add("instant");
    ["s0", "s1", "s2", "s3"].forEach(k => seg(k, true));
    ["sent", "phone", "alarm"].forEach(k => hop[k].classList.add("lit"));
    void hopPath.getBoundingClientRect();
    hopPath.classList.remove("instant");
  }
  // lights the route in order and rings the phone at its end. Sent lights with the time it is sent, the
  // one the ticket shows; the Phone hop wakes the lock screen; Alarm turns it into the alarm.
  const RING_IN = 1040, STEP = 260;
  function travel() {
    loopLater(0, () => seg("s0", true));
    loopLater(190, () => { sentAt = Date.now(); hopSent.textContent = secondsText(new Date(sentAt)); hop.sent.classList.add("lit"); });
    const onward = () => {
      [["s1", "phone"], ["s2", "alarm"], ["s3", null]].forEach(([k, h], i) => {
        loopLater(i * STEP, () => seg(k, true));
        if (h) loopLater(i * STEP + 190, () => { hop[h].classList.add("lit"); if (h === "phone") wake(true); });
      });
      loopLater(RING_IN - STEP, light);
    };
    // on a phone the rest waits until the phone is on screen, so the ring happens in view
    loopLater(STEP, () => { if (phoneSeen) onward(); else waitPhone = onward; });
  }

  const phone = Device(heroWrap, {
    live: true,
    onTouch: engage,
    onArm: a => say(a ? "Let go." : HINT),
    onDone: answered
  });

  function light() {
    litAt = Date.now();
    // rung without the route (a touch while it typed, Ring again): it was sent the sample 3 s before
    if (!sentAt) { sentAt = litAt - 3000; hopSent.textContent = secondsText(new Date(sentAt)); }
    hopsAll(); wake(true);
    phone.ringing({ since: clockText(new Date(litAt)) });
    setState("ring");
    clearTimeout(calmTimer); calm = false;
    stopBeat();
    if (!engaged && !reduce && loops < MAX_LOOPS) loopLater(6200, () => { if (!engaged && heroOn) cycle(); });
    else if (!engaged) calmTimer = setTimeout(() => { calm = true; stopBeat(); }, 10000);
    maybeNudge();
  }
  function cycle() {
    started = true;
    clearLoop();
    loops++;
    setState("idle");
    clearTimeout(calmTimer);
    stopBeat();
    phone.lock(clockText(new Date()));
    wake(false);
    hopsReset();
    sentAt = 0; hopSent.textContent = NO_TIME;
    typeTo(0); out.classList.add("off"); term.classList.add("typing");
    // the first run is quick, so the phone rings at about 2.3 s; a later run takes its time
    const first = loops === 1, perChar = first ? 18 : 35, wait = first ? 150 : 500;
    let i = 0;
    const type = () => {
      if (i <= CMD.length) { typeTo(i++); loopLater(perChar, type); return; }
      loopLater(160, () => { term.classList.remove("typing"); out.classList.remove("off"); travel(); });
    };
    loopLater(wait, type);
  }
  function finishTyping() { typeTo(CMD.length); term.classList.remove("typing"); out.classList.remove("off"); }
  function engage() {
    if (engaged) return;
    engaged = true; started = true;
    if (hero.dataset.state === "idle") { clearLoop(); finishTyping(); light(); }
    else clearLoop();
  }
  function answered() {
    engaged = true; clearLoop();
    const secs = Math.max(1, Math.round((Date.now() - litAt) / 1000));
    setState("answered");
    clearTimeout(calmTimer);
    stopBeat();
    // two lines, broken where the sentences are (.hint keeps line breaks)
    say(`On it after ${duration(secs)}.\nEvery repeat is cancelled.`);
    $$(rep, "s").forEach((s, k) => (s.textContent = clockText(new Date(litAt + (k + 1) * 5 * 60000))));
    rep.classList.remove("done"); rep.hidden = false; again.hidden = false;
    setTimeout(() => rep.classList.add("done"), reduce ? 0 : 420);
    hopOnit.textContent = duration(secs);
    seg("s4", true); seg("s5", true);
    setTimeout(() => hop.onit.classList.add("lit"), reduce ? 0 : 200);
    // On it opens that alarm's ticket, as the app does: sent at the Sent hop's time, 1 s to the phone,
    // 2 s to the alarm, then the visitor's own time to answer
    const sent = new Date(sentAt), onit = new Date(sentAt + 3000 + secs * 1000);
    phone.ticket({ time: clockText(sent), durs: ["1 s", "2 s", duration(secs)], sent: secondsText(sent), onit: secondsText(onit), link: false });
    setTimeout(() => phone.openTicket(), reduce ? 0 : 300);
  }
  again.addEventListener("click", () => {
    rep.hidden = true; again.hidden = true; rep.classList.remove("done");
    hop.onit.classList.remove("lit"); seg("s4", false); seg("s5", false);
    say(HINT);
    sentAt = 0;
    light();
    phone.knob.focus({ preventScroll: true });
  });
  $(heroWrap, ".dev").addEventListener("pointerenter", e => { if (e.pointerType === "mouse") engage(); });
  phone.knob.addEventListener("focus", engage);

  // teach the slide as soon as the knob itself is on screen: it nudges 18 px twice
  function maybeNudge() {
    if (nudged || reduce || hero.dataset.state !== "ring") return;
    const r = phone.knob.getBoundingClientRect();
    if (r.top > 0 && r.bottom < innerHeight) { nudged = true; setTimeout(() => phone.nudge(), 500); }
  }

  // pause the loop while the hero is off screen; the stop stops beating there too
  new IntersectionObserver(es => es.forEach(e => {
    heroOn = e.isIntersecting;
    stopBeat();
    if (!started) return;
    if (!heroOn && !engaged) { clearLoop(); if (hero.dataset.state === "idle") { finishTyping(); light(); } }
    else if (heroOn && !engaged && !reduce && loops < MAX_LOOPS && hero.dataset.state === "ring") { clearLoop(); loopLater(3000, () => { if (!engaged && heroOn) cycle(); }); }
  })).observe(hero);

  /* Reduce Motion: the same story in cross-fades. The command is shown whole, the answer fades in,
     the hops light by opacity 260 ms apart, then the lock screen cross-fades to the alarm. */
  // its waiting frame: the lock screen and the whole command, no answer yet
  function quietPrime() {
    setState("idle");
    stopBeat();
    phone.lock(clockText(new Date()), true);
    wake(false);
    hopsReset();
    sentAt = 0; hopSent.textContent = NO_TIME;
    typeTo(CMD.length); out.classList.add("off");
  }
  function quietRun() {
    started = true;
    loops = MAX_LOOPS;
    quietPrime();
    // on a phone the answer and Sent show at once; the ring waits for the phone, as in travel()
    loopLater(phoneSeen ? 500 : 0, () => { out.classList.remove("off"); travel(); });
  }

  // Every width starts on load: on a phone the terminal is in the first viewport, so the curl types, the
  // answer shows and Sent lights there; the rest of the route and the ring wait until the phone itself is
  // on screen (travel), so the visitor sees the lock screen wake and turn into the alarm.
  function start() { if (reduce) quietRun(); else cycle(); }
  start();
  if (!phoneSeen) {
    const seer = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting && e.intersectionRatio >= .34)) return;
      seer.disconnect();
      phoneSeen = true;
      if (waitPhone) { const f = waitPhone; waitPhone = null; f(); }
    }, { threshold: .35 });
    seer.observe(heroWrap);
  }

  /* ---------- product panels: a phone each, and small tabs that step through what it shows ---------- */
  function mount(wrap, opts) {
    wrap.innerHTML = DEV_HTML;
    wrap.inert = true;
    return Device(wrap, opts);
  }
  const notes = Object.fromEntries($$("[data-note]").map(n => [n.dataset.note, n]));
  const strike = (n, on) => { n.classList.remove("done"); if (on) { void n.offsetWidth; n.classList.add("done"); } };
  const devs = {};
  $$("[data-scene]").forEach(w => {
    const name = w.dataset.scene;
    devs[name] = mount(w, {
      onAnswer: name === "answer" ? () => strike(notes.answer, true) : null,
      onCue: name === "ring" ? m => { const n = notes["ring-" + m]; if (n) n.classList.add("on"); } : null
    });
  });

  /* each panel's tabs: the active one's ember underline fills over 5 s, then the next one shows.
     Hover, keyboard focus, being off screen and Reduce Motion pause it; a click hands it to the visitor. */
  function TabSet(list, section, onSelect) {
    const btns = $$(list, "[role=tab]"), vis = $(section, ".prod-vis"), pane = $(section, "[role=tabpanel][aria-labelledby]:not(.rpanel)");
    let idx = 0, manual = reduce, inView = false, hover = false, focus = false;
    list.classList.toggle("manual", manual);
    const sync = () => list.classList.toggle("paused", !inView || hover || focus);
    function select(i, o = {}) {
      idx = (i + btns.length) % btns.length;
      if (o.user && !manual) { manual = true; list.classList.add("manual"); }
      btns.forEach((b, k) => { const on = k === idx; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
      const fill = $(btns[idx], ".tt-fill");
      fill.style.animation = "none"; void fill.offsetWidth; fill.style.animation = "";
      if (pane) pane.setAttribute("aria-labelledby", btns[idx].id);
      if (o.focus) btns[idx].focus();
      onSelect(btns[idx].dataset.k, o.play !== false);
    }
    btns.forEach((b, i) => {
      b.addEventListener("click", () => select(i, { user: true }));
      b.addEventListener("keydown", e => {
        const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: btns.length - 1 }[e.key];
        if (k === undefined) return;
        e.preventDefault(); select(k, { user: true, focus: true });
      });
      $(b, ".tt-fill").addEventListener("animationend", () => { if (!manual && i === idx) select(idx + 1); });
    });
    vis.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { hover = true; sync(); } });
    vis.addEventListener("pointerleave", () => { hover = false; sync(); });
    section.addEventListener("focusin", () => { focus = true; sync(); });
    section.addEventListener("focusout", e => { if (!section.contains(e.relatedTarget)) { focus = false; sync(); } });
    // on a phone the scene starts once its sand card is well on screen (the card, not the phone, which
    // the card may crop)
    const narrow = innerWidth < 900;
    const watch = narrow ? ($(section, ".vis") || vis) : vis;
    // (an observer also fires when its target first touches the viewport, so the ratio is checked);
    // it counts as gone only once it has left the screen entirely
    const T = narrow ? .6 : .35;
    new IntersectionObserver(es => es.forEach(e => {
      const r = e.isIntersecting ? e.intersectionRatio : 0;
      if (!inView && r >= T - .01) { inView = true; sync(); select(idx); } // the scene plays from its start each time it comes into view
      else if (inView && r === 0) { inView = false; sync(); }
    }), { threshold: [0, T] }).observe(watch);
    select(0, { play: false });
    sync();
  }

  // the recipes share one grid cell (onduty.css), so the card keeps the tallest one's height: the ones
  // not shown are hidden with visibility, not taken out of the layout, and nothing moves on a tab change
  const recipePanels = $$(".vis-code .rpanel");
  recipePanels.forEach(p => { p.classList.toggle("off", p.hidden); p.hidden = false; });
  TabSet($('[data-ttabs="send"]'), $("#send"), key => recipePanels.forEach(p => p.classList.toggle("off", p.dataset.panel !== key)));
  TabSet($('[data-ttabs="ring"]'), $("#ring"), (key, play) => {
    // each tab's note; Silent and Sleep Focus show theirs when the island or the pill lights (onCue)
    ["silent", "sleep", "repeat"].forEach(k => notes["ring-" + k].classList.toggle("on", k === key && key === "repeat"));
    devs.ring.scene(key, play);
  });
  TabSet($('[data-ttabs="answer"]'), $("#answer"), (key, play) => {
    strike(notes.answer, false);
    notes.answer.classList.toggle("on", key === "slide");
    devs.answer.scene(key, play);
  });
  TabSet($('[data-ttabs="sort"]'), $("#sort"), (key, play) => devs.sort.scene(key, play));

  if (navigator.clipboard) {
    $$(".vis-code .code").forEach(box => {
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

  /* ---------- the sticky section bar: shows while the product panels are on screen ---------- */
  const ptabs = $("[data-ptabs]"), ptLinks = $$(ptabs, "a"), ptLine = $("[data-ptline]"), ptFill = $("[data-ptfill]");
  const prodSecs = ptLinks.map(a => $(a.getAttribute("href")));
  let ptOn = false, ptCur = -1;
  function placePtLine() {
    const a = ptLinks[ptCur];
    if (!a) return;
    ptLine.style.width = a.offsetWidth + "px";
    ptLine.style.transform = `translateX(${a.offsetLeft}px)`;
  }
  function syncPt() {
    const line = innerHeight * .3;
    const on = prodSecs[0].getBoundingClientRect().top < line && prodSecs[prodSecs.length - 1].getBoundingClientRect().bottom > line;
    if (on !== ptOn) { ptOn = on; ptabs.classList.toggle("on", on); }
    if (!on) return;
    let n = 0;
    prodSecs.forEach((s, i) => { if (s.getBoundingClientRect().top < line) n = i; });
    if (n !== ptCur) {
      ptCur = n;
      ptLinks.forEach((a, i) => { if (i === n) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
      placePtLine();
    }
    const r = prodSecs[n].getBoundingClientRect();
    ptFill.style.transform = `scaleX(${clamp((line - r.top) / r.height).toFixed(3)})`;
  }
  let scrollQueued = false;
  addEventListener("scroll", () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; syncPt(); maybeNudge(); });
  }, { passive: true });

  /* ---------- the route: its connectors draw in order once the cards are on screen (onduty.css) ---------- */
  const route = $("[data-route]");
  if (route) {
    const RT = innerWidth < 900 ? .2 : .5;
    const ro = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting && e.intersectionRatio >= RT - .01)) return;
      ro.disconnect(); route.classList.add("go");
    }, { threshold: RT });
    ro.observe(route);
  }

  /* ---------- sections rise once as they come in ---------- */
  const riser = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    riser.unobserve(e.target);
  }), { rootMargin: "0px 0px -8% 0px" });
  $$("[data-rise]").forEach(el => riser.observe(el));

  /* ---------- sizes: the phones fit the window; the route is redrawn from the cards' real places ---------- */
  // the route's hairline and its dot run from the first icon's centre to the last (offsets, so the cards'
  // rise does not skew them)
  function sizeRoute() {
    if (!route) return;
    const ics = $$(route, ".fm-ic");
    const at = ic => ({ x: ic.offsetParent.offsetLeft + ic.offsetLeft, y: ic.offsetParent.offsetTop + ic.offsetTop });
    const a = at(ics[0]), b = at(ics[ics.length - 1]), dx = b.x - a.x, dy = b.y - a.y;
    route.style.setProperty("--fm-dx", dx + "px"); route.style.setProperty("--fm-dy", dy + "px");
    route.style.setProperty("--fm-lw", Math.max(1, dx) + "px"); route.style.setProperty("--fm-lh", Math.max(1, dy) + "px");
  }
  // the Sent hop keeps a real time's width while it shows no time, so nothing moves when it is sent
  function sizeSent() {
    const keep = hopSent.textContent;
    hopSent.style.minWidth = "";
    hopSent.textContent = secondsText(new Date(2026, 0, 1, 10, 0, 0)).replace(/\d/g, "0");
    const w = hopSent.getBoundingClientRect().width;
    hopSent.textContent = keep;
    hopSent.style.minWidth = Math.ceil(w) + "px";
  }
  function sizeAll() {
    const wide = innerWidth >= 900;
    const hh = wide ? clamp(innerHeight * .62, 460, 580) : Math.min(580, innerWidth * 1.3);
    heroWrap.style.setProperty("--s", (hh / 894).toFixed(4));
    // the hint column lines its first line up with the knob from this scale (onduty.css)
    stage.style.setProperty("--hs", (hh / 894).toFixed(4));
    const ph = wide ? clamp(innerHeight - 400, 440, 500) : Math.min(540, innerWidth * 1.3);
    $$("[data-scene]").forEach(w => {
      w.style.setProperty("--s", (ph / 894).toFixed(4));
      // the phone's height, for the crop of the lock-screen phones under 900 px (onduty.css)
      w.closest(".vis").style.setProperty("--ph", ph + "px");
      // the notes beside it are placed in the phone's own points times this scale
      w.parentElement.style.setProperty("--s", (ph / 894).toFixed(4));
    });
    sizeSent();
    sizeRoute();
    drawPath();
    placePtLine();
    syncPt();
  }
  addEventListener("resize", sizeAll);
  new ResizeObserver(drawPath).observe(stage);
  // the hint's width changes with what it says, and s5 starts at its end
  new ResizeObserver(drawPath).observe(hint);
  if (route) new ResizeObserver(sizeRoute).observe(route);
  sizeAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeAll);
})();
