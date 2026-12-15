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
      track.appendChild(clone);
    });
  }
  var cards = Array.prototype.slice.call(track.children);
  var gap = 24, setWidth = 0, centers = [], vpWidth = 0;
  // Measure once (and on resize) — never read layout inside the frame loop.
  function measure() {
    centers = []; var x = 0;
    cards.forEach(function (card) {
      var w = card.offsetWidth;
      centers.push(x + w / 2); x += w + gap;
    });
    setWidth = originals.reduce(function (n, card) { return n + card.offsetWidth + gap; }, 0);
    vpWidth = viewport.clientWidth;
  }
  measure();
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer); resizeTimer = setTimeout(measure, 150);
  }, { passive: true });

  var offset = 0, paused = false, visible = true, speed = 42, last = performance.now(), rafId = 0;
  function frame(now) {
    rafId = 0;
    if (!visible || document.hidden) { last = now; return; }
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused && !reduce && setWidth > 0) offset = (offset + speed * dt) % setWidth;
    track.style.transform = "translate3d(" + (-offset).toFixed(2) + "px,0,0)";
    // Card emphasis from cached geometry only: no getBoundingClientRect,
    // so the browser never has to flush layout mid-frame.
    var centerX = vpWidth / 2, half = Math.max(1, vpWidth / 2);
    for (var i = 0; i < cards.length; i++) {
      var dist = Math.min(1, Math.abs(centers[i] - offset - centerX) / half);
      cards[i].style.transform = "translateY(" + (dist * 34).toFixed(1) + "px) scale(" + (1.08 - dist * 0.16).toFixed(3) + ")";
      cards[i].style.opacity = String(1 - dist * 0.15);
    }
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
    offset = ((offset + dir * w) % setWidth + setWidth) % setWidth;
  }
  if (prevBtn) prevBtn.addEventListener("click", function () { nudge(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { nudge(1); });
  root.addEventListener("mouseenter", function () { paused = true; });
  root.addEventListener("mouseleave", function () { paused = false; });
  root.addEventListener("focusin", function () { paused = true; });
  root.addEventListener("focusout", function () { paused = false; });
  root.addEventListener("touchstart", function () { paused = true; }, { passive: true });
  root.addEventListener("touchend", function () { paused = false; }, { passive: true });
})();
