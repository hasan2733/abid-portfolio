(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const hero = document.getElementById("hero");
  const roleEl = document.querySelector(".hero__role");

  function initHero() {
    if (!hero) return;

    if (prefersReducedMotion) {
      hero.classList.add("is-loaded");
      if (roleEl) roleEl.classList.add("is-typing-done");
      return;
    }

    requestAnimationFrame(function () {
      hero.classList.add("is-loaded");
    });

    if (roleEl && roleEl.dataset.roleText) {
      typeRoleText(roleEl, roleEl.dataset.roleText);
    }
  }

  function typeRoleText(el, fullText) {
    el.textContent = "";
    let i = 0;
    const speed = 22;

    function step() {
      if (i <= fullText.length) {
        el.textContent = fullText.slice(0, i);
        i += 1;
        setTimeout(step, speed);
      } else {
        el.classList.add("is-typing-done");
      }
    }

    setTimeout(step, 700);
  }

  const MOTION_MODES = [
    { id: "cartoon-pop", label: "Comic Pop" },
    { id: "holo-spin", label: "3D Holo Flip" },
    { id: "levitate", label: "Quantum Bounce" },
    { id: "wobble-swing", label: "Cartoon Wobble" },
    { id: "gyro-zoom", label: "Gyro Sweep" },
    { id: "elastic-burst", label: "Elastic Pulse" },
  ];

  const MOOD_LIST = [
    { id: "happy", label: "Happy" },
    { id: "focused", label: "Focused" },
    { id: "curious", label: "Curious" },
    { id: "cool", label: "Wink" },
  ];

  function showMotionToast(wrap, text) {
    const toast = wrap.querySelector(".hero__motion-toast");
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add("is-visible");
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 1700);
  }

  function updateMoodButtons(wrap, view, moodId) {
    const buttons = wrap.querySelectorAll("[data-mood-pick]");
    buttons.forEach(function (btn) {
      const pick = btn.dataset.moodPick;
      const active = view === "real" ? pick === "real" : pick === moodId;
      btn.classList.toggle("is-active", active);
    });
  }

  function applyCartoonMoodImage(wrap, moodId) {
    const attrKey = "mood" + moodId.charAt(0).toUpperCase() + moodId.slice(1);
    const moodUrl = wrap.dataset[attrKey];
    const cartoonImg = wrap.querySelector(".hero__photo--cartoon");
    if (!moodUrl || !cartoonImg) return;

    const pic = cartoonImg.closest("picture");
    const source = pic ? pic.querySelector('source[type="image/webp"]') : null;
    if (source) {
      source.srcset = moodUrl.replace(/\.(jpg|jpeg|png)$/i, ".webp");
    }
    cartoonImg.src = moodUrl;
  }

  function prefetchMoodImages(wrap) {
    ["happy", "focused", "curious", "cool"].forEach(function (m) {
      const attrKey = "mood" + m.charAt(0).toUpperCase() + m.slice(1);
      const url = wrap.dataset[attrKey];
      if (!url) return;
      const pre = new Image();
      pre.decoding = "async";
      pre.src = url;
    });
  }

  function initLivingAvatarCanvas(wrap, frame) {
    const canvas = frame.querySelector(".hero__avatar-eyes-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const supportsFineHover = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;

    let width = 280;
    let height = 280;
    let dpr = 1;
    let heroVisible = true;
    let rafId = 0;

    let targetEyeX = 0;
    let targetEyeY = 0;
    let curEyeX = 0;
    let curEyeY = 0;

    let targetHeadX = 0;
    let targetHeadY = 0;
    let curHeadX = 0;
    let curHeadY = 0;

    let pointerActive = false;
    let lastPointerTime = 0;
    let nextGlanceAt = performance.now() + 1800;
    let nextBlinkAt = performance.now() + 2600;
    let blinkProgress = 0;
    let blinking = false;
    let doubleBlinkQueued = false;

    function resizeCanvas() {
      const rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function isCalibratedAvatar() {
      const img = wrap.querySelector(".hero__photo--cartoon");
      const src = img ? img.getAttribute("src") || "" : "";
      return /profile-cartoon|avatar-(focused|curious|cool)/i.test(src);
    }

    function drawSingleEye(cxNorm, cyNorm, rxNorm, ryNorm, lookX, lookY, blinkAmt, isFocused) {
      const s = width / 640;
      const cx = cxNorm * s;
      const cy = cyNorm * s;
      const rx = rxNorm * s;
      const ry = ryNorm * s;
      const irisR = 13.6 * s;
      const pupilR = 7.2 * s;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();

      // Natural soft Pixar sclera shading
      const scleraGrad = ctx.createRadialGradient(cx, cy + 2 * s, 2 * s, cx, cy, rx * 1.15);
      scleraGrad.addColorStop(0, "rgb(232, 224, 222)");
      scleraGrad.addColorStop(0.7, "rgb(212, 200, 200)");
      scleraGrad.addColorStop(1, "rgb(174, 158, 162)");
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4);

      // Moving iris + pupil
      const ix = cx + lookX * s;
      const iy = cy + lookY * s;

      const irisGrad = ctx.createRadialGradient(ix - 2 * s, iy - 2 * s, 1 * s, ix, iy, irisR);
      irisGrad.addColorStop(0, "#5c3926");
      irisGrad.addColorStop(0.65, "#2b160c");
      irisGrad.addColorStop(1, "#120905");
      ctx.beginPath();
      ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
      ctx.fillStyle = irisGrad;
      ctx.fill();

      // Pupil
      ctx.beginPath();
      ctx.arc(ix, iy, pupilR, 0, Math.PI * 2);
      ctx.fillStyle = "#0b0705";
      ctx.fill();

      // Twin catchlights
      ctx.beginPath();
      ctx.arc(ix - 4.3 * s, iy - 4.4 * s, 3.3 * s, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ix + 4.1 * s, iy + 4.0 * s, 1.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
      ctx.fill();

      if (isFocused) {
        ctx.fillStyle = "rgba(186, 230, 253, 0.14)";
        ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4);
      }

      // Upper lid ambient shadow
      const lidShadow = ctx.createLinearGradient(0, cy - ry, 0, cy - ry + 7 * s);
      lidShadow.addColorStop(0, "rgba(42, 18, 14, 0.42)");
      lidShadow.addColorStop(1, "rgba(42, 18, 14, 0)");
      ctx.fillStyle = lidShadow;
      ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, 8 * s);

      // Eyelid blink sweep
      if (blinkAmt > 0.02) {
        const lidBottom = cy - ry + (ry * 2 + 4 * s) * blinkAmt;
        const skinGrad = ctx.createLinearGradient(0, cy - ry - 4 * s, 0, lidBottom);
        skinGrad.addColorStop(0, "rgb(184, 118, 86)");
        skinGrad.addColorStop(1, "rgb(156, 94, 68)");
        ctx.fillStyle = skinGrad;
        ctx.beginPath();
        ctx.rect(cx - rx - 3, cy - ry - 4, rx * 2 + 6, lidBottom - (cy - ry - 4));
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(cx - rx - 1, lidBottom - 1.5 * s);
        ctx.quadraticCurveTo(cx, lidBottom + 4 * s * (1 - blinkAmt * 0.4), cx + rx + 1, lidBottom - 1.5 * s);
        ctx.strokeStyle = "rgb(48, 22, 18)";
        ctx.lineWidth = Math.max(1.4, 2.6 * s);
        ctx.stroke();
      }

      ctx.restore();
    }

    if (supportsFineHover) {
      document.addEventListener("pointermove", function (e) {
        if (wrap.dataset.portraitView !== "cartoon") return;
        const rect = frame.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 280));
        const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 240));
        targetEyeX = nx * 5.8;
        targetEyeY = ny * 3.6;
        targetHeadX = nx;
        targetHeadY = ny;
        pointerActive = true;
        lastPointerTime = performance.now();
      });
    }

    if ("IntersectionObserver" in window && hero) {
      const heroObs = new IntersectionObserver(
        function (entries) {
          heroVisible = entries[0]?.isIntersecting !== false;
          if (heroVisible && !rafId) {
            rafId = requestAnimationFrame(loop);
          }
        },
        { threshold: 0.05 }
      );
      heroObs.observe(hero);
    }

    function loop(now) {
      rafId = 0;
      if (!heroVisible) return;

      const isCartoon = wrap.dataset.portraitView === "cartoon";
      if (isCartoon) {
        if (pointerActive && now - lastPointerTime > 2600) {
          pointerActive = false;
        }

        // Idle natural eye glances
        if (!pointerActive && now >= nextGlanceAt) {
          const angle = Math.random() * Math.PI * 2;
          const mag = Math.random() < 0.35 ? 0 : 0.7;
          targetEyeX = Math.cos(angle) * 4.5 * mag;
          targetEyeY = Math.sin(angle) * 2.5 * mag;
          targetHeadX = targetEyeX * 0.08;
          targetHeadY = targetEyeY * 0.08;
          nextGlanceAt = now + 2200 + Math.random() * 2400;
        }

        // Smooth interpolation
        curEyeX += (targetEyeX - curEyeX) * 0.14;
        curEyeY += (targetEyeY - curEyeY) * 0.14;
        curHeadX += (targetHeadX - curHeadX) * 0.07;
        curHeadY += (targetHeadY - curHeadY) * 0.07;

        // Blink scheduler
        if (!blinking && now >= nextBlinkAt) {
          blinking = true;
          blinkProgress = 0;
          doubleBlinkQueued = Math.random() < 0.22;
        }
        let blinkAmt = 0;
        if (blinking) {
          blinkProgress += 0.13;
          if (blinkProgress >= 2) {
            blinking = false;
            blinkProgress = 0;
            nextBlinkAt = doubleBlinkQueued ? now + 150 : now + 2900 + Math.random() * 2400;
            doubleBlinkQueued = false;
          } else {
            blinkAmt = blinkProgress <= 1 ? blinkProgress : 2 - blinkProgress;
          }
        }

        // Organic idle head breathing + tilt
        const t = now * 0.001;
        const idleHeadX = Math.sin(t * 0.9) * 1.6;
        const idleHeadY = Math.sin(t * 1.45) * 2.0;
        const idleHeadRz = Math.sin(t * 0.75) * 1.3;

        if (!wrap.classList.contains("is-animating")) {
          frame.style.setProperty("--head-x", (idleHeadX + curHeadX * 3.2).toFixed(2) + "px");
          frame.style.setProperty("--head-y", (idleHeadY + curHeadY * 2.6).toFixed(2) + "px");
          frame.style.setProperty("--head-rz", (idleHeadRz + curHeadX * 2.1).toFixed(2) + "deg");
          frame.style.setProperty("--photo-rx", (-curHeadY * 6.5).toFixed(2) + "deg");
          frame.style.setProperty("--photo-ry", (curHeadX * 7.5).toFixed(2) + "deg");
        }

        ctx.clearRect(0, 0, width, height);
        if (isCalibratedAvatar()) {
          const mood = wrap.dataset.avatarMood || "happy";
          const isFocused = mood === "focused";
          const isWink = mood === "cool";
          const ry = mood === "curious" ? 14.5 : 13.0;
          if (!isWink) {
            drawSingleEye(269, 243, 21.5, ry, curEyeX, curEyeY, blinkAmt, isFocused);
          }
          drawSingleEye(372, 243, 21.5, ry, curEyeX, curEyeY, blinkAmt, isFocused);
        }
      } else {
        ctx.clearRect(0, 0, width, height);
        // Real-photo view: nothing to animate. A click switches to cartoon
        // and the pointer/observer paths restart the loop via startLoop.
        return;
      }

      rafId = requestAnimationFrame(loop);
    }

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas, { passive: true });
    wrap.addEventListener("click", function () {
      if (!rafId && heroVisible) rafId = requestAnimationFrame(loop);
    });
    rafId = requestAnimationFrame(loop);
  }

  function triggerPhotoMotion(wrap, frame, mode, showToast, nextView, nextMood) {
    if (!wrap) return;

    const applyState = function () {
      if (nextMood) {
        wrap.dataset.avatarMood = nextMood;
        applyCartoonMoodImage(wrap, nextMood);
      }
      if (nextView) {
        wrap.dataset.portraitView = nextView;
        if (nextView === "cartoon") {
          wrap.dataset.moodUnlocked = "true";
        }
      }
      updateMoodButtons(wrap, wrap.dataset.portraitView, wrap.dataset.avatarMood || "happy");
    };

    if (prefersReducedMotion || document.body.dataset.portraitMotion === "false") {
      applyState();
      if (showToast) {
        const moodItem = MOOD_LIST.find(function (m) { return m.id === wrap.dataset.avatarMood; });
        const label = wrap.dataset.portraitView === "real"
          ? "Real Photo"
          : "Avatar · " + (moodItem ? moodItem.label : "Happy");
        showMotionToast(wrap, label);
      }
      return;
    }

    const activeMode = mode || MOTION_MODES[0];
    wrap.dataset.clickMotion = activeMode.id;
    wrap.classList.remove("is-pulsing", "is-animating");
    void wrap.offsetWidth;
    wrap.classList.add("is-pulsing", "is-animating");

    if (activeMode.id === "holo-spin") {
      setTimeout(applyState, 240);
    } else {
      applyState();
    }

    clearTimeout(wrap._animTimer);
    wrap._animTimer = setTimeout(function () {
      wrap.classList.remove("is-animating");
    }, 980);

    if (showToast) {
      const targetView = nextView || wrap.dataset.portraitView;
      const targetMood = nextMood || wrap.dataset.avatarMood || "happy";
      const moodItem = MOOD_LIST.find(function (m) { return m.id === targetMood; });
      const viewLabel = targetView === "real"
        ? "Real Photo"
        : "Avatar (" + (moodItem ? moodItem.label : "Happy") + ")";
      showMotionToast(wrap, viewLabel + " · " + activeMode.label);
    }

    if (frame) {
      const rect = frame.getBoundingClientRect();
      window.dispatchEvent(
        new CustomEvent("abid:photo-pulse", {
          detail: {
            mode: activeMode.id,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2,
          },
        })
      );
    }
  }

  function initInteractivePortrait() {
    const wrap = document.querySelector("[data-photo-interactive]");
    if (!wrap) return;

    const frame = wrap.querySelector(".hero__photo-frame");
    if (!frame) return;

    const initialView = document.body.dataset.portraitView || wrap.dataset.portraitView || "real";
    const initialMood = document.body.dataset.portraitMood || wrap.dataset.avatarMood || "happy";
    const autoMorph = document.body.dataset.autoMorph === "true";

    wrap.dataset.portraitView = initialView;
    wrap.dataset.avatarMood = initialMood;
    wrap.dataset.moodUnlocked = initialView === "cartoon" ? "true" : "false";
    applyCartoonMoodImage(wrap, initialMood);
    updateMoodButtons(wrap, initialView, initialMood);

    const defaultId = document.body.dataset.portraitMode || wrap.dataset.clickMotion || "cartoon-pop";
    let modeIndex = MOTION_MODES.findIndex(function (m) {
      return m.id === defaultId;
    });
    if (modeIndex === -1) modeIndex = 0;

    let moodIndex = MOOD_LIST.findIndex(function (m) {
      return m.id === initialMood;
    });
    if (moodIndex === -1) moodIndex = 0;

    let userInteracted = false;

    window.addEventListener("load", function () {
      setTimeout(function () {
        prefetchMoodImages(wrap);
      }, 300);
    }, { once: true });

    // Real photo stays displayed until clicked (unless auto-morph is explicitly enabled)
    if (!prefersReducedMotion && document.body.dataset.portraitMotion !== "false") {
      if (initialView === "real" && autoMorph) {
        setTimeout(function () {
          if (userInteracted) return;
          triggerPhotoMotion(wrap, frame, MOTION_MODES[0], true, "cartoon", initialMood);
        }, 1850);
      } else if (initialView === "cartoon") {
        setTimeout(function () {
          if (userInteracted) return;
          triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], false, null, null);
        }, 1150);
      }
    }

    frame.addEventListener("click", function () {
      const firstReveal = wrap.dataset.moodUnlocked !== "true";
      userInteracted = true;
      wrap.dataset.moodUnlocked = "true";

      if (firstReveal && wrap.dataset.portraitView === "real") {
        triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], true, "cartoon", initialMood);
        return;
      }

      modeIndex = (modeIndex + 1) % MOTION_MODES.length;
      const nextView = wrap.dataset.portraitView === "cartoon" ? "real" : "cartoon";
      let nextMood = wrap.dataset.avatarMood || "happy";
      if (nextView === "cartoon") {
        moodIndex = (moodIndex + 1) % MOOD_LIST.length;
        nextMood = MOOD_LIST[moodIndex].id;
      }
      triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], true, nextView, nextMood);
    });

    wrap.querySelectorAll("[data-mood-pick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        userInteracted = true;
        const pick = btn.dataset.moodPick;
        modeIndex = (modeIndex + 1) % MOTION_MODES.length;
        if (pick === "real") {
          triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], true, "real", null);
        } else {
          moodIndex = Math.max(0, MOOD_LIST.findIndex(function (m) { return m.id === pick; }));
          triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], true, "cartoon", pick);
        }
      });
    });

    if (!prefersReducedMotion && document.body.dataset.portraitMotion !== "false") {
      initLivingAvatarCanvas(wrap, frame);
    }

    const supportsFineHover = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;
    if (!supportsFineHover || prefersReducedMotion || document.body.dataset.portraitMotion === "false") {
      return;
    }

    let portraitRaf = 0, portraitEvent = null;
    wrap.addEventListener("pointermove", function (e) {
      // Batch to one layout read + style write per frame; pointermove
      // can fire several times per frame on high-rate mice/trackpads.
      portraitEvent = e;
      if (portraitRaf) return;
      portraitRaf = requestAnimationFrame(function () {
        portraitRaf = 0;
        const e = portraitEvent;
        if (!e || wrap.classList.contains("is-animating") || wrap.dataset.portraitView === "cartoon") return;
        const rect = frame.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));

        frame.style.setProperty("--photo-rx", (-ny * 8).toFixed(2) + "deg");
        frame.style.setProperty("--photo-ry", (nx * 8).toFixed(2) + "deg");
        frame.style.setProperty("--photo-scale", "1.03");
        frame.style.setProperty("--sheen-x", ((nx * 0.5 + 0.5) * 100).toFixed(1) + "%");
        frame.style.setProperty("--sheen-y", ((ny * 0.5 + 0.5) * 100).toFixed(1) + "%");
      });
    });

    wrap.addEventListener("pointerleave", function () {
      if (wrap.dataset.portraitView === "cartoon") {
        frame.style.setProperty("--photo-scale", "1");
        return;
      }
        frame.style.setProperty("--photo-rx", "0deg");
        frame.style.setProperty("--photo-ry", "0deg");
      frame.style.setProperty("--photo-scale", "1");
    });
  }

  function initCardSpotlight() {
    if (
      prefersReducedMotion ||
      document.body.dataset.spotlight === "false" ||
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      return;
    }

    const selector =
      ".hero__card, .project-card, .achievement-card, .cert-card, .skills-grid__item, .testimonial-card, .education-card--large, .blog-card, .campus-card, .opensource-card";

    document.querySelectorAll(selector).forEach(function (card) {
      let rect = null, raf = 0, lastEvent = null, enterScrollY = 0;
      card.addEventListener("pointerenter", function () {
        rect = card.getBoundingClientRect();
        enterScrollY = window.scrollY;
      });
      card.addEventListener("pointermove", function (e) {
        lastEvent = e;
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          if (!rect) { rect = card.getBoundingClientRect(); enterScrollY = window.scrollY; }
          const top = rect.top + (enterScrollY - window.scrollY);
          card.style.setProperty("--spotlight-x", lastEvent.clientX - rect.left + "px");
          card.style.setProperty("--spotlight-y", lastEvent.clientY - top + "px");
        });
      }, { passive: true });
      card.addEventListener("pointerleave", function () { rect = null; });
    });
  }

  function initScrollIndicators() {
    const progressBar = document.createElement("div");
    progressBar.className = "scroll-progress";
    progressBar.setAttribute("aria-hidden", "true");
    document.body.prepend(progressBar);

    const circumference = 2 * Math.PI * 20;
    const backToTop = document.createElement("a");
    backToTop.className = "back-to-top";
    backToTop.href = "#top";
    backToTop.setAttribute("aria-label", "Back to top");
    backToTop.innerHTML =
      '<svg class="back-to-top__ring" viewBox="0 0 46 46" aria-hidden="true">' +
      '<circle class="back-to-top__track" cx="23" cy="23" r="20"></circle>' +
      '<circle class="back-to-top__progress" cx="23" cy="23" r="20"></circle>' +
      "</svg>" +
      '<svg class="back-to-top__arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<path fill="currentColor" d="M12 5.5l-6.5 6.5 1.4 1.4 4.1-4.1V19h2V9.3l4.1 4.1 1.4-1.4z"/>' +
      "</svg>";

    const ringProgress = backToTop.querySelector(".back-to-top__progress");
    if (ringProgress) {
      ringProgress.style.strokeDasharray = String(circumference);
      ringProgress.style.strokeDashoffset = String(circumference);
    }

    backToTop.addEventListener("click", function (e) {
      e.preventDefault();
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    });

    document.body.appendChild(backToTop);

    let scrollable = 0;
    function measureScrollable() {
      scrollable = document.documentElement.scrollHeight - window.innerHeight;
    }
    measureScrollable();
    window.addEventListener("load", measureScrollable, { once: true });
    // Content height keeps changing after load (gallery, GitHub data,
    // lazy images); remeasure then, not on every scroll frame, or the
    // bar finishes early / never reaches full.
    if ("ResizeObserver" in window) {
      new ResizeObserver(function () {
        measureScrollable();
        updateScroll();
      }).observe(document.body);
    }
    function updateScroll() {
      const ratio =
        scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;

      progressBar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";

      if (ringProgress) {
        ringProgress.style.strokeDashoffset = String(
          circumference * (1 - ratio)
        );
      }

      backToTop.classList.toggle("is-visible", window.scrollY > 360);
    }

    let scrollRaf = 0;
    window.addEventListener("scroll", function () {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(function () { scrollRaf = 0; updateScroll(); });
    }, { passive: true });
    window.addEventListener("resize", function () { measureScrollable(); updateScroll(); }, { passive: true });
    updateScroll();
  }

  initHero();
  initInteractivePortrait();
  initCardSpotlight();
  initScrollIndicators();

  if (prefersReducedMotion) {
    document.querySelectorAll(".reveal").forEach(function (el) {
      el.classList.add("is-visible");
    });
    document.querySelectorAll(".section__header.reveal").forEach(function (el) {
      el.classList.add("is-visible");
    });
    return;
  }

  const reveals = document.querySelectorAll(".reveal");

  if (!reveals.length || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) {
      el.classList.add("is-visible");
    });
    return;
  }

  // Uniform immediate reveal: everything is visible from the start,
  // so scrolling never triggers early/late pop-ins. The observer
  // below is kept only as a no-op safety net for late-added nodes.
  reveals.forEach(function (el) { el.classList.add("is-visible"); });

  const observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    {
      root: null,
      rootMargin: "0px 0px 80px 0px",
      threshold: 0.01,
    }
  );

  function revealVisibleFallback() {
    const viewH = window.innerHeight || document.documentElement.clientHeight || 800;
    reveals.forEach(function (el) {
      if (el.classList.contains("is-visible")) return;
      const rect = el.getBoundingClientRect();
      if (rect.top <= viewH * 0.96 && rect.bottom >= 0) {
        el.classList.add("is-visible");
        observer.unobserve(el);
      }
    });
  }

  reveals.forEach(function (el) {
    observer.observe(el);
  });

  revealVisibleFallback();
  window.addEventListener("resize", revealVisibleFallback, { passive: true });
  window.addEventListener("load", revealVisibleFallback, { once: true });

  const skillsSection = document.getElementById("skills");
  if (skillsSection && "IntersectionObserver" in window) {
    const chipObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.querySelectorAll(".skill-chip").forEach(function (chip) {
            chip.classList.add("is-pulsed");
          });
          chipObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.25 }
    );
    chipObserver.observe(skillsSection);
  }
})();
