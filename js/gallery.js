(function () {
  "use strict";

  const section = document.getElementById("university-life");
  if (!section) return;

  const filterBar = section.querySelector(".campus-filters");
  const cards = Array.from(section.querySelectorAll(".campus-card"));
  const lightbox = document.getElementById("campus-lightbox");
  if (!cards.length) return;

  let activeCategory = "all";
  let currentIndex = 0;
  let lastFocused = null;

  function visibleCards() {
    return cards.filter(function (card) {
      return !card.classList.contains("is-filtered-out");
    });
  }

  function applyFilter(category) {
    activeCategory = category;
    cards.forEach(function (card) {
      const cardCat = (card.dataset.category || "").toLowerCase();
      const match = category === "all" || cardCat === category.toLowerCase();
      card.classList.toggle("is-filtered-out", !match);
    });

    var track = section.querySelector(".campus-grid");
    if (track) track.scrollLeft = 0;

    if (filterBar) {
      filterBar.querySelectorAll(".campus-filter-btn").forEach(function (btn) {
        const isCurrent = (btn.dataset.filter || "").toLowerCase() === category.toLowerCase();
        btn.classList.toggle("is-active", isCurrent);
        btn.setAttribute("aria-selected", String(isCurrent));
      });
    }
  }

  if (filterBar) {
    filterBar.addEventListener("click", function (e) {
      const btn = e.target.closest(".campus-filter-btn");
      if (!btn) return;
      applyFilter(btn.dataset.filter || "all");
    });
  }

  if (!lightbox) return;

  const imgEl = lightbox.querySelector(".campus-lightbox__img");
  const titleEl = lightbox.querySelector(".campus-lightbox__title");
  const badgeEl = lightbox.querySelector(".campus-lightbox__badge");
  const dateEl = lightbox.querySelector(".campus-lightbox__date");
  const locEl = lightbox.querySelector(".campus-lightbox__location");
  const captionEl = lightbox.querySelector(".campus-lightbox__caption");
  const closeBtn = lightbox.querySelector(".campus-lightbox__close");
  const prevBtn = lightbox.querySelector("[data-lightbox-prev]");
  const nextBtn = lightbox.querySelector("[data-lightbox-next]");

  let galleryIndex = 0;

  function cardGallery(card) {
    return card && card.dataset.gallery ? card.dataset.gallery.split("|").filter(Boolean) : [];
  }

  function cardCaptions(card) {
    return card && card.dataset.galleryCaptions ? card.dataset.galleryCaptions.split("|") : [];
  }

  function renderLightbox(index) {
    const list = visibleCards();
    if (!list.length) return;
    currentIndex = (index + list.length) % list.length;
    const card = list[currentIndex];
    const gallery = cardGallery(card);
    if (galleryIndex >= gallery.length) galleryIndex = 0;

    if (imgEl) {
      imgEl.src = gallery.length ? gallery[galleryIndex] : (card.dataset.image || "");
      imgEl.alt = card.dataset.title || "Campus memory";
    }
    if (titleEl) titleEl.textContent = card.dataset.title || "";
    if (badgeEl) badgeEl.textContent = card.dataset.category || "";
    if (dateEl) dateEl.textContent = card.dataset.date || "";
    if (locEl) locEl.textContent = card.dataset.location ? "• " + card.dataset.location : "";
    if (captionEl) {
      captionEl.textContent = (cardCaptions(card)[galleryIndex] || card.dataset.caption || "") +
        (gallery.length > 1 ? " (Photo " + (galleryIndex + 1) + " of " + gallery.length + " — use arrows to see all)" : "");
    }

    const single = list.length <= 1 && gallery.length <= 1;
    if (prevBtn) prevBtn.hidden = single;
    if (nextBtn) nextBtn.hidden = single;
  }

  function openLightbox(card) {
    const list = visibleCards();
    const idx = list.indexOf(card);
    if (idx === -1) return;
    lastFocused = document.activeElement;
    galleryIndex = 0;
    renderLightbox(idx);
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    if (closeBtn) closeBtn.focus();
  }

  function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus();
    }
  }

  cards.forEach(function (card) {
    card.addEventListener("click", function () {
      openLightbox(card);
    });
  });

  lightbox.querySelectorAll("[data-lightbox-close]").forEach(function (el) {
    el.addEventListener("click", closeLightbox);
  });

  function stepLightbox(dir) {
    const card = visibleCards()[currentIndex];
    const gallery = cardGallery(card);
    if (gallery.length > 1) {
      galleryIndex = (galleryIndex + dir + gallery.length) % gallery.length;
      renderLightbox(currentIndex);
    } else {
      galleryIndex = 0;
      renderLightbox(currentIndex + dir);
    }
  }

  if (prevBtn) prevBtn.addEventListener("click", function () { stepLightbox(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { stepLightbox(1); });

  document.addEventListener("keydown", function (e) {
    if (lightbox.hidden) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") stepLightbox(-1);
    if (e.key === "ArrowRight") stepLightbox(1);
  });


  /* --- Highlights-style slow auto-slide for ALL University Life cards ---
     Continuous slow drift with a seamless loop (cloned cards), prev/next
     shift one card, pause/play toggle. Manual swipe/wheel holds it briefly;
     keyboard focus pauses it. Respects prefers-reduced-motion. */
  (function autoSlide() {
    var track = section.querySelector(".campus-grid");
    if (!track) return;

    // Clone cards once for the seamless loop; clones open the same lightbox.
    cards.forEach(function (card) {
      var clone = card.cloneNode(true);
      clone.classList.add("campus-card--clone");
      clone.classList.remove("reveal", "reveal-delay-1", "reveal-delay-2", "reveal-delay-3");
      clone.setAttribute("aria-hidden", "true");
      clone.tabIndex = -1;
      clone.addEventListener("click", function () { openLightbox(card); });
      track.appendChild(clone);
    });
    var clones = Array.from(track.querySelectorAll(".campus-card--clone"));

    function syncClones() {
      // Clones only make the auto-slide loop seamless, which needs the
      // visible cards to overflow the track. When the filtered set fits
      // (e.g. Events = the single Job Fair card), a visible clone is a
      // duplicate next to the original, so hide clones until overflow.
      var visible = visibleCards();
      var contentWidth = visible.reduce(function (sum, card) {
        return sum + card.getBoundingClientRect().width;
      }, 0) + Math.max(visible.length - 1, 0) * 18; // 18px flex gap
      var clonesNeeded = contentWidth > track.clientWidth + 4;
      clones.forEach(function (clone, i) {
        clone.classList.toggle(
          "is-filtered-out",
          !clonesNeeded || cards[i].classList.contains("is-filtered-out")
        );
      });
      if (!clonesNeeded) track.scrollLeft = 0;
    }
    if (filterBar) filterBar.addEventListener("click", function () { setTimeout(syncClones, 0); });
    var cloneResizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(cloneResizeTimer);
      cloneResizeTimer = setTimeout(syncClones, 150);
    }, { passive: true });
    syncClones();

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var SPEED = 32; // px per second — slow drift, like a highlights marquee
    var playing = !reduced;
    var holdUntil = 0;
    var last = null;

    var toggleBtn = section.querySelector("[data-campus-toggle]");
    var toggleIcon = section.querySelector("[data-campus-toggle-icon]");
    function renderToggle() {
      if (toggleIcon) toggleIcon.innerHTML = playing ? "&#10073;&#10073;" : "&#9654;";
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-label", playing ? "Pause auto-slide" : "Play auto-slide");
        toggleBtn.setAttribute("aria-pressed", String(!playing));
      }
    }
    if (toggleBtn) toggleBtn.addEventListener("click", function () { playing = !playing; renderToggle(); ensureLoop(); });
    renderToggle();

    function cardPitch() {
      var visible = visibleCards();
      if (!visible.length) return 318;
      return visible[0].getBoundingClientRect().width + 18;
    }
    function shift(dir) {
      holdUntil = Date.now() + 3500;
      track.scrollBy({ left: dir * cardPitch(), behavior: "smooth" });
    }
    var prevBtn = section.querySelector("[data-campus-prev]");
    var nextBtn = section.querySelector("[data-campus-next]");
    if (prevBtn) prevBtn.addEventListener("click", function () { shift(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { shift(1); });

    function hold(ms) { holdUntil = Date.now() + ms; }
    track.addEventListener("pointerdown", function () { hold(5000); });
    track.addEventListener("touchstart", function () { hold(5000); }, { passive: true });
    track.addEventListener("wheel", function () { hold(5000); }, { passive: true });
    track.addEventListener("focusin", function () { hold(60000); });
    track.addEventListener("focusout", function () { hold(1000); });

    // Cached: measuring every card on every frame forced layout each tick.
    var cachedLoop = null;
    function loopWidth() {
      if (cachedLoop === null) {
        cachedLoop = visibleCards().reduce(function (sum, card) {
          return sum + card.getBoundingClientRect().width + 18;
        }, 0);
      }
      return cachedLoop;
    }
    section.querySelectorAll("[data-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () { cachedLoop = null; });
    });
    var loopResizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(loopResizeTimer);
      loopResizeTimer = setTimeout(function () { cachedLoop = null; }, 150);
    }, { passive: true });

    var sectionVisible = true;
    var rafId = 0;
    function ensureLoop() {
      if (!rafId && sectionVisible && playing && !document.hidden) {
        last = null;
        rafId = requestAnimationFrame(step);
      }
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        sectionVisible = entries[0].isIntersecting;
        last = null;
        ensureLoop();
      }, { rootMargin: "100px" }).observe(section);
    }
    document.addEventListener("visibilitychange", ensureLoop);
    function step(now) {
      rafId = 0;
      // Stop entirely when offscreen / paused / hidden instead of waking
      // the main thread 60x/s forever; IO, toggle and visibilitychange
      // restart via ensureLoop(). Hold/lightbox are temporary: keep going.
      if (!sectionVisible || !playing || document.hidden) { last = null; return; }
      rafId = requestAnimationFrame(step);
      if (last === null) { last = now; return; }
      var dt = Math.min(now - last, 100) / 1000;
      last = now;
      if (Date.now() < holdUntil) return;
      if (lightbox && !lightbox.hidden) return;
      var loop = loopWidth();
      if (loop <= track.clientWidth + 4) return; // everything fits, no need to move
      track.scrollLeft += SPEED * dt;
      if (track.scrollLeft >= loop) track.scrollLeft -= loop; // seamless loop
    }
    ensureLoop();
  })();

  applyFilter(activeCategory);
})();

