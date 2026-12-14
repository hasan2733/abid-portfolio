(function () {
  "use strict";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!window.matchMedia("(pointer: fine)").matches) return;

  // Custom cursor: teal dot + trailing ring (like Rabbi's portfolio)
  var dot = document.createElement("div");
  dot.className = "cursor-dot"; dot.setAttribute("aria-hidden", "true");
  var ring = document.createElement("div");
  ring.className = "cursor-ring"; ring.setAttribute("aria-hidden", "true");
  document.body.appendChild(dot); document.body.appendChild(ring);
  document.body.classList.add("has-custom-cursor");
  var rx = innerWidth / 2, ry = innerHeight / 2, mx = rx, my = ry;
  document.addEventListener("mousemove", function (e) {
    mx = e.clientX; my = e.clientY;
    dot.style.transform = "translate(" + (mx - 4) + "px," + (my - 4) + "px)";
  }, { passive: true });
  (function ringLoop() {
    rx += (mx - rx) * 0.16; ry += (my - ry) * 0.16;
    ring.style.transform = "translate(" + (rx - 18) + "px," + (ry - 18) + "px) scale(" + (ring.dataset.hover ? 1.6 : 1) + ")";
    requestAnimationFrame(ringLoop);
  })();
  document.querySelectorAll("a, button, .project-card, .opensource-card, .cert-card, .campus-card, input, textarea, select, label").forEach(function (el) {
    el.addEventListener("mouseenter", function () { ring.dataset.hover = "1"; ring.classList.add("is-hover"); });
    el.addEventListener("mouseleave", function () { delete ring.dataset.hover; ring.classList.remove("is-hover"); });
  });
  document.addEventListener("mousedown", function () { ring.classList.add("is-down"); });
  document.addEventListener("mouseup", function () { ring.classList.remove("is-down"); });

  // Soft glow that follows the mouse with a gentle lag
  var glow = document.createElement("div");
  glow.className = "mouse-glow";
  glow.setAttribute("aria-hidden", "true");
  document.body.appendChild(glow);
  var gx = innerWidth / 2, gy = innerHeight / 2, tx = gx, ty = gy;
  document.addEventListener("mousemove", function (e) { tx = e.clientX; ty = e.clientY; }, { passive: true });
  (function loop() {
    gx += (tx - gx) * 0.08;
    gy += (ty - gy) * 0.08;
    glow.style.transform = "translate(" + (gx - 220) + "px," + (gy - 220) + "px)";
    requestAnimationFrame(loop);
  })();

  // Subtle 3D tilt on cards
  var tiltSel = ".project-card, .opensource-card, .cert-card, .achievement-card, .gh-stat-card";
  document.querySelectorAll(tiltSel).forEach(function (card) {
    card.addEventListener("mousemove", function (e) {
      var r = card.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = "perspective(900px) rotateX(" + (-py * 5).toFixed(2) + "deg) rotateY(" + (px * 5).toFixed(2) + "deg) translateY(-4px)";
    });
    card.addEventListener("mouseleave", function () { card.style.transform = ""; });
  });

  // Magnetic pull on buttons
  document.querySelectorAll(".btn").forEach(function (btn) {
    btn.addEventListener("mousemove", function (e) {
      var r = btn.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height / 2);
      btn.style.transform = "translate(" + (dx * 0.12).toFixed(1) + "px," + (dy * 0.18).toFixed(1) + "px)";
    });
    btn.addEventListener("mouseleave", function () { btn.style.transform = ""; });
  });
})();
