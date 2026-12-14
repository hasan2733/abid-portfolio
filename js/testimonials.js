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
  var gap = 24, setWidth = 0;
  function measure() {
    setWidth = originals.reduce(function (n, card) { return n + card.offsetWidth + gap; }, 0);
  }
  measure();
  window.addEventListener("resize", measure);
  var offset = 0, paused = false, speed = 42, last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused && !reduce && setWidth > 0) offset = (offset + speed * dt) % setWidth;
    track.style.transform = "translateX(" + (-offset) + "px)";
    var vpRect = viewport.getBoundingClientRect();
    var centerX = vpRect.left + vpRect.width / 2;
    cards.forEach(function (card) {
      var r = card.getBoundingClientRect();
      var dist = Math.min(1, Math.abs(r.left + r.width / 2 - centerX) / (vpRect.width / 2));
      card.style.transform = "translateY(" + (dist * 34).toFixed(1) + "px) scale(" + (1.08 - dist * 0.16).toFixed(3) + ")";
      card.style.opacity = String(1 - dist * 0.15);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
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
