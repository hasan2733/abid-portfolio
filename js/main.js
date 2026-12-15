(function () {
  "use strict";

  const navToggle = document.querySelector(".nav__toggle");
  const navMenu = document.querySelector(".nav__menu");
  const navLinks = document.querySelectorAll(".nav__link[href^='#']");
  const allNavLinks = document.querySelectorAll(".nav__menu .nav__link");
  const sections = document.querySelectorAll("section[id]");

  // Footer year
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Mobile menu
  if (navToggle && navMenu) {
    function setMenu(open) {
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      navMenu.classList.toggle("is-open", open);
      document.body.classList.toggle("nav-open", open);
    }
    function menuOpen() {
      return navMenu.classList.contains("is-open");
    }

    navToggle.addEventListener("click", function () {
      setMenu(!menuOpen());
    });

    allNavLinks.forEach(function (link) {
      link.addEventListener("click", function () {
        setMenu(false);
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menuOpen()) {
        setMenu(false);
        navToggle.focus();
      }
    });

    document.addEventListener("click", function (e) {
      if (
        menuOpen() &&
        !navMenu.contains(e.target) &&
        !navToggle.contains(e.target)
      ) {
        setMenu(false);
      }
    });

    // Rotating/resizing past the breakpoint must not leave a stale
    // open state (and scroll lock) waiting on return to mobile width.
    const desktopMq = window.matchMedia("(min-width: 961px)");
    const onBreakpoint = function (e) {
      if (e.matches) setMenu(false);
    };
    if (desktopMq.addEventListener) desktopMq.addEventListener("change", onBreakpoint);
    else if (desktopMq.addListener) desktopMq.addListener(onBreakpoint);
  }

  // Active nav link on scroll
  function setActiveNav() {
    const scrollY = window.scrollY + 120;
    let current = "";

    sections.forEach(function (section) {
      const top = section.offsetTop;
      const height = section.offsetHeight;
      if (scrollY >= top && scrollY < top + height) {
        current = section.getAttribute("id") || "";
      }
    });

    navLinks.forEach(function (link) {
      const href = link.getAttribute("href");
      if (href === "#" + current) {
        link.classList.add("is-active");
      } else {
        link.classList.remove("is-active");
      }
    });
  }

  const siteHeader = document.querySelector(".site-header");

  function onScroll() {
    setActiveNav();
    if (siteHeader) {
      siteHeader.classList.toggle("is-scrolled", window.scrollY > 24);
    }
  }

  // Coalesce to one layout-reading pass per frame; raw scroll events
  // fire faster than frames and setActiveNav reads section offsets.
  let scrollRaf = 0;
  window.addEventListener("scroll", function () {
    if (scrollRaf) return;
    scrollRaf = window.requestAnimationFrame(function () {
      scrollRaf = 0;
      onScroll();
    });
  }, { passive: true });
  onScroll();

  // Smooth scroll for anchor links (enhancement)
  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener("click", function (e) {
      const id = anchor.getAttribute("href");
      if (!id || id === "#") return;

      const target = document.querySelector(id);
      if (!target) return;

      e.preventDefault();
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      target.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
      history.pushState(null, "", id);
    });
  });
})();
