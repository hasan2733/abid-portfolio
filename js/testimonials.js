(function () {
  "use strict";
  var root = document.querySelector(".testi-carousel");
  if (!root) return;
  var track = root.querySelector(".testi-track");
  var cards = Array.prototype.slice.call(track.children);
  if (cards.length < 2) return;
  var dotsWrap = root.querySelector(".testi-dots");
  var index = 0;
  var timer = null;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  cards.forEach(function (_, i) {
    var d = document.createElement("button");
    d.type = "button";
    d.className = "testi-dot";
    d.setAttribute("aria-label", "Show testimonial " + (i + 1));
    d.addEventListener("click", function () { go(i); restart(); });
    dotsWrap.appendChild(d);
  });
  var dots = Array.prototype.slice.call(dotsWrap.children);

  function layout() {
    var cardW = cards[0].offsetWidth;
    var gap = 24;
    var viewport = root.querySelector(".testi-viewport").offsetWidth;
    var offset = viewport / 2 - cardW / 2 - index * (cardW + gap);
    track.style.transform = "translateX(" + offset + "px)";
    cards.forEach(function (c, i) {
      var dist = Math.abs(i - index);
      c.classList.toggle("is-center", dist === 0);
      c.classList.toggle("is-side", dist === 1);
      c.setAttribute("aria-hidden", dist > 1 ? "true" : "false");
    });
    dots.forEach(function (d, i) { d.classList.toggle("is-active", i === index); });
  }
  function go(i) {
    index = ((i % cards.length) + cards.length) % cards.length;
    layout();
  }
  function restart() {
    if (reduce) return;
    clearInterval(timer);
    timer = setInterval(function () { go(index + 1); }, 3500);
  }
  root.querySelector(".testi-prev").addEventListener("click", function () { go(index - 1); restart(); });
  root.querySelector(".testi-next").addEventListener("click", function () { go(index + 1); restart(); });
  root.addEventListener("mouseenter", function () { clearInterval(timer); });
  root.addEventListener("mouseleave", restart);
  root.addEventListener("focusin", function () { clearInterval(timer); });
  root.addEventListener("focusout", restart);
  var startX = null;
  root.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
  root.addEventListener("touchend", function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
    startX = null; restart();
  }, { passive: true });
  window.addEventListener("resize", layout);
  layout();
  restart();
})();
