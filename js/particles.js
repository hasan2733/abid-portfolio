(function () {
  "use strict";

  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.body.dataset.particles === "false"
  ) {
    return;
  }

  const hero = document.getElementById("hero");
  if (!hero) return;

  const canvas = document.createElement("canvas");
  canvas.className = "hero-particles";
  canvas.setAttribute("aria-hidden", "true");
  hero.querySelector(".container")?.prepend(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const count = saveData ? 16 : isMobile ? 24 : 44;
  const linkDist = isMobile ? 115 : 150;
  const pointerLinkDist = isMobile ? 130 : 175;
  const maxSignals = isMobile ? 3 : 6;
  const particles = [];
  const signals = [];
  const ripples = [];
  const pointer = { x: 0, y: 0, active: false };

  let logicalW = 0;
  let logicalH = 0;

  function resize() {
    const container = canvas.parentElement || hero;
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    logicalW = rect.width;
    logicalH = rect.height;
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    canvas.style.width = logicalW + "px";
    canvas.style.height = logicalH + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initParticles() {
    particles.length = 0;
    signals.length = 0;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * logicalW,
        y: Math.random() * logicalH,
        vx: (Math.random() - 0.5) * 0.36,
        vy: (Math.random() - 0.5) * 0.36,
        r: Math.random() * 1.6 + 0.6,
        energy: 0,
      });
    }
  }

  let heroRect = null;
  hero.addEventListener("pointerenter", function () { heroRect = canvas.getBoundingClientRect(); });
  hero.addEventListener("pointermove", function (e) {
    if (!heroRect) heroRect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - heroRect.left;
    pointer.y = e.clientY - heroRect.top;
    pointer.active = true;
  }, { passive: true });

  hero.addEventListener("pointerleave", function () {
    pointer.active = false;
    heroRect = null;
  });
  // Cached rect is viewport-relative: scrolling under a stationary
  // pointer would offset every pointer link until re-enter.
  window.addEventListener("scroll", function () { heroRect = null; }, { passive: true });

  window.addEventListener("abid:photo-pulse", function (e) {
    const rect = canvas.getBoundingClientRect();
    const cx = e.detail?.clientX != null ? e.detail.clientX - rect.left : logicalW * 0.72;
    const cy = e.detail?.clientY != null ? e.detail.clientY - rect.top : logicalH * 0.45;
    const mode = e.detail?.mode || "cartoon-pop";

    if (mode === "holo-spin") {
      ripples.push({ x: cx, y: cy, r: 24, maxR: 380, alpha: 0.52 });
      ripples.push({ x: cx, y: cy, r: 8, maxR: 260, alpha: 0.42 });
    } else if (mode === "levitate") {
      ripples.push({ x: cx, y: cy, r: 30, maxR: 420, alpha: 0.5 });
      for (let i = 0; i < particles.length; i++) {
        particles[i].vy -= 0.25;
      }
    } else if (mode === "wobble-swing") {
      ripples.push({ x: cx, y: cy, r: 26, maxR: 360, alpha: 0.48 });
      for (let i = 0; i < particles.length; i++) {
        particles[i].vx += (i % 2 === 0 ? 0.22 : -0.22);
      }
    } else if (mode === "gyro-zoom" || mode === "elastic-burst") {
      ripples.push({ x: cx, y: cy, r: 22, maxR: 460, alpha: 0.56 });
    } else {
      ripples.push({ x: cx, y: cy, r: 28, maxR: 340, alpha: 0.45 });
    }
  });

  function spawnSignal(i, j) {
    if (signals.length >= maxSignals) return;
    signals.push({ a: i, b: j, t: 0, speed: 0.025 + Math.random() * 0.02 });
  }

  let heroVisible = true;
  let rafId = 0;
  let lastTick = 0;
  function tick(now) {
    rafId = 0;
    if (!heroVisible || document.hidden) { lastTick = 0; return; }
    // Velocities below were tuned per-frame at 60Hz; scale by elapsed
    // time so 120/144Hz displays do not run the field 2x+ faster.
    const dt = lastTick ? Math.min(2.5, (now - lastTick) / 16.667) : 1;
    lastTick = now;
    ctx.clearRect(0, 0, logicalW, logicalH);

    for (let k = ripples.length - 1; k >= 0; k--) {
      const rp = ripples[k];
      rp.r += 5.5 * dt;
      rp.alpha *= Math.pow(0.965, dt);
      if (rp.r >= rp.maxR || rp.alpha < 0.02) {
        ripples.splice(k, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(59, 130, 246, " + rp.alpha.toFixed(3) + ")";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (pointer.active) {
        const pdx = pointer.x - p.x;
        const pdy = pointer.y - p.y;
        const pDist = Math.sqrt(pdx * pdx + pdy * pdy);
        if (pDist > 18 && pDist < pointerLinkDist) {
          p.x += (pdx / pDist) * 0.14 * dt;
          p.y += (pdy / pDist) * 0.14 * dt;
          p.energy = Math.max(p.energy, 1 - pDist / pointerLinkDist);
        }
      }

      for (let k = 0; k < ripples.length; k++) {
        const rp = ripples[k];
        const rdx = p.x - rp.x;
        const rdy = p.y - rp.y;
        const rDist = Math.sqrt(rdx * rdx + rdy * rdy);
        if (Math.abs(rDist - rp.r) < 18 && rDist > 1) {
          p.energy = 1;
          p.x += (rdx / rDist) * 0.6 * dt;
          p.y += (rdy / rDist) * 0.6 * dt;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 0 || p.x > logicalW) p.vx *= -1;
      if (p.y < 0 || p.y > logicalH) p.vy *= -1;
      p.x = Math.max(0, Math.min(logicalW, p.x));
      p.y = Math.max(0, Math.min(logicalH, p.y));
      p.energy *= Math.pow(0.94, dt);

      const nodeAlpha = 0.52 + p.energy * 0.42;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + p.energy * 1.1, 0, Math.PI * 2);
      ctx.fillStyle =
        p.energy > 0.25
          ? "rgba(37, 99, 235, " + nodeAlpha.toFixed(2) + ")"
          : "rgba(44, 82, 130, " + nodeAlpha.toFixed(2) + ")";
      ctx.fill();

      if (pointer.active) {
        const pdx = pointer.x - p.x;
        const pdy = pointer.y - p.y;
        const pDist = Math.sqrt(pdx * pdx + pdy * pdy);
        if (pDist < pointerLinkDist) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.strokeStyle =
            "rgba(37, 99, 235, " + (0.24 * (1 - pDist / pointerLinkDist)).toFixed(2) + ")";
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
      }

      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < linkDist * linkDist) {
          const dist = Math.sqrt(distSq);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle =
            "rgba(44, 82, 130, " + (0.16 * (1 - dist / linkDist)).toFixed(2) + ")";
          ctx.lineWidth = 0.65;
          ctx.stroke();

          if (Math.random() < 0.0022) {
            spawnSignal(i, j);
          }
        }
      }
    }

    for (let s = signals.length - 1; s >= 0; s--) {
      const sig = signals[s];
      const a = particles[sig.a];
      const b = particles[sig.b];
      if (!a || !b) {
        signals.splice(s, 1);
        continue;
      }
      sig.t += sig.speed * dt;
      if (sig.t >= 1) {
        b.energy = Math.max(b.energy, 0.75);
        signals.splice(s, 1);
        continue;
      }
      const sx = a.x + (b.x - a.x) * sig.t;
      const sy = a.y + (b.y - a.y) * sig.t;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(59, 130, 246, 0.85)";
      ctx.fill();
    }

    rafId = requestAnimationFrame(tick);
  }
  function startParticles() {
    if (!rafId && heroVisible && !document.hidden) { lastTick = 0; rafId = requestAnimationFrame(tick); }
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      heroVisible = entries[0].isIntersecting;
      startParticles();
    }, { rootMargin: "80px" }).observe(hero);
  }
  document.addEventListener("visibilitychange", startParticles);

  resize();
  initParticles();
  startParticles();

  let resizeTimer;
  window.addEventListener(
    "resize",
    function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resize();
        initParticles();
      }, 150);
    },
    { passive: true }
  );
})();
