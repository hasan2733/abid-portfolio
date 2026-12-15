(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!window.matchMedia("(pointer: fine)").matches) return;

  // Custom cursor: dot + trailing ring. The ring loop only runs while the
  // pointer is moving or the ring is still catching up — no idle rAF.
  var dot = document.createElement("div");
  dot.className = "cursor-dot"; dot.setAttribute("aria-hidden", "true");
  var ring = document.createElement("div");
  ring.className = "cursor-ring"; ring.setAttribute("aria-hidden", "true");
  document.body.appendChild(dot); document.body.appendChild(ring);
  document.body.classList.add("has-custom-cursor");
  var rx = innerWidth / 2, ry = innerHeight / 2, mx = rx, my = ry, ringRaf = 0, ringLast = 0;
  function ringLoop(now) {
    ringRaf = 0;
    // Frame-rate independent trailing: 0.16/frame at 60Hz, same feel at
    // 120/144Hz (was twice as tight) and on slow frames (was laggy).
    var k = ringLast ? 1 - Math.pow(1 - 0.16, Math.min(50, now - ringLast) / 16.667) : 0.16;
    ringLast = now;
    rx += (mx - rx) * k; ry += (my - ry) * k;
    ring.style.transform = "translate3d(" + (rx - 18) + "px," + (ry - 18) + "px,0) scale(" + (ring.dataset.hover ? 1.6 : 1) + ")";
    if (Math.abs(mx - rx) > 0.1 || Math.abs(my - ry) > 0.1) {
      ringRaf = requestAnimationFrame(ringLoop);
    } else {
      ringLast = 0;
    }
  }
  document.addEventListener("mousemove", function (e) {
    mx = e.clientX; my = e.clientY;
    dot.style.transform = "translate3d(" + (mx - 4) + "px," + (my - 4) + "px,0)";
    if (!ringRaf) ringRaf = requestAnimationFrame(ringLoop);
  }, { passive: true });
  document.querySelectorAll("a, button, .project-card, .opensource-card, .cert-card, .campus-card, input, textarea, select, label").forEach(function (el) {
    el.addEventListener("mouseenter", function () { ring.dataset.hover = "1"; ring.classList.add("is-hover"); if (!ringRaf) ringRaf = requestAnimationFrame(ringLoop); });
    el.addEventListener("mouseleave", function () { delete ring.dataset.hover; ring.classList.remove("is-hover"); if (!ringRaf) ringRaf = requestAnimationFrame(ringLoop); });
  });
  document.addEventListener("mousedown", function () { ring.classList.add("is-down"); });
  document.addEventListener("mouseup", function () { ring.classList.remove("is-down"); });

  // Pointer effects with the element rect cached on enter and the style
  // write batched into one rAF per element: no layout read per mousemove.
  function pointerFx(selector, apply, hoverTransition) {
    document.querySelectorAll(selector).forEach(function (el) {
      var rect = null, raf = 0, lastEvent = null, enterScrollY = 0;
      el.addEventListener("mouseenter", function () {
        rect = el.getBoundingClientRect();
        enterScrollY = window.scrollY;
        // Pointer-driven transform must not also run through the card's
        // .35s CSS transition (that made tilt/magnetic lag the pointer).
        // Shadow/border keep transitioning; transform settles on leave
        // when the stylesheet transition is restored.
        if (hoverTransition) el.style.transition = hoverTransition;
      });
      el.addEventListener("mousemove", function (e) {
        lastEvent = e;
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          if (!rect) { rect = el.getBoundingClientRect(); enterScrollY = window.scrollY; }
          // Cached rect goes stale if the page scrolls under the pointer.
          var dy = enterScrollY - window.scrollY;
          apply(el, dy ? { left: rect.left, top: rect.top + dy, width: rect.width, height: rect.height } : rect, lastEvent);
        });
      }, { passive: true });
      el.addEventListener("mouseleave", function () {
        rect = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        el.style.transition = "";
        el.style.transform = "";
      });
    });
  }

  // Subtle 3D tilt on cards
  pointerFx(".project-card, .opensource-card, .cert-card, .achievement-card, .gh-stat-card", function (card, r, e) {
    var px = (e.clientX - r.left) / r.width - 0.5;
    var py = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = "perspective(900px) rotateX(" + (-py * 5).toFixed(2) + "deg) rotateY(" + (px * 5).toFixed(2) + "deg) translateY(-4px)";
  }, "box-shadow .35s ease, border-color .35s ease");

  // Magnetic pull on buttons
  pointerFx(".btn", function (btn, r, e) {
    var dx = e.clientX - (r.left + r.width / 2);
    var dy = e.clientY - (r.top + r.height / 2);
    btn.style.transform = "translate(" + (dx * 0.12).toFixed(1) + "px," + (dy * 0.18).toFixed(1) + "px)";
  }, "box-shadow .25s ease, background-color .25s ease");
})();
