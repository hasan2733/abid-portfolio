(function () {
  "use strict";

  const SCRIPT_URL = (document.currentScript && document.currentScript.src) || "";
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
      if (roleEl) roleEl.classList.add("is-typing-done");
    });
  }

  const MOTION_MODES = [
    { id: "cartoon-pop", label: "3D Pop" },
    { id: "holo-spin", label: "360° Holo Spin" },
    { id: "levitate", label: "Zero-G Float" },
    { id: "wobble-swing", label: "Playful Swing" },
    { id: "gyro-zoom", label: "Gyro Tilt" },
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
    }, 1900);
  }

  function updateStageCue(wrap, view) {
    const cue = wrap.querySelector(".hero__stage-cue");
    if (!cue) return;
    if (view === "real") {
      cue.innerHTML = '<span class="hero__stage-cue-dot" aria-hidden="true"></span>Tap for 3D Avatar';
    } else {
      cue.innerHTML = '<span class="hero__stage-cue-dot" aria-hidden="true"></span>3D Live &middot; Drag to Orbit';
    }
  }

  function updateMoodButtons(wrap, view, moodId) {
    const buttons = wrap.querySelectorAll("[data-mood-pick]");
    buttons.forEach(function (btn) {
      const pick = btn.dataset.moodPick;
      const active = view === "real" ? pick === "real" : pick === moodId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    updateStageCue(wrap, view);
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

  function createAvatar3DBridge(wrap, frame) {
    const host = frame.querySelector(".hero__avatar-3d-host");
    if (!host) return null;

    let controller = null;
    let loadingPromise = null;
    let desiredMood = wrap.dataset.avatarMood || "happy";
    let desiredActive = wrap.dataset.portraitView === "cartoon";
    let heroVisible = true;
    let queuedMotion = "";

    function isDarkTheme() {
      return document.documentElement.getAttribute("data-theme") === "dark";
    }

    function syncActiveState() {
      if (!controller) return;
      controller.setActive(desiredActive && heroVisible);
    }

    function ensureLoaded() {
      if (controller) return Promise.resolve(controller);
      if (loadingPromise) return loadingPromise;

      const scriptUrl = SCRIPT_URL
        ? new URL("./avatar-3d.min.js?v=4", SCRIPT_URL).href
        : "./js/avatar-3d.min.js?v=4";
      loadingPromise = import(scriptUrl)
        .then(function (mod) {
          if (!mod || typeof mod.mountAvatar3D !== "function") return null;
          return mod.mountAvatar3D(host, {
            mood: desiredMood,
            active: desiredActive && heroVisible,
          });
        })
        .then(function (mounted) {
          if (!mounted) return null;
          controller = mounted;
          controller.setTheme(isDarkTheme());
          wrap.classList.add("is-3d-ready");
          if (queuedMotion) {
            controller.triggerMotion(queuedMotion);
            queuedMotion = "";
          }
          return controller;
        })
        .catch(function () {
          // Graceful fallback: keep cartoon/photo rendering seamlessly if WebGL fails
          return null;
        });

      return loadingPromise;
    }

    // Observe day/night changes for 3D rim lighting
    if ("MutationObserver" in window) {
      const themeObs = new MutationObserver(function () {
        if (controller) controller.setTheme(isDarkTheme());
      });
      themeObs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }

    // Pause WebGL render loop when hero is scrolled out of view
    if ("IntersectionObserver" in window && hero) {
      const heroObs = new IntersectionObserver(
        function (entries) {
          heroVisible = entries[0] ? entries[0].isIntersecting : true;
          syncActiveState();
        },
        { threshold: 0.05 }
      );
      heroObs.observe(hero);
    }

    return {
      preload: function () {
        return ensureLoaded();
      },
      setViewAndMood: function (view, mood) {
        desiredActive = view === "cartoon";
        if (mood) desiredMood = mood;
        if (desiredActive) {
          ensureLoaded().then(function (ctrl) {
            if (!ctrl) return;
            if (mood) ctrl.setMood(desiredMood);
            syncActiveState();
          });
        } else {
          syncActiveState();
        }
      },
      triggerMotion: function (modeId) {
        if (controller) {
          controller.triggerMotion(modeId);
        } else {
          queuedMotion = modeId;
          ensureLoaded();
        }
      },
      getController: function () {
        return controller;
      },
    };
  }

  function triggerPhotoMotion(wrap, frame, bridge, mode, showToast, nextView, nextMood) {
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
      const view = wrap.dataset.portraitView || "real";
      const mood = wrap.dataset.avatarMood || "happy";
      updateMoodButtons(wrap, view, mood);
      if (bridge) {
        bridge.setViewAndMood(view, mood);
      }
    };

    if (prefersReducedMotion || document.body.dataset.portraitMotion === "false") {
      applyState();
      if (showToast) {
        const moodItem = MOOD_LIST.find(function (m) {
          return m.id === wrap.dataset.avatarMood;
        });
        const label =
          wrap.dataset.portraitView === "real"
            ? "Real Photo"
            : "3D Avatar · " + (moodItem ? moodItem.label : "Happy");
        showMotionToast(wrap, label);
      }
      return;
    }

    const activeMode = mode || MOTION_MODES[0];
    wrap.dataset.clickMotion = activeMode.id;
    wrap.classList.remove("is-pulsing", "is-animating");
    void wrap.offsetWidth;
    wrap.classList.add("is-pulsing", "is-animating");

    applyState();

    // Play genuine 3D bone motion when in 3D Avatar view
    if (bridge && (nextView || wrap.dataset.portraitView) === "cartoon") {
      bridge.triggerMotion(activeMode.id);
    }

    clearTimeout(wrap._animTimer);
    wrap._animTimer = setTimeout(function () {
      wrap.classList.remove("is-animating");
    }, 960);

    if (showToast) {
      const targetView = nextView || wrap.dataset.portraitView;
      const targetMood = nextMood || wrap.dataset.avatarMood || "happy";
      const moodItem = MOOD_LIST.find(function (m) {
        return m.id === targetMood;
      });
      const viewLabel =
        targetView === "real"
          ? "Real Photo"
          : "3D Avatar (" + (moodItem ? moodItem.label : "Happy") + ")";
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

    const initialView =
      document.body.dataset.portraitView || wrap.dataset.portraitView || "real";
    const initialMood =
      document.body.dataset.portraitMood || wrap.dataset.avatarMood || "happy";
    const autoMorph = document.body.dataset.autoMorph === "true";

    wrap.dataset.portraitView = initialView;
    wrap.dataset.avatarMood = initialMood;
    wrap.dataset.moodUnlocked = initialView === "cartoon" ? "true" : "false";
    applyCartoonMoodImage(wrap, initialMood);
    updateMoodButtons(wrap, initialView, initialMood);

    const bridge = createAvatar3DBridge(wrap, frame);

    const defaultId =
      document.body.dataset.portraitMode || wrap.dataset.clickMotion || "cartoon-pop";
    let modeIndex = MOTION_MODES.findIndex(function (m) {
      return m.id === defaultId;
    });
    if (modeIndex === -1) modeIndex = 0;

    let moodIndex = MOOD_LIST.findIndex(function (m) {
      return m.id === initialMood;
    });
    if (moodIndex === -1) moodIndex = 0;

    let userInteracted = false;

    // Warm 3D WebGL bundle silently after page load without blocking FCP/LCP
    if (bridge) {
      if (initialView === "cartoon") {
        bridge.preload();
      } else {
        window.addEventListener(
          "load",
          function () {
            if ("requestIdleCallback" in window) {
              requestIdleCallback(
                function () {
                  bridge.preload();
                },
                { timeout: 2200 }
              );
            } else {
              setTimeout(function () {
                bridge.preload();
              }, 1200);
            }
          },
          { once: true }
        );
      }
    }

    if (!prefersReducedMotion && document.body.dataset.portraitMotion !== "false") {
      if (initialView === "real" && autoMorph) {
        setTimeout(function () {
          if (userInteracted) return;
          triggerPhotoMotion(wrap, frame, bridge, MOTION_MODES[0], true, "cartoon", initialMood);
        }, 1850);
      } else if (initialView === "cartoon") {
        setTimeout(function () {
          if (userInteracted) return;
          triggerPhotoMotion(wrap, frame, bridge, MOTION_MODES[modeIndex], false, null, null);
        }, 900);
      }
    }

    // Direct drag-to-orbit 3D head/bust + click distinction
    let dragState = null;
    let suppressClickUntil = 0;

    frame.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (wrap.dataset.portraitView !== "cartoon") {
        if (bridge) bridge.preload();
        return;
      }
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    });

    frame.addEventListener("pointermove", function (e) {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.lastX;
      const dy = e.clientY - dragState.lastY;
      dragState.lastX = e.clientX;
      dragState.lastY = e.clientY;

      if (!dragState.moved) {
        if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) < 6) {
          return;
        }
        dragState.moved = true;
        wrap.classList.add("is-dragging");
        try {
          frame.setPointerCapture(e.pointerId);
        } catch (_) {}
        const ctrl = bridge && bridge.getController();
        if (ctrl) ctrl.startDrag();
      }

      const ctrl = bridge && bridge.getController();
      if (ctrl) ctrl.dragBy(dx, dy);
    });

    function finishDrag(e) {
      if (!dragState || (e && e.pointerId !== dragState.pointerId)) return;
      if (dragState.moved) {
        suppressClickUntil = performance.now() + 90;
        wrap.classList.remove("is-dragging");
        const ctrl = bridge && bridge.getController();
        if (ctrl) ctrl.endDrag();
        try {
          frame.releasePointerCapture(dragState.pointerId);
        } catch (_) {}
      }
      dragState = null;
    }

    frame.addEventListener("pointerup", finishDrag);
    frame.addEventListener("pointercancel", finishDrag);

    frame.addEventListener("click", function () {
      if (performance.now() < suppressClickUntil) return;

      const firstReveal = wrap.dataset.moodUnlocked !== "true";
      userInteracted = true;
      wrap.dataset.moodUnlocked = "true";

      if (firstReveal || wrap.dataset.portraitView === "real") {
        triggerPhotoMotion(wrap, frame, bridge, MOTION_MODES[modeIndex], true, "cartoon", initialMood);
        return;
      }

      // Already in 3D Avatar: play a fresh 3D motion & mood on every click!
      modeIndex = (modeIndex + 1) % MOTION_MODES.length;
      moodIndex = (moodIndex + 1) % MOOD_LIST.length;
      const nextMood = MOOD_LIST[moodIndex].id;
      triggerPhotoMotion(wrap, frame, bridge, MOTION_MODES[modeIndex], true, "cartoon", nextMood);
    });

    wrap.querySelectorAll("[data-mood-pick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        userInteracted = true;
        wrap.dataset.moodUnlocked = "true";
        const pick = btn.dataset.moodPick;
        modeIndex = (modeIndex + 1) % MOTION_MODES.length;
        if (pick === "real") {
          triggerPhotoMotion(wrap, frame, bridge, MOTION_MODES[modeIndex], true, "real", null);
        } else {
          moodIndex = Math.max(
            0,
            MOOD_LIST.findIndex(function (m) {
              return m.id === pick;
            })
          );
          triggerPhotoMotion(wrap, frame, bridge, MOTION_MODES[modeIndex], true, "cartoon", pick);
        }
      });
    });

    const spinBtn = wrap.querySelector("[data-motion-spin]");
    if (spinBtn) {
      spinBtn.addEventListener("click", function () {
        userInteracted = true;
        wrap.dataset.moodUnlocked = "true";
        const holo = MOTION_MODES.find(function (m) {
          return m.id === "holo-spin";
        });
        triggerPhotoMotion(wrap, frame, bridge, holo, true, "cartoon", wrap.dataset.avatarMood || "happy");
      });
    }

    const supportsFineHover = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;
    if (!supportsFineHover || prefersReducedMotion || document.body.dataset.portraitMotion === "false") {
      return;
    }

    let portraitRaf = 0;
    let portraitEvent = null;
    wrap.addEventListener("pointermove", function (e) {
      portraitEvent = e;
      if (portraitRaf) return;
      portraitRaf = requestAnimationFrame(function () {
        portraitRaf = 0;
        const ev = portraitEvent;
        if (!ev || wrap.classList.contains("is-animating") || wrap.dataset.portraitView === "cartoon") {
          return;
        }
        const rect = frame.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const nx = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height) * 2 - 1));

        frame.style.setProperty("--photo-rx", (-ny * 7).toFixed(2) + "deg");
        frame.style.setProperty("--photo-ry", (nx * 7).toFixed(2) + "deg");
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
      let rect = null;
      let raf = 0;
      let lastEvent = null;
      let enterScrollY = 0;
      card.addEventListener("pointerenter", function () {
        rect = card.getBoundingClientRect();
        enterScrollY = window.scrollY;
      });
      card.addEventListener(
        "pointermove",
        function (e) {
          lastEvent = e;
          if (raf) return;
          raf = requestAnimationFrame(function () {
            raf = 0;
            if (!rect) {
              rect = card.getBoundingClientRect();
              enterScrollY = window.scrollY;
            }
            const top = rect.top + (enterScrollY - window.scrollY);
            card.style.setProperty("--spotlight-x", lastEvent.clientX - rect.left + "px");
            card.style.setProperty("--spotlight-y", lastEvent.clientY - top + "px");
          });
        },
        { passive: true }
      );
      card.addEventListener("pointerleave", function () {
        rect = null;
      });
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
    window.addEventListener(
      "scroll",
      function () {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(function () {
          scrollRaf = 0;
          updateScroll();
        });
      },
      { passive: true }
    );
    window.addEventListener(
      "resize",
      function () {
        measureScrollable();
        updateScroll();
      },
      { passive: true }
    );
    updateScroll();
  }

  initHero();
  initInteractivePortrait();
  initCardSpotlight();
  initScrollIndicators();

  document.querySelectorAll(".reveal").forEach(function (el) {
    el.classList.add("is-visible");
  });

  if (prefersReducedMotion) return;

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
