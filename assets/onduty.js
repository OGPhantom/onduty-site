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

  /* Times of day in the visitor's own 12- or 24-hour style with no AM/PM, as the iPhone draws its status
     bar and its alarm clock: "03:14" in a 24-hour locale, "3:14" in a 12-hour one; Latin digits always. */
  const h12 = /h1[12]/.test(new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle || "");
  const HOUR = { hour: h12 ? "numeric" : "2-digit", numberingSystem: "latn" };
  const hm = new Intl.DateTimeFormat(undefined, { ...HOUR, minute: "2-digit" });
  const clockText = d => hm.formatToParts(d).filter(p => p.type !== "dayPeriod").map(p => p.value).join("").trim();
  const hms = new Intl.DateTimeFormat(undefined, { ...HOUR, minute: "2-digit", second: "2-digit" });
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

    /* ringing: the line under the clock as RingingView writes it ("Ringing since 03:14", or a repeat's
       "Repeat 2/4 · first rang 03:14") */
    const ring = q('[data-s="ring"]');
    function ringing(o) {
      q("[data-title]").textContent = o.title || "Checkout down";
      q("[data-meta]").textContent = o.meta || `Ringing\u00A0since\u00A0${o.since}`;
      if (o.clock) setTime(o.clock); else setTime(null);
      reset();
      // each ring shakes its glyph afresh (ten times, onduty.css)
      restart(ring, "ringing");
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
    // nonPointer: answered without a pointer (a key, or a click that no pointer sequence led to, as from
    // assistive technology), so the page moves focus on to what replaces the knob
    function complete(nonPointer) {
      if (busy) return;
      const from = pos; busy = true; lab.textContent = "Stopping…"; lab.style.opacity = 1;
      ring.classList.remove("ringing");
      tween(120 * (1 - from) + 1, k => place(from + (1 - from) * easeOut(k)), () => { if (opts.onDone) opts.onDone({ nonPointer: !!nonPointer }); });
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
      // A drag is the full gesture. A tap on the knob also answers (WCAG 2.5.7, and VoiceOver's double-tap
      // arrives as a tap): it nudges the knob for 150 ms as feedback, then completes. A drag that falls
      // short springs back.
      let releasedAt = -1e9;
      const release = () => {
        if (!drag) return;
        const d = drag; drag = null; releasedAt = performance.now();
        if (d.moved < 6) {
          if (!busy) { const from = pos; tween(150, k => place(from + (18 / TRAVEL) * easeOut(k)), () => complete()); }
          return;
        }
        if (pos >= .85) complete(); else springBack();
      };
      knob.addEventListener("pointerup", release);
      // the knob lets the page scroll (touch-action: pan-y): a vertical swipe that starts on it ends in a
      // pointercancel when the page takes over, and that is never an answer: the knob springs back
      knob.addEventListener("pointercancel", () => {
        if (!drag) return;
        drag = null; releasedAt = performance.now();
        springBack();
      });
      knob.addEventListener("lostpointercapture", release);
      // a tap on the track nudges the knob to show it moves (a click, so a swipe that scrolls the page
      // from the track does not)
      slide.addEventListener("click", e => { if (knob.contains(e.target)) return; if (opts.onTouch) opts.onTouch(); tapNudge(); });
      // Enter, Space or the right arrow complete it, as the app's VoiceOver action does
      knob.addEventListener("keydown", e => {
        if (!["Enter", " ", "ArrowRight"].includes(e.key)) return;
        e.preventDefault(); if (opts.onTouch) opts.onTouch(); complete(true);
      });
      // a click with no pointer sequence just before it (assistive technology, a synthetic activation:
      // detail 0, no pointerdown) answers too; the click that ends a tap or a drag was already handled by
      // release()
      knob.addEventListener("click", e => {
        e.preventDefault();
        if (performance.now() - releasedAt < 600 || busy) return;
        if (opts.onTouch) opts.onTouch();
        complete(true);
      });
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
       link" only when the alert sent a link, as the app draws it (AlarmDetailView's DetailBar). The head
       names the project only when the push named one (otherwise only the date), and Details shows only
       when the push carried more than its title (AlarmDetailView's tagLine and descriptionText). */
    const linkBtn = q("[data-link]"), tkProj = q("[data-tkproj]"), det = q("[data-det]"), plate = q("[data-plate]");
    function fillTicket(o) {
      q("[data-tktime]").textContent = o.time;
      $$(scr, "[data-dur]").forEach((el, k) => (el.textContent = o.durs[k]));
      q("[data-sent]").textContent = o.sent;
      q("[data-onit]").textContent = o.onit;
      tkProj.textContent = o.tag ? `${o.tag} · ` : "";
      if (o.details) plate.textContent = o.details;
      det.hidden = plate.hidden = !o.details;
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
    // the panels' story assumes a fuller request than the hero's curl: a project and a description
    const TICKET = { time: "03:14", durs: ["1 s", "2 s", "1 min 3 s"], sent: "03:14:07", onit: "03:15:13", tag: "Payments", details: "Checkout returns 502 for about 30% of requests." };
    function scene(name, play) {
      clear(); dev.classList.remove("isl"); ring.classList.remove("ringing");
      focusPill.classList.remove("hl"); linkBtn.classList.remove("tap");
      if (name === "quiet") quiet(play);
      else if (name === "silent" || name === "sleep") lockThenRing(play, name);
      else if (name === "repeat") ringing({ clock: "03:19", meta: "Repeat\u00A02/4 · first\u00A0rang\u00A003:14", instant: !play });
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
  // the caption's two lines, shown only while the phone rings: in one column both, under the phone; on wide
  // screens only the second, under the step that already says "Slide to stop" (onduty.css)
  const hl1 = $("[data-hl1]"), hl2 = $("[data-hl2]");
  const HINT = ["Slide to stop.", "On a real alarm, that means On it."];
  const put = t => { hl1.textContent = t[0]; hl2.textContent = t[1]; };
  // the curl plays twice at most; after that the phone stays ringing with the stop beating
  let engaged = false, loop = [], loops = 0, nudged = false, heroOn = true;
  // sentAt: when the request left (the Sent step and the ticket show it); litAt: when the phone began to
  // ring on screen (the visitor's "On it after N s" counts from there). The ticket's route between the
  // two is the demo's sample timing: 1 s to the phone, 2 s to the alarm.
  let sentAt = 0, litAt = Date.now();
  const MAX_LOOPS = 2;
  let started = false;
  // the H1's stop beats while a ring is actually happening on screen; left alone after the last loop it
  // calms to a slow breath after about 10 s (six breaths, then still), and the phone's glyph stops shaking
  let calm = false, calmTimer = 0;
  function stopBeat() { stopEl.className = hero.dataset.state !== "ring" || !heroOn ? "stop" : calm ? "stop breathe" : "stop urgent"; }
  const setCalm = on => { calm = on; heroWrap.classList.toggle("calm", on); };
  // the hint swaps its words with a short fade (a class, so the idle state's own fade still applies)
  let sayTimer = 0;
  function say(t) {
    const key = t.join("\n");
    if (hint.dataset.say === key) return;
    hint.dataset.say = key; clearTimeout(sayTimer);
    if (reduce) { put(t); return; }
    hint.classList.add("swap");
    sayTimer = setTimeout(() => { put(t); hint.classList.remove("swap"); }, 260);
  }
  hint.dataset.say = HINT.join("\n"); put(HINT);
  const setState = s => { hero.dataset.state = s; };
  const loopLater = (ms, fn) => loop.push(setTimeout(fn, ms));
  const clearLoop = () => { loop.forEach(clearTimeout); loop = []; if (gate) { gate.disconnect(); gate = null; } };
  // what an answer schedules (the repeats struck through, On it lighting, the ticket opening) is tracked,
  // so Ring again right after an answer cancels it
  let ansTimers = [];
  const ansLater = (ms, fn) => ansTimers.push(setTimeout(fn, ms));
  const clearAns = () => { ansTimers.forEach(clearTimeout); ansTimers = []; };
  // the waiting lock screen is dimmed like an always-on display until the request reaches the phone
  const lockScr = $(heroWrap, '[data-s="lock"]');
  const wake = on => lockScr.classList.toggle("wake", on);
  // no time on the Sent step until the request is sent; the step keeps a real time's width (sizeSent)
  const NO_TIME = "--:--:--";

  /* the route: Sent → Delivered → Ringing → (the phone), and On it after the visitor's slide. The steps
     light in that order; the hairline between them is drawn from their real positions. */
  const hopPath = $("[data-hoppath]");
  const hop = Object.fromEntries($$("[data-hop]").map(el => [el.dataset.hop, el]));
  const hopSent = $("[data-hop-sent]"), hopOnit = $("[data-hop-onit]"), sentVh = $("[data-hop-sentvh]");
  // the Sent step's time; before anything is sent screen readers hear "not sent yet", not "--:--:--"
  function setSent(t) {
    hopSent.textContent = t;
    if (t === NO_TIME) hopSent.setAttribute("aria-hidden", "true"); else hopSent.removeAttribute("aria-hidden");
    sentVh.textContent = t === NO_TIME ? "not sent yet" : "";
  }
  const SEGS = ["s0", "s1", "s2", "s3", "s4"], segOn = new Set();
  const heroSlide = $(heroWrap, "[data-slide]");
  function drawPath() {
    const sr = stage.getBoundingClientRect();
    // each box where its layout puts it, without the small lift On it has until it lights
    const R = el => {
      const r = el.getBoundingClientRect(), m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const l = r.left - m.e - sr.left, t = r.top - m.f - sr.top;
      // the centre of the step's icon (the one that shows), where its vertical hairlines meet it
      const ic = [...el.querySelectorAll(":scope > svg")].map(x => x.getBoundingClientRect()).find(x => x.width);
      const ix = ic ? ic.left + ic.width / 2 - m.e - sr.left : l + 18;
      return { l, t, r: l + r.width, b: t + r.height, cy: t + r.height / 2, ix };
    };
    const T = R(term), H = ["sent", "phone", "alarm", "onit"].map(k => R(hop[k])), P = R(heroWrap);
    const ax = h => h.ix;
    const rad = 10;
    const elbow = (x, y0, x1, y1) => `M${x} ${y0}V${y1 - rad}Q${x} ${y1} ${x + rad} ${y1}H${x1}`;
    // wide screens lay the steps in one row beside the phone (straight lines); one column stacks them
    // over the phone (elbows)
    const row = Math.abs(H[1].cy - H[0].cy) < 2;
    const side = P.l > H[2].r + 24;
    // one column: out of Ringing's foot, then an elbow to the phone's centre line, down onto its top edge
    // over the island (the end hides under the phone's rim, as the wide screens' line enters its side)
    const s3col = () => {
      const x0 = ax(H[2]), cx = P.l + (P.r - P.l) / 2, top = P.t + 4;
      if (Math.abs(cx - x0) < 1) return `M${x0} ${H[2].b}V${top}`;
      const my = (H[2].b + P.t) / 2, dir = cx > x0 ? 1 : -1;
      const r = Math.max(2, Math.min(rad, (P.t - H[2].b) / 2 - 1, Math.abs(cx - x0) / 2));
      return `M${x0} ${H[2].b}V${my - r}Q${x0} ${my} ${x0 + dir * r} ${my}H${cx - dir * r}Q${cx} ${my} ${cx} ${my + r}V${top}`;
    };
    // wide screens: the answer's line comes out of the phone's side at the slider's knob and turns up into
    // the visitor's step (dashed while the phone asks for the slide, drawn in on the answer)
    const s4side = () => {
      const k = heroSlide.getBoundingClientRect(), ky = k.top + k.height / 2 - sr.top;
      const xm = Math.round((H[3].r + P.l) / 2), y = H[3].cy;
      if (ky - y < 2 * rad + 2) return `M${P.l + 4} ${y}H${H[3].r}`;
      return `M${P.l + 4} ${ky}H${xm + rad}Q${xm} ${ky} ${xm} ${ky - rad}V${y + rad}Q${xm} ${y} ${xm - rad} ${y}H${H[3].r}`;
    };
    const d = {
      s0: `M${ax(H[0])} ${T.b}V${H[0].t}`,
      s1: row ? `M${H[0].r} ${H[0].cy}H${H[1].l}` : elbow(ax(H[0]), H[0].b, H[1].l, H[1].cy),
      s2: row ? `M${H[1].r} ${H[1].cy}H${H[2].l}` : elbow(ax(H[1]), H[1].b, H[2].l, H[2].cy),
      // into the phone's side where it sits beside the steps; in one column, onto its top edge
      s3: side ? `M${H[2].r} ${H[2].cy}H${P.l + 4}` : s3col(),
      // the answer: beside the steps it comes back out of the phone at the slider into On it; in one
      // column On it sits beside Ringing
      s4: side ? s4side() : Math.abs(H[3].cy - H[2].cy) < 2 ? `M${H[2].r} ${H[2].cy}H${H[3].l}` : ""
    };
    // On it's hairline: beside the steps it is dashed from the phone while the phone asks for the slide
    // (onduty.css shows it only then) and draws in on the answer; in one column only the answer's
    const hasBase = k => k !== "s4" || side;
    const key = SEGS.filter(k => d[k]).join() + (side ? "|side" : "");
    // the same segments as before: only their shapes change, so a line drawing in is not restarted
    if (hopPath.dataset.key === key) {
      SEGS.forEach(k => {
        if (!d[k]) return;
        const b = $(hopPath, `[data-base="${k}"]`), l = $(hopPath, `[data-seg="${k}"]`);
        if (b) b.setAttribute("d", d[k]);
        if (l) l.setAttribute("d", d[k]);
      });
      return;
    }
    hopPath.dataset.key = key;
    const base = k => (hasBase(k) ? `<path class="base${k === "s4" ? " ask" : ""}" data-base="${k}" d="${d[k]}"/>` : "");
    hopPath.innerHTML = SEGS.map(k => d[k] ? `${base(k)}<path class="lit${segOn.has(k) ? " on" : ""}" data-seg="${k}" pathLength="1" d="${d[k]}"/>` : "").join("");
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
  // one the ticket shows; Delivered wakes the lock screen; Ringing lights in the same frame as the phone
  // starts ringing (light). In one column the last part waits until the phone itself is on screen (a third
  // of it), so the ring always happens in view while the first screen is never a waiting form.
  const RING_IN = 1040, STEP = 260;
  let gate = null;
  function whenPhoneShown(fn) {
    if (innerWidth >= 900 || phoneShown() >= .34) { fn(); return; }
    gate = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting && e.intersectionRatio >= .33)) return;
      gate.disconnect(); gate = null; fn();
    }, { threshold: .34 });
    gate.observe(heroWrap);
  }
  function travel() {
    loopLater(0, () => seg("s0", true));
    loopLater(190, () => { sentAt = Date.now(); setSent(secondsText(new Date(sentAt))); hop.sent.classList.add("lit"); });
    loopLater(STEP, () => seg("s1", true));
    loopLater(STEP + 190, () => { hop.phone.classList.add("lit"); wake(true); });
    loopLater(2 * STEP, () => whenPhoneShown(() => {
      seg("s2", true);
      loopLater(STEP, () => seg("s3", true));
      loopLater(RING_IN - 2 * STEP, light);
    }));
  }

  const phone = Device(heroWrap, {
    live: true,
    onTouch: engage,
    onArm: a => say(a ? ["Let go.", HINT[1]] : HINT),
    onDone: answered
  });

  function light() {
    clearAns();
    litAt = Date.now();
    // rung without the route (a touch while it typed, Ring again): it was sent the sample 3 s before
    if (!sentAt) { sentAt = litAt - 3000; setSent(secondsText(new Date(sentAt))); }
    hopsAll(); wake(true);
    phone.ringing({ since: clockText(new Date(litAt)) });
    // the repeats this ring lines up, 5, 10 and 15 minutes on, in ink until the visitor answers
    $$(rep, ".rt").forEach((s, k) => { s.textContent = clockText(new Date(litAt + (k + 1) * 5 * 60000)); s.classList.remove("rang"); });
    rep.classList.remove("done");
    setState("ring");
    clearTimeout(calmTimer); setCalm(false);
    stopBeat();
    if (!engaged && !reduce && loops < MAX_LOOPS) loopLater(6200, () => { if (!engaged && heroOn) cycle(); });
    else if (!engaged) calmTimer = setTimeout(() => { setCalm(true); stopBeat(); }, 10000);
    maybeNudge();
  }
  function cycle() {
    started = true;
    clearLoop();
    loops++;
    setState("idle");
    clearTimeout(calmTimer); setCalm(false);
    stopBeat();
    phone.lock(clockText(new Date()));
    wake(false);
    hopsReset();
    sentAt = 0; setSent(NO_TIME);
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
  function answered(how) {
    engaged = true; clearLoop(); clearAns();
    const secs = Math.max(1, Math.round((Date.now() - litAt) / 1000));
    // a key, a click from assistive technology (VoiceOver's activation need not focus the knob), or a knob
    // that had focus: the knob's screen is about to go, so focus moves on to Ring again
    const keyboard = (how && how.nonPointer) || document.activeElement === phone.knob;
    setState("answered");
    clearTimeout(calmTimer); setCalm(false);
    stopBeat();
    // the repeats still due are struck through; one whose time has passed (an answer after 5 minutes or
    // more) stays as it was, so the caption never claims more than the slide did
    const reps = $$(rep, ".rt"), due = reps.filter((s, k) => (k + 1) * 300 > secs);
    reps.forEach(s => s.classList.toggle("rang", !due.includes(s)));
    say([`On it after ${duration(secs)}.`, due.length === reps.length ? "Every repeat is cancelled." : due.length ? "The repeats still due are cancelled." : "Every repeat had already rung."]);
    rep.classList.remove("done");
    // each time struck through is also "cancelled" for screen readers; one that already rang stays as it was
    ansLater(reduce ? 0 : 420, () => {
      rep.classList.add("done");
      due.forEach(s => { const v = document.createElement("span"); v.className = "vh"; v.textContent = " cancelled"; s.append(v); });
    });
    // the step stays one line on every screen: past 5 minutes it reads "5+ min"
    hopOnit.textContent = secs >= 300 ? "5+ min" : duration(secs);
    // after a keyboard or assistive answer the knob's screen is gone: focus moves to Ring again
    if (keyboard) again.focus({ preventScroll: true });
    // On it lights (and joins the route for screen readers); its box grows to fit "On it · N s", the
    // hairline is redrawn to its new edge, then draws in
    ansLater(reduce ? 0 : 200, () => {
      hop.onit.classList.add("lit"); hop.onit.removeAttribute("aria-hidden");
      drawPath(); void hopPath.getBoundingClientRect();
      seg("s4", true);
    });
    // On it opens that alarm's ticket, as the app does: sent at the Sent step's time, 1 s to the phone,
    // 2 s to the alarm, then the visitor's own time to answer
    const sent = new Date(sentAt), onit = new Date(sentAt + 3000 + secs * 1000);
    // the hero's curl sent only a title: the ticket's head shows only the date and there is no Details plate
    phone.ticket({ time: clockText(sent), durs: ["1 s", "2 s", duration(secs)], sent: secondsText(sent), onit: secondsText(onit), link: false, tag: null, details: null });
    ansLater(reduce ? 0 : 300, () => phone.openTicket());
  }
  again.addEventListener("click", () => {
    clearAns();
    rep.classList.remove("done");
    hop.onit.classList.remove("lit"); hop.onit.setAttribute("aria-hidden", "true"); seg("s4", false);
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

  /* The waiting frame: the lock screen dimmed, the whole command, no answer yet, Sent without a time,
     and no hint (it shows once the phone rings). Only Reduce Motion starts from it, for half a second. */
  function prime() {
    setState("idle");
    stopBeat();
    phone.lock(clockText(new Date()), true);
    wake(false);
    hopsReset();
    sentAt = 0; setSent(NO_TIME);
    typeTo(CMD.length); out.classList.add("off");
  }
  /* from the waiting frame: the answer shows, then the route lights and the phone rings. Under Reduce
     Motion this is the whole story in cross-fades (the steps light by opacity 260 ms apart). */
  function run(delay) {
    started = true;
    if (loops < 1) loops = 1;
    loopLater(delay, () => { out.classList.remove("off"); travel(); });
  }

  // the share of the hero's phone on screen now (sizeHero has set its size)
  function phoneShown() {
    const r = heroWrap.getBoundingClientRect();
    return r.height ? clamp((Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height) : 0;
  }
  // The curl types on load at every width, then the answer shows and Sent and Delivered light, so the first
  // screen is never an empty form. Ringing and the ring itself wait, in one column, until the phone is on
  // screen (whenPhoneShown in travel), so the ring always happens in view.
  function start() {
    if (reduce) { loops = MAX_LOOPS; prime(); run(500); } else cycle();
  }

  /* the hero's phone: on wide screens from the breakout above the panel's top edge down to the panel's
     bottom padding, with the panel ending 12 px above the window's foot, so the whole stage fits the
     first screen (from 1280 x 720 up); in one column as wide as the window allows */
  const phoneCol = $(".phonecol");
  function sizeHero() {
    let hh;
    if (innerWidth >= 900) {
      const cs = getComputedStyle(stage), pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
      // the phone column's margin is minus (top padding + breakout)
      const breakout = Math.max(0, -parseFloat(getComputedStyle(phoneCol).marginTop) - pt);
      hh = clamp(innerHeight - stage.offsetTop - pb - 12 + breakout, 320, 600);
      // never shorter than the left block needs, so on a short window the phone still rises the whole
      // breakout above the panel instead of being pushed down by the block beside it
      hh = Math.min(600, Math.max(hh, $(".flow").offsetHeight + pt + breakout));
    } else hh = Math.min(580, innerWidth * 1.22);
    const s = (hh / 894).toFixed(4);
    heroWrap.style.setProperty("--s", s);
    // the hint under the phone in one column takes the phone's width from this scale (onduty.css)
    stage.style.setProperty("--hs", s);
  }
  sizeHero();
  start();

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

  /* each panel's tabs: the active one's underline fills over 5 s, then the next one shows, once round;
     back on the first tab they stop and the tabs are the visitor's. Hover, keyboard focus, being off
     screen and Reduce Motion pause it; a click, or a touch on the visual that is not a scroll, hands it
     to the visitor. manualWhen: a media query under which the tabs never advance by themselves. */
  function TabSet(list, section, onSelect, manualWhen) {
    const btns = $$(list, "[role=tab]"), vis = $(section, ".prod-vis"), pane = $(section, "[role=tabpanel][aria-labelledby]:not(.rpanel)");
    // the phone panels' content is a picture (aria-hidden): a short caption says what the selected tab shows
    const vcap = $(section, "[data-vcap]");
    let idx = 0, manual = reduce || !!(manualWhen && manualWhen.matches), inView = false, hover = false, focus = false;
    list.classList.toggle("manual", manual);
    const toManual = () => { if (!manual) { manual = true; list.classList.add("manual"); } };
    if (manualWhen) manualWhen.addEventListener("change", e => { if (e.matches) toManual(); });
    const sync = () => list.classList.toggle("paused", !inView || hover || focus);
    function select(i, o = {}) {
      idx = (i + btns.length) % btns.length;
      if (o.user) toManual();
      btns.forEach((b, k) => { const on = k === idx; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
      const fill = $(btns[idx], ".tt-fill");
      fill.style.animation = "none"; void fill.offsetWidth; fill.style.animation = "";
      if (pane) pane.setAttribute("aria-labelledby", btns[idx].id);
      if (vcap) vcap.textContent = btns[idx].dataset.cap || "";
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
      $(b, ".tt-fill").addEventListener("animationend", () => {
        if (manual || i !== idx) return;
        // one full pass: back on the first tab, it stays there (WCAG 2.2.2; a phone has no hover to pause it)
        if (idx + 1 >= btns.length) { select(0); toManual(); } else select(idx + 1);
      });
    });
    vis.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { hover = true; sync(); } });
    vis.addEventListener("pointerleave", () => { hover = false; sync(); });
    // a touch on the visual that ends where it began counts as the visitor's (a touch that becomes a scroll
    // ends in pointercancel, and every scroll over the visual starts with a pointerdown)
    let press = null;
    vis.addEventListener("pointerdown", e => { press = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY }; });
    vis.addEventListener("pointercancel", () => { press = null; });
    vis.addEventListener("pointerup", e => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) toManual();
      press = null;
    });
    section.addEventListener("focusin", () => { focus = true; sync(); });
    section.addEventListener("focusout", e => { if (!section.contains(e.relatedTarget)) { focus = false; sync(); } });
    // the scene starts once the phone itself is on screen (the recipes' well where there is no phone): half
    // of it, or less where half can never show (a well that crops it, a landscape phone shorter than it)
    const watch = $(section, "[data-scene]") || $(section, ".vis") || vis, well = $(section, ".vis") || vis;
    const need = () => {
      const h = watch.getBoundingClientRect().height || 1;
      const most = Math.min(h, well.getBoundingClientRect().height, innerHeight) / h;
      return Math.min(.5, most * .8);
    };
    // (an observer also fires when its target first touches the viewport, so the ratio is checked);
    // it counts as gone only once it has left the screen entirely
    new IntersectionObserver(es => es.forEach(e => {
      const r = e.isIntersecting ? e.intersectionRatio : 0;
      if (!inView && r > 0 && r >= need() - .01) { inView = true; sync(); select(idx); } // the scene plays from its start each time it comes into view
      else if (inView && r === 0) { inView = false; sync(); }
    }), { threshold: [0, .1, .2, .3, .4, .5] }).observe(watch);
    select(0, { play: false });
    sync();
  }

  // each tab label gets a hidden copy in the heading face, so the selected label (in that face) never
  // changes the tab's width
  $$(".ttab > span").forEach(sp => {
    const v = document.createElement("span");
    v.className = "tv"; v.append(...sp.childNodes);
    const b = v.cloneNode(true);
    b.className = "tb"; b.setAttribute("aria-hidden", "true");
    sp.classList.add("tl"); sp.append(v, b);
  });

  // a code block's edge fades only when a line runs past it, so the fade always means "scroll me"
  const markOverflow = () => $$(".code pre").forEach(pre => pre.classList.toggle("overflows", pre.scrollWidth > pre.clientWidth + 1));
  // the recipes share one grid cell (onduty.css), so the card keeps the tallest one's height: the ones
  // not shown are hidden with visibility, not taken out of the layout, and nothing moves on a tab change
  // (on phones they are taken out, and the tabs wait for a tap)
  const recipePanels = $$(".vis-code .rpanel");
  recipePanels.forEach(p => { p.classList.toggle("off", p.hidden); p.hidden = false; });
  // on phones each recipe takes its own height (onduty.css), so these tabs change only on a tap there
  TabSet($('[data-ttabs="send"]'), $("#send"), key => { recipePanels.forEach(p => p.classList.toggle("off", p.dataset.panel !== key)); markOverflow(); }, matchMedia("(max-width: 520px)"));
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

  // each Copy button is named for its recipe (the name starts with the visible word), and a hidden status
  // line says "Copied", since the button's name does not change with its label
  if (navigator.clipboard) {
    const NAMES = { curl: "Copy the curl recipe", gha: "Copy the GitHub Actions step", grafana: "Copy the Grafana webhook URL", kuma: "Copy the Uptime Kuma webhook URL" };
    const status = document.createElement("span");
    status.className = "vh"; status.setAttribute("role", "status");
    $("#send").appendChild(status);
    $$(".vis-code .code").forEach(box => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "copy"; b.textContent = "Copy";
      b.setAttribute("aria-label", NAMES[box.closest("[data-panel]").dataset.panel] || "Copy");
      b.addEventListener("click", () => {
        const text = box.dataset.copy || $(box, "code").textContent;
        navigator.clipboard.writeText(text).then(() => {
          b.textContent = "Copied"; b.setAttribute("data-done", ""); status.textContent = "Copied";
          setTimeout(() => { b.textContent = "Copy"; b.removeAttribute("data-done"); status.textContent = ""; }, 1600);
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
      ptabs.dataset.on = prodSecs[n].id;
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
  // the Sent step keeps a real time's width while it shows no time, so nothing moves when it is sent
  function sizeSent() {
    const keep = hopSent.textContent;
    hopSent.style.minWidth = "";
    hopSent.textContent = secondsText(new Date(2026, 0, 1, 10, 0, 0)).replace(/\d/g, "0");
    const w = hopSent.getBoundingClientRect().width;
    hopSent.textContent = keep;
    hopSent.style.minWidth = Math.ceil(w) + "px";
  }
  // in one column On it's column is as wide as the longest step it can show ("On it · 4 min 59 s"), so the
  // centred staircase never moves when the visitor answers; wide screens fix it at 196 px in onduty.css
  const hopsEl = $("[data-hops]");
  function sizeOnit() {
    hopsEl.style.removeProperty("--onit-w");
    if (innerWidth >= 900) return;
    const c = hop.onit.cloneNode(true);
    c.classList.add("lit");
    c.style.cssText = "position:absolute;visibility:hidden;width:max-content;opacity:1";
    $(c, "[data-hop-onit]").textContent = duration(299);
    hopsEl.appendChild(c);
    const w = c.getBoundingClientRect().width;
    c.remove();
    hopsEl.style.setProperty("--onit-w", Math.ceil(w + (parseFloat(getComputedStyle(hop.onit).marginLeft) || 0)) + "px");
  }
  function sizeAll() {
    const wide = innerWidth >= 900;
    sizeHero();
    sizeOnit();
    const ph = wide ? clamp(innerHeight - 440, 420, 460) : Math.min(540, innerWidth * 1.3);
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
    markOverflow();
  }
  addEventListener("resize", sizeAll);
  // the route's hairline follows its boxes whenever the stage, the left block or the steps change size
  const pathRO = new ResizeObserver(drawPath);
  [stage, $(".flow"), hopsEl, hop.onit].forEach(el => pathRO.observe(el));
  if (route) new ResizeObserver(sizeRoute).observe(route);
  sizeAll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizeAll);
})();
