(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!window.matchMedia("(pointer: fine)").matches) return;

  // Keep native crisp pointer cursor (with 3D avatar grab/grabbing support),
  // pairing subtle 3D card tilt and magnetic buttons cleanly.
  function pointerFx(selector, apply, hoverTransition) {
    document.querySelectorAll(selector).forEach(function (el) {
      var rect = null, raf = 0, lastEvent = null, enterScrollY = 0;
      el.addEventListener("mouseenter", function () {
        rect = el.getBoundingClientRect();
        enterScrollY = window.scrollY;
        if (hoverTransition) el.style.transition = hoverTransition;
      });
      el.addEventListener("mousemove", function (e) {
        lastEvent = e;
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          if (!rect) { rect = el.getBoundingClientRect(); enterScrollY = window.scrollY; }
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

  // Subtle 3D perspective card tilt
  pointerFx(".project-card, .opensource-card, .cert-card, .achievement-card, .gh-stat-card", function (card, r, e) {
    var px = (e.clientX - r.left) / r.width - 0.5;
    var py = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = "perspective(900px) rotateX(" + (-py * 4.5).toFixed(2) + "deg) rotateY(" + (px * 4.5).toFixed(2) + "deg) translateY(-4px)";
  }, "box-shadow .35s ease, border-color .35s ease");

  // Crisp subtle magnetic button nudge
  pointerFx(".btn", function (btn, r, e) {
    var dx = e.clientX - (r.left + r.width / 2);
    var dy = e.clientY - (r.top + r.height / 2);
    btn.style.transform = "translate(" + (dx * 0.10).toFixed(1) + "px," + (dy * 0.14).toFixed(1) + "px)";
  }, "box-shadow .25s ease, background-color .25s ease");
})();
