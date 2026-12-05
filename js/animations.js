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

  function triggerPhotoMotion(wrap, frame, mode, showToast, nextView) {
    if (!wrap) return;

    const applyView = function () {
      if (nextView) {
        wrap.dataset.portraitView = nextView;
      }
    };

    if (prefersReducedMotion || document.body.dataset.portraitMotion === "false") {
      applyView();
      if (showToast) {
        const viewLabel = wrap.dataset.portraitView === "real" ? "Real Photo" : "Cartoon Avatar";
        showMotionToast(wrap, viewLabel);
      }
      return;
    }

    const activeMode = mode || MOTION_MODES[0];
    wrap.dataset.clickMotion = activeMode.id;
    wrap.classList.remove("is-pulsing", "is-animating");
    void wrap.offsetWidth;
    wrap.classList.add("is-pulsing", "is-animating");

    if (activeMode.id === "holo-spin") {
      setTimeout(applyView, 240);
    } else {
      applyView();
    }

    clearTimeout(wrap._animTimer);
    wrap._animTimer = setTimeout(function () {
      wrap.classList.remove("is-animating");
    }, 980);

    if (showToast) {
      const viewLabel = (nextView || wrap.dataset.portraitView) === "real" ? "Real Photo" : "Cartoon Avatar";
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

    const initialView = document.body.dataset.portraitView || wrap.dataset.portraitView || "cartoon";
    wrap.dataset.portraitView = initialView;

    const defaultId = document.body.dataset.portraitMode || wrap.dataset.clickMotion || "cartoon-pop";
    let modeIndex = MOTION_MODES.findIndex(function (m) {
      return m.id === defaultId;
    });
    if (modeIndex === -1) modeIndex = 0;
    wrap.dataset.clickMotion = MOTION_MODES[modeIndex].id;

    if (!prefersReducedMotion && document.body.dataset.portraitMotion !== "false") {
      setTimeout(function () {
        triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], false, null);
      }, 1150);
    }

    frame.addEventListener("click", function () {
      modeIndex = (modeIndex + 1) % MOTION_MODES.length;
      const nextView = wrap.dataset.portraitView === "cartoon" ? "real" : "cartoon";
      triggerPhotoMotion(wrap, frame, MOTION_MODES[modeIndex], true, nextView);
    });

    const supportsFineHover = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;
    if (!supportsFineHover || prefersReducedMotion || document.body.dataset.portraitMotion === "false") {
      return;
    }

    wrap.addEventListener("pointermove", function (e) {
      if (wrap.classList.contains("is-animating")) return;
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

    wrap.addEventListener("pointerleave", function () {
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
      ".hero__card, .project-card, .achievement-card, .cert-card, .skills-grid__item, .testimonial-card, .education-card--large, .blog-card, .campus-card";

    document.querySelectorAll(selector).forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--spotlight-x", e.clientX - rect.left + "px");
        card.style.setProperty("--spotlight-y", e.clientY - rect.top + "px");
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

    function updateScroll() {
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio =
        scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;

      document.documentElement.style.setProperty(
        "--scroll-progress",
        ratio.toFixed(4)
      );

      if (ringProgress) {
        ringProgress.style.strokeDashoffset = String(
          circumference * (1 - ratio)
        );
      }

      backToTop.classList.toggle("is-visible", window.scrollY > 360);
    }

    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll, { passive: true });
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
      rootMargin: "0px 0px -40px 0px",
      threshold: 0.12,
    }
  );

  reveals.forEach(function (el) {
    observer.observe(el);
  });

  const skillsSection = document.getElementById("skills");
  if (skillsSection && "IntersectionObserver" in window) {
    const chipObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.querySelectorAll(".skill-chip").forEach(function (chip, idx) {
            setTimeout(function () {
              chip.classList.add("is-pulsed");
            }, idx * 60);
          });
          chipObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.25 }
    );
    chipObserver.observe(skillsSection);
  }
})();
