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
    var btn = document.querySelector(".theme-toggle");
    if (btn) {
      var dark = theme === "dark";
      btn.setAttribute("aria-pressed", String(dark));
      btn.setAttribute("aria-label", dark ? "Switch to day mode" : "Switch to night mode");
      btn.title = dark ? "Day mode" : "Night mode";
      var icon = btn.querySelector(".theme-toggle__icon");
      if (icon) icon.textContent = dark ? "☀️" : "🌙";
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0d1526" : "#f8f9fa");
  }

  function mount() {
    var existing=document.querySelector(".theme-toggle"); if (existing) { existing.addEventListener("click",function(){apply(current()==="dark"?"light":"dark",true);}); apply(current(), false); requestAnimationFrame(function(){root.classList.add("theme-ready");}); return; }
    var nav = document.querySelector(".nav__menu") || document.querySelector(".site-header nav") || document.querySelector(".site-header");
    if (!nav) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-toggle";
    btn.innerHTML = '<span class="theme-toggle__icon" aria-hidden="true">🌙</span>';
    btn.addEventListener("click", function () {
      apply(current() === "dark" ? "light" : "dark", true);
    });
    if (nav.classList.contains("nav__menu")) {
      var li = document.createElement("li");
      li.className = "nav__item nav__item--theme";
      li.appendChild(btn);
      nav.appendChild(li);
    } else {
      nav.appendChild(btn);
    }
    apply(current(), false);
    requestAnimationFrame(function () { root.classList.add("theme-ready"); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  /* Follow system changes only while the visitor has not chosen. */
  try {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", function (e) {
      if (!localStorage.getItem(KEY)) apply(e.matches ? "dark" : "light", false);
    });
  } catch (e) {}
})();