/* Slow crossfade: every gallery card cycles photos on one shared 7.5s
   timer (uniform speed, regardless of photo count or card position);
   pauses on hover/focus, hidden tab,
   open lightbox and filtered-out cards. Clickable dash indicators under
   the photo jump straight to that photo (caption stays in sync) and
   restart the timer. Reduced motion: no auto-cycle, dashes still work. */
(function crossfade() {
  var INTERVAL = 7500;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lightbox = document.getElementById("campus-lightbox");
  var controllers = [];
  var globalTimer = null;
  var sectionVisible = true;
  var preloaded = {};
  function preload(url) {
    if (!url || preloaded[url]) return;
    preloaded[url] = true;
    var img = new Image();
    img.decoding = "async";
    img.src = url;
    if (img.decode) img.decode().catch(function () {});
  }
  function restartTimer() {
    if (reduced) return;
    if (globalTimer) clearInterval(globalTimer);
    globalTimer = setInterval(function () {
      controllers.forEach(function (c) { c.tick(); });
    }, INTERVAL);
  }
  document.querySelectorAll(".campus-card[data-gallery]").forEach(function (card) {
    var photos = card.dataset.gallery.split("|").filter(Boolean);
    var media = card.querySelector(".campus-card__media");
    var base = card.querySelector(".campus-card__img");
    if (!media || !base || photos.length < 2) return;
    var fade = document.createElement("img");
    fade.className = "campus-card__img campus-card__img--fade";
    fade.alt = ""; fade.setAttribute("aria-hidden", "true");
    fade.loading = "lazy"; fade.decoding = "async";
    media.appendChild(fade);
    var captions = card.dataset.galleryCaptions ? card.dataset.galleryCaptions.split("|") : [];
    var captionEl = card.querySelector(".campus-card__caption");

    /* Dash indicators (---) under the photo. Spans, not buttons: the card
       itself is a <button>, so nested buttons would be invalid HTML.
       Keyboard users get the same photos via the lightbox arrows. */
    var dotsWrap = document.createElement("span");
    dotsWrap.className = "campus-card__dots";
    dotsWrap.setAttribute("aria-hidden", "true");
    var dots = photos.map(function (_, i) {
      var dot = document.createElement("span");
      dot.className = "campus-card__dot" + (i === 0 ? " is-active" : "");
      dot.title = "Photo " + (i + 1) + " of " + photos.length;
      dot.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        show(i);
        restartTimer();
      });
      dotsWrap.appendChild(dot);
      return dot;
    });
    media.appendChild(dotsWrap);

    var idx = 0, paused = false, token = 0;
    card.addEventListener("mouseenter", function () { paused = true; });
    card.addEventListener("mouseleave", function () { paused = false; });
    card.addEventListener("focus", function () { paused = true; });
    card.addEventListener("blur", function () { paused = false; });

    function show(next) {
      idx = ((next % photos.length) + photos.length) % photos.length;
      var my = ++token;
      dots.forEach(function (dot, i) {
        dot.classList.toggle("is-active", i === idx);
      });
      function reveal() {
        if (my !== token) return;
        fade.classList.add("is-visible");
        if (captionEl && captions[idx]) {
          captionEl.classList.add("is-fading");
          setTimeout(function () {
            if (my !== token) return;
            captionEl.textContent = captions[idx];
            captionEl.classList.remove("is-fading");
          }, reduced ? 0 : 380);
        }
        setTimeout(function () {
          if (my !== token) return;
          base.src = photos[idx];
          // The base img sits inside <picture><source srcset="...webp">,
          // and a matching <source> wins over img.src — without updating
          // it too, the card reverts to the first photo after the fade.
          var source = base.parentElement && base.parentElement.querySelector("source");
          if (source) source.srcset = photos[idx].replace(/\.jpe?g$/i, ".webp");
          fade.classList.remove("is-visible");
        }, reduced ? 0 : 1700);
      }
      fade.onload = reveal;
      fade.src = photos[idx];
      if (fade.complete && fade.naturalWidth) reveal();
      // Decode the next photo during the 7.5s dwell so the tick itself
      // never waits on image decode (the visible crossfade hitch).
      preload(photos[(idx + 1) % photos.length]);
    }

    controllers.push({
      tick: function () {
        if (paused || document.hidden || !sectionVisible || card.classList.contains("is-filtered-out") ||
            (lightbox && !lightbox.hidden)) return;
        show(idx + 1);
      },
      preloadNext: function () { preload(photos[(idx + 1) % photos.length]); }
    });
  });
  var section = document.getElementById("university-life");
  if (section && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      sectionVisible = entries[0].isIntersecting;
      if (sectionVisible) controllers.forEach(function (c) { c.preloadNext(); });
    }, { rootMargin: "600px" }).observe(section);
  }
  restartTimer();
})();
