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

  function renderLightbox(index) {
    const list = visibleCards();
    if (!list.length) return;
    currentIndex = (index + list.length) % list.length;
    const card = list[currentIndex];

    if (imgEl) {
      imgEl.src = card.dataset.image || "";
      imgEl.alt = card.dataset.title || "Campus memory";
    }
    if (titleEl) titleEl.textContent = card.dataset.title || "";
    if (badgeEl) badgeEl.textContent = card.dataset.category || "";
    if (dateEl) dateEl.textContent = card.dataset.date || "";
    if (locEl) locEl.textContent = card.dataset.location ? "• " + card.dataset.location : "";
    if (captionEl) captionEl.textContent = card.dataset.caption || "";

    const single = list.length <= 1;
    if (prevBtn) prevBtn.hidden = single;
    if (nextBtn) nextBtn.hidden = single;
  }

  function openLightbox(card) {
    const list = visibleCards();
    const idx = list.indexOf(card);
    if (idx === -1) return;
    lastFocused = document.activeElement;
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

  if (prevBtn) {
    prevBtn.addEventListener("click", function () {
      renderLightbox(currentIndex - 1);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", function () {
      renderLightbox(currentIndex + 1);
    });
  }

  document.addEventListener("keydown", function (e) {
    if (lightbox.hidden) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") renderLightbox(currentIndex - 1);
    if (e.key === "ArrowRight") renderLightbox(currentIndex + 1);
  });

  applyFilter(activeCategory);
})();
