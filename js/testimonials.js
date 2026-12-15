(function () {
  "use strict";
  var root = document.querySelector(".testi-carousel");
  if (!root) return;
  var viewport = root.querySelector(".testi-viewport");
  var track = root.querySelector(".testi-track");
  var originals = Array.prototype.slice.call(track.children);
  if (originals.length < 2) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (var c = 0; c < 2; c++) {
    originals.forEach(function (card) {
      var clone = card.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      clone.inert = true;
      clone.querySelectorAll("a, button").forEach(function (el) { el.setAttribute("tabindex", "-1"); });
      track.appendChild(clone);
    });
  }
  var cards = Array.prototype.slice.call(track.children);
  var gap = 24, setWidth = 0, centers = [], vpWidth = 0, lastCardStyle = [];
  // Measure once (and on resize) — never read layout inside the frame loop.
  function measure() {
    gap = parseFloat(getComputedStyle(track).columnGap) || 24;
    lastCardStyle = [];
    centers = []; var x = 0;
    cards.forEach(function (card) {
      var w = card.offsetWidth;
      centers.push(x + w / 2); x += w + gap;
    });
    setWidth = originals.reduce(function (n, card) { return n + card.offsetWidth + gap; }, 0);
    vpWidth = viewport.clientWidth;
  }
  measure();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer); resizeTimer = setTimeout(measure, 150);
  }, { passive: true });

  var offset = setWidth > 0 ? ((centers[0] - vpWidth / 2) % setWidth + setWidth) % setWidth : 0, paused = false, visible = true, speed = 42, last = performance.now(), rafId = 0;
  var nudgeLeft = 0; // px still to travel from a prev/next click, eased out
  function frame(now) {
    rafId = 0;
    if (!visible || document.hidden) { last = now; return; }
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (setWidth > 0 && nudgeLeft) {
      var step = nudgeLeft * Math.min(1, dt * 7);
      if (Math.abs(nudgeLeft - step) < 0.5) step = nudgeLeft;
      offset = ((offset + step) % setWidth + setWidth) % setWidth;
      nudgeLeft -= step;
    } else if (!paused && !reduce && setWidth > 0) {
      offset = (offset + speed * dt) % setWidth;
    }
    track.style.transform = "translate3d(" + (-offset).toFixed(2) + "px,0,0)";
    // Card emphasis from cached geometry only: no getBoundingClientRect,
    // so the browser never has to flush layout mid-frame. Cards far from
    // centre clamp to one style — skip rewriting it every frame.
    var centerX = vpWidth / 2, half = Math.max(1, vpWidth / 2);
    for (var i = 0; i < cards.length; i++) {
      var dist = Math.min(1, Math.abs(centers[i] - offset - centerX) / half);
      var styleKey = (dist * 34).toFixed(1) + "|" + (1.08 - dist * 0.16).toFixed(3);
      if (lastCardStyle[i] === styleKey) continue;
      lastCardStyle[i] = styleKey;
      cards[i].style.transform = "translateY(" + (dist * 34).toFixed(1) + "px) scale(" + (1.08 - dist * 0.16).toFixed(3) + ")";
      cards[i].style.opacity = String(1 - dist * 0.15);
    }
    // Paused / reduced-motion with no nudge left is a static picture:
    // stop the loop instead of rewriting the same styles at 60fps.
    // mouseleave/focusout/touchend/nudge call start() to resume.
    if ((paused || reduce) && !nudgeLeft) return;
    rafId = requestAnimationFrame(frame);
  }
  function start() { if (!rafId && visible && !document.hidden) { last = performance.now(); rafId = requestAnimationFrame(frame); } }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting; start();
    }, { rootMargin: "120px" }).observe(root);
  }
  document.addEventListener("visibilitychange", start);
  start();

  var prevBtn = root.querySelector(".testi-prev");
  var nextBtn = root.querySelector(".testi-next");
  function nudge(dir) {
    var w = originals[0].offsetWidth + gap;
    if (reduce) {
      offset = ((offset + dir * w) % setWidth + setWidth) % setWidth;
    } else {
      nudgeLeft += dir * w; // eased in frame(); was a one-frame snap
    }
    start();
  }
  if (prevBtn) prevBtn.addEventListener("click", function () { nudge(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { nudge(1); });
  root.addEventListener("mouseenter", function () { paused = true; });
  root.addEventListener("mouseleave", function () { paused = false; start(); });
  root.addEventListener("focusin", function () { paused = true; });
  root.addEventListener("focusout", function () { paused = false; start(); });
  root.addEventListener("touchstart", function () { paused = true; }, { passive: true });
  root.addEventListener("touchend", function () { paused = false; start(); }, { passive: true });
  root.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") { nudge(-1); }
    else if (e.key === "ArrowRight") { nudge(1); }
  });
  // Touch swipe: drag horizontally to move the marquee, vertical scroll
  // still works via touch-action: pan-y in theme.css.
  var dragX = null, dragOffset = 0;
  viewport.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "touch") return;
    dragX = e.clientX; dragOffset = offset; paused = true;
  }, { passive: true });
  viewport.addEventListener("pointermove", function (e) {
    if (dragX === null || setWidth <= 0) return;
    offset = ((dragOffset - (e.clientX - dragX)) % setWidth + setWidth) % setWidth;
    start();
  }, { passive: true });
  function endDrag() { if (dragX !== null) { dragX = null; paused = false; start(); } }
  viewport.addEventListener("pointerup", endDrag, { passive: true });
  viewport.addEventListener("pointercancel", endDrag, { passive: true });
})();
