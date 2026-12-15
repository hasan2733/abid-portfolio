/* Day / night toggle: persisted choice, system preference as default. */
(function () {
  var KEY = "abid-theme";
  var root = document.documentElement;

  function current() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }
  function apply(theme, save) {
    root.setAttribute("data-theme", theme);
    if (save) { try { localStorage.setItem(KEY, theme); } catch (e) {} }
    var dark = theme === "dark";
    document.querySelectorAll(".theme-toggle").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? "Switch to day mode" : "Switch to night mode");
      btn.title = dark ? "Day mode" : "Night mode";
      var icon = btn.querySelector(".theme-toggle__icon");
      if (icon) icon.textContent = dark ? "☀️" : "🌙";
    });
    /* Two theme-color metas ship (media light/dark); updating only the
       first left system-dark + site-light with dark browser chrome.
       Pin every meta to the chosen site theme. */
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    if (!metas.length) {
      var meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
      metas = [meta];
    }
    metas.forEach(function (meta) {
      meta.setAttribute("content", dark ? "#0d1526" : "#ffffff");
    });
  }

  function mount() {
    var existing=document.querySelector(".theme-toggle"); if (existing) { existing.addEventListener("click",function(){apply(current()==="dark"?"light":"dark",true);}); apply(current(), false); requestAnimationFrame(function(){root.classList.add("theme-ready");}); return; }
    /* Fallback only (pages should ship the static button): mount in the
       header bar before the hamburger, never inside .nav__menu, where
       it was hidden behind the mobile panel and shifted desktop layout. */
    var nav = document.querySelector(".site-header nav") || document.querySelector(".site-header");
    if (!nav) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-toggle";
    btn.innerHTML = '<span class="theme-toggle__icon" aria-hidden="true">🌙</span>';
    btn.addEventListener("click", function () {
      apply(current() === "dark" ? "light" : "dark", true);
    });
    var burger = nav.querySelector(".nav__toggle");
    if (burger) nav.insertBefore(btn, burger);
    else nav.appendChild(btn);
    apply(current(), false);
    requestAnimationFrame(function () { root.classList.add("theme-ready"); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  /* Follow system changes only while the visitor has not chosen. */
  try {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", function (e) {
      var saved = null;
      try { saved = localStorage.getItem(KEY); } catch (err) {}
      if (!saved) apply(e.matches ? "dark" : "light", false);
    });
    /* Keep open tabs in sync when the toggle is used in another tab. */
    window.addEventListener("storage", function (e) {
      if (e.key === KEY && (e.newValue === "dark" || e.newValue === "light")) {
        apply(e.newValue, false);
      }
    });
  } catch (e) {}
})();
