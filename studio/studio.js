(function () {
  "use strict";

  const state = {
    backendMode: "local",
    username: null,
    activeTab: "overview",
    dirty: false,
    site: {},
    resume: {},
    summary: {},
    projects: [],
    posts: [],
    media: [],
    gitChanges: [],
    editingProjectSlug: null,
    editingPostSlug: null,
    mediaPickerCallback: null
  };

  const els = {
    offlineView: document.getElementById("offline-view"),
    setupView: document.getElementById("setup-view"),
    loginView: document.getElementById("login-view"),
    studioApp: document.getElementById("studio-app"),
    userPill: document.getElementById("user-pill"),
    saveState: document.getElementById("save-state"),
    studioNav: document.getElementById("studio-nav"),
    studioMain: document.getElementById("studio-main"),
    toastStack: document.getElementById("toast-stack"),
    passwordModal: document.getElementById("password-modal"),
    mediaModal: document.getElementById("media-modal"),
    mediaPickerGrid: document.getElementById("media-picker-grid"),
    compressModal: document.getElementById("compress-modal")
  };

  function esc(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function toast(message, type = "info") {
    const item = document.createElement("div");
    item.className = `toast is-${type}`;
    item.textContent = message;
    els.toastStack.appendChild(item);
    setTimeout(() => item.remove(), 3400);
  }

  function setDirty(flag) {
    state.dirty = flag;
    els.saveState.textContent = flag ? "Unsaved site changes" : "All changes synced";
    els.saveState.classList.toggle("is-dirty", flag);
  }

  async function api(url, options = {}) {
    if (state.backendMode === "github") {
      if (!window.PortfolioGitHubBackend) {
        throw new Error("GitHub Online Backend is unavailable.");
      }
      try {
        return await window.PortfolioGitHubBackend.handleApi(url, options);
      } catch (err) {
        if (err && err.statusCode === 401) {
          showView("offline");
        }
        throw err;
      }
    }

    const res = await fetch(url, {
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error("Backend did not return JSON");
    }
    if (!res.ok) {
      if (
        res.status === 401 &&
        url !== "/api/auth/login" &&
        url !== "/api/auth/key-login" &&
        url !== "/api/auth/me"
      ) {
        showView("login");
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function syncTopbarMode() {
    const isGitHub = state.backendMode === "github";
    els.userPill.textContent = state.username
      ? `@${state.username} · ${isGitHub ? "Online GitHub" : "Local"}`
      : isGitHub
      ? "Online GitHub"
      : "Local";
    const btnRebuild = document.getElementById("btn-rebuild");
    const btnPublish = document.getElementById("btn-publish");
    const btnPass = document.getElementById("btn-open-password");
    const btnSave = document.getElementById("btn-save-site");
    if (btnRebuild) btnRebuild.hidden = isGitHub;
    if (btnPublish) btnPublish.hidden = isGitHub;
    if (btnPass) btnPass.hidden = isGitHub;
    if (btnSave) btnSave.textContent = isGitHub ? "Save & Publish Live" : "Save & Rebuild";
  }

  function showView(view) {
    els.offlineView.hidden = view !== "offline";
    els.setupView.hidden = view !== "setup";
    els.loginView.hidden = view !== "login";
    els.studioApp.hidden = view !== "studio";
  }

  function ensureSiteDefaults() {
    const s = state.site;
    s.theme = s.theme || {
      primary_color: "#2c5282",
      accent_color: "#2563eb",
      enable_particles: true,
      enable_portrait_motion: true,
      portrait_default_mode: "orbital",
      enable_spotlight: true
    };
    s.sections = s.sections || {};
    s.social = s.social || {};
    s.about = s.about || {};
    s.contact = s.contact || {};
    s.orbit_badges = Array.isArray(s.orbit_badges) ? s.orbit_badges : ["AI / ML", "CSE · Research", "ICPC · Deep Learning"];
    s.education = Array.isArray(s.education) ? s.education : [];
    s.achievements = Array.isArray(s.achievements) ? s.achievements : [];
    s.skills = Array.isArray(s.skills) ? s.skills : [];
    s.certifications = Array.isArray(s.certifications) ? s.certifications : [];
    s.testimonials = Array.isArray(s.testimonials) ? s.testimonials : [];
    s.open_source = Array.isArray(s.open_source) ? s.open_source : [];
    s.university_life = s.university_life || { layout: "grid", photos: [] };
    if (!Array.isArray(s.university_life.photos)) s.university_life.photos = [];
  }

  async function loadAllData() {
    const [siteRes, projRes, blogRes, mediaRes, gitRes] = await Promise.all([
      api("/api/site"),
      api("/api/projects"),
      api("/api/blog"),
      api("/api/media"),
      api("/api/git/status")
    ]);
    state.site = siteRes.site || {};
    state.resume = siteRes.resume || {};
    state.summary = siteRes.summary || {};
    state.projects = projRes.projects || [];
    state.posts = blogRes.posts || [];
    state.media = mediaRes.files || [];
    state.gitChanges = gitRes.changes || [];
    ensureSiteDefaults();
    setDirty(false);
    renderActiveTab();
  }

  function previewSrc(relPath) {
    if (!relPath) return "";
    const override = window.PortfolioGitHubBackend?.getPreviewUrl?.(relPath);
    if (override) return override;
    if (/^(https?:\/\/|\/)/.test(relPath)) return relPath;
    if (relPath.startsWith("./")) return "../" + relPath.slice(2);
    return "../" + relPath;
  }

  async function performUpload(filename, dataUrl, folder, onUploaded, options = {}) {
    try {
      const data = await api("/api/upload", {
        method: "POST",
        body: JSON.stringify({
          filename,
          folder,
          asResume: Boolean(options.asResume),
          dataUrl
        })
      });
      const mediaRes = await api("/api/media");
      state.media = mediaRes.files || [];
      toast(`Uploaded ${data.filename}`, "success");
      onUploaded(data.path, data);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function openCompressModal(file, folder, onUploaded, options = {}) {
    const opt = window.PortfolioImageOptimizer;
    if (!opt || !els.compressModal) {
      const fallbackUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });
      await performUpload(file.name, fallbackUrl, folder, onUploaded, options);
      return;
    }

    const origDataUrl = await opt.readFileAsDataUrl(file);
    const origBytes = opt.estimateDataUrlBytes(origDataUrl) || file.size;

    const origImgEl = document.getElementById("cmp-orig-img");
    const newImgEl = document.getElementById("cmp-new-img");
    const origMetaEl = document.getElementById("cmp-orig-meta");
    const newMetaEl = document.getElementById("cmp-new-meta");
    const presetEl = document.getElementById("cmp-preset");
    const formatEl = document.getElementById("cmp-format");
    const maxDimEl = document.getElementById("cmp-maxdim");
    const qualityEl = document.getElementById("cmp-quality");
    const qualityValEl = document.getElementById("cmp-quality-val");
    const qualityWrapEl = document.getElementById("cmp-quality-wrap");
    const btnOrig = document.getElementById("btn-upload-original");
    const btnComp = document.getElementById("btn-upload-compressed");

    let latestCompressed = null;
    let renderToken = 0;

    origImgEl.src = origDataUrl;
    origMetaEl.textContent = opt.formatBytes(origBytes);
    newMetaEl.textContent = "Optimizing...";
    btnOrig.textContent = `Upload Original (${opt.formatBytes(origBytes)})`;
    btnComp.disabled = true;
    btnOrig.disabled = false;

    const applyPreset = (preset) => {
      if (preset === "balanced") {
        formatEl.value = "image/webp";
        maxDimEl.value = "1600";
        qualityEl.value = "86";
      } else if (preset === "ultra") {
        formatEl.value = "image/webp";
        maxDimEl.value = "2048";
        qualityEl.value = "92";
      } else if (preset === "compact") {
        formatEl.value = "image/webp";
        maxDimEl.value = "1280";
        qualityEl.value = "80";
      }
      qualityValEl.textContent = `${qualityEl.value}%`;
    };

    presetEl.value = "balanced";
    applyPreset("balanced");

    async function updatePreview() {
      const currentRun = ++renderToken;
      const fmt = formatEl.value;
      qualityWrapEl.style.opacity = fmt === "image/png" ? "0.45" : "1";
      qualityEl.disabled = fmt === "image/png";
      qualityValEl.textContent = `${qualityEl.value}%`;
      newMetaEl.textContent = "Compressing...";
      btnComp.disabled = true;

      try {
        const res = await opt.compressDataUrl(origDataUrl, file.name, {
          format: fmt,
          maxDim: Number(maxDimEl.value),
          quality: Number(qualityEl.value) / 100
        });
        if (currentRun !== renderToken) return;
        latestCompressed = res;
        origMetaEl.textContent = `${opt.formatBytes(res.origBytes)} · ${res.origWidth}×${res.origHeight}`;
        newImgEl.src = res.dataUrl;
        const diffLabel = res.savedPct > 0
          ? `${res.savedPct}% smaller`
          : res.savedPct < 0
          ? `${Math.abs(res.savedPct)}% larger`
          : "same size";
        newMetaEl.textContent = `${opt.formatBytes(res.bytes)} · ${res.width}×${res.height} (${diffLabel})`;
        btnComp.textContent = `Compress & Upload (${opt.formatBytes(res.bytes)})`;
        btnComp.disabled = false;
      } catch (err) {
        if (currentRun !== renderToken) return;
        newMetaEl.textContent = err.message || "Preview failed";
      }
    }

    presetEl.onchange = () => {
      if (presetEl.value !== "custom") applyPreset(presetEl.value);
      updatePreview();
    };
    formatEl.onchange = () => {
      presetEl.value = "custom";
      updatePreview();
    };
    maxDimEl.onchange = () => {
      presetEl.value = "custom";
      updatePreview();
    };
    qualityEl.oninput = () => {
      presetEl.value = "custom";
      qualityValEl.textContent = `${qualityEl.value}%`;
    };
    qualityEl.onchange = () => {
      presetEl.value = "custom";
      updatePreview();
    };

    btnOrig.onclick = async () => {
      btnOrig.disabled = true;
      btnComp.disabled = true;
      els.compressModal.hidden = true;
      await performUpload(file.name, origDataUrl, folder, onUploaded, options);
    };

    btnComp.onclick = async () => {
      if (!latestCompressed) return;
      btnOrig.disabled = true;
      btnComp.disabled = true;
      els.compressModal.hidden = true;
      await performUpload(latestCompressed.filename, latestCompressed.dataUrl, folder, onUploaded, options);
    };

    els.compressModal.hidden = false;
    await updatePreview();
  }

  function pickAndUpload(folder, onUploaded, options = {}) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = options.accept || "image/*";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      if (
        !options.asResume &&
        !options.skipOptimizer &&
        window.PortfolioImageOptimizer?.isCompressibleImage(file)
      ) {
        openCompressModal(file, folder, onUploaded, options).catch((err) => {
          toast(err.message || "Could not prepare image", "error");
        });
        return;
      }

      const reader = new FileReader();
      reader.onload = async () => {
        await performUpload(file.name, reader.result, folder, onUploaded, options);
      };
      reader.readAsDataURL(file);
    });
    input.click();
  }

  function openMediaPicker(onSelect) {
    state.mediaPickerCallback = onSelect;
    const images = state.media.filter((m) => m.type === "image");
    els.mediaPickerGrid.innerHTML = images.length
      ? images
          .map(
            (img) => `
          <div class="media-tile">
            <img src="${esc(previewSrc(img.path))}" alt="${esc(img.name)}">
            <div class="media-tile-body">
              <div class="media-tile-name">${esc(img.name)}</div>
              <button class="btn btn-primary btn-sm" type="button" data-pick-path="${esc(img.path)}">Use Image</button>
            </div>
          </div>`
          )
          .join("")
      : '<p class="muted">No images found in assets/images/.</p>';

    els.mediaPickerGrid.querySelectorAll("[data-pick-path]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.pickPath;
        els.mediaModal.hidden = true;
        if (state.mediaPickerCallback) state.mediaPickerCallback(chosen);
      });
    });

    els.mediaModal.hidden = false;
  }

  async function saveSiteAndRebuild() {
    try {
      const res = await api("/api/site", {
        method: "PUT",
        body: JSON.stringify(state.site)
      });
      state.summary = res.summary || {};
      const gitRes = await api("/api/git/status");
      state.gitChanges = gitRes.changes || [];
      setDirty(false);
      toast(
        state.backendMode === "github"
          ? "Saved & published to GitHub! Live site updates in ~45s."
          : "Saved settings and rebuilt portfolio!",
        "success"
      );
      if (state.activeTab === "overview") renderActiveTab();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function moveItem(arr, index, delta) {
    const target = index + delta;
    if (target < 0 || target >= arr.length) return;
    const [item] = arr.splice(index, 1);
    arr.splice(target, 0, item);
    setDirty(true);
    renderActiveTab();
  }

  function parsePosition(posStr) {
    const parts = String(posStr || "50% 34%").trim().split(/\s+/);
    const x = parseInt(parts[0], 10);
    const y = parseInt(parts[1], 10);
    return {
      x: Number.isFinite(x) ? Math.max(0, Math.min(100, x)) : 50,
      y: Number.isFinite(y) ? Math.max(0, Math.min(100, y)) : 34
    };
  }

  function renderOverviewTab() {
    const s = state.site;
    const sectionDefs = [
      ["about", "About"],
      ["education", "Education"],
      ["achievements", "Achievements"],
      ["certifications", "Certifications"],
      ["skills", "Skills"],
      ["projects", "Projects"],
      ["open_source", "Open Source Contributions"],
      ["university_life", "University Life"],
      ["testimonials", "Testimonials"],
      ["contact", "Contact"]
    ];

    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>Quick Actions — Easy Mode</h2>
          <span class="muted small">Last build: ${esc(state.summary.timestamp || "Not built yet")}</span>
        </div>
        <div class="quick-actions-grid">
          <button class="quick-action-btn" type="button" data-quick-tab="hero">
            <strong>Edit Portrait &amp; Intro</strong>
            <span>Change real photo, cartoon avatar &amp; bio tagline</span>
          </button>
          <button class="quick-action-btn" type="button" data-quick-tab="university">
            <strong>+ Add Campus Photo</strong>
            <span>Upload university memories &amp; pick crop focus</span>
          </button>
          <button class="quick-action-btn" type="button" data-quick-tab="projects" data-quick-new="project">
            <strong>+ Add New Project</strong>
            <span>Showcase code, live demo, video &amp; cover image</span>
          </button>
          <button class="quick-action-btn" type="button" data-quick-tab="blog" data-quick-new="post">
            <strong>+ Write Blog Post</strong>
            <span>Publish articles with clean cover &amp; tags</span>
          </button>
          <button class="quick-action-btn" type="button" data-quick-tab="about">
            <strong>Update About &amp; CV</strong>
            <span>Edit paragraphs or upload new Resume PDF</span>
          </button>
          ${state.backendMode === "local" ? `
          <button class="quick-action-btn" type="button" id="btn-quick-secret">
            <strong>Secret Quick Link</strong>
            <span>Copy 1-click private bookmark link to sign in</span>
          </button>` : `
          <button class="quick-action-btn" type="button" data-quick-tab="media">
            <strong>Media &amp; Contact</strong>
            <span>Upload new photos or edit contact settings</span>
          </button>`}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h2>Portfolio Overview</h2>
          <span class="muted small">${state.gitChanges.length ? `${state.gitChanges.length} uncommitted file(s)` : "Synced with git"}</span>
        </div>
        <div class="stat-grid">
          <div class="stat-card"><strong>${esc(state.summary.projectCount ?? state.projects.length)}</strong><span>Projects</span></div>
          <div class="stat-card"><strong>${esc(state.summary.campusPhotoCount ?? s.university_life.photos.length)}</strong><span>Campus Photos</span></div>
          <div class="stat-card"><strong>${esc(state.summary.blogPostCount ?? state.posts.length)}</strong><span>Blog Posts</span></div>
          <div class="stat-card"><strong>${esc(state.summary.achievementCount ?? s.achievements.length)}</strong><span>Achievements</span></div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Theme &amp; Animations</h3></div>
        <div class="grid-2">
          <div class="field">
            <label>Primary Brand Color</label>
            <div class="color-input-wrap">
              <input type="color" id="theme-primary-picker" value="${esc(s.theme.primary_color || "#2c5282")}">
              <input type="text" id="theme-primary-text" value="${esc(s.theme.primary_color || "#2c5282")}">
            </div>
          </div>
          <div class="field">
            <label>Accent / Pulse Color</label>
            <div class="color-input-wrap">
              <input type="color" id="theme-accent-picker" value="${esc(s.theme.accent_color || "#2563eb")}">
              <input type="text" id="theme-accent-text" value="${esc(s.theme.accent_color || "#2563eb")}">
            </div>
          </div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label for="theme-default-view">Initial Portrait Load</label>
            <select id="theme-default-view">
              <option value="real" ${s.theme.portrait_default_view !== "cartoon" ? "selected" : ""}>Real Photo First (Recommended)</option>
              <option value="cartoon" ${s.theme.portrait_default_view === "cartoon" ? "selected" : ""}>Cartoon Avatar Immediately</option>
            </select>
          </div>
          <div class="field">
            <label for="theme-default-mood">Default Avatar Mood</label>
            <select id="theme-default-mood">
              <option value="happy" ${(s.theme.portrait_default_mood || "happy") === "happy" ? "selected" : ""}>Happy</option>
              <option value="focused" ${s.theme.portrait_default_mood === "focused" ? "selected" : ""}>Focused (Coding)</option>
              <option value="curious" ${s.theme.portrait_default_mood === "curious" ? "selected" : ""}>Curious</option>
              <option value="cool" ${s.theme.portrait_default_mood === "cool" ? "selected" : ""}>Cool Wink</option>
            </select>
          </div>
          <div class="field">
            <label for="theme-default-motion">Starting Click Animation</label>
            <select id="theme-default-motion">
              <option value="cartoon-pop" ${(s.theme.portrait_default_mode || "cartoon-pop") === "cartoon-pop" ? "selected" : ""}>Comic Pop</option>
              <option value="holo-spin" ${s.theme.portrait_default_mode === "holo-spin" ? "selected" : ""}>3D Holo Flip</option>
              <option value="levitate" ${s.theme.portrait_default_mode === "levitate" ? "selected" : ""}>Quantum Bounce</option>
              <option value="wobble-swing" ${s.theme.portrait_default_mode === "wobble-swing" ? "selected" : ""}>Cartoon Wobble</option>
              <option value="gyro-zoom" ${s.theme.portrait_default_mode === "gyro-zoom" ? "selected" : ""}>Gyro Sweep</option>
              <option value="elastic-burst" ${s.theme.portrait_default_mode === "elastic-burst" ? "selected" : ""}>Elastic Pulse</option>
            </select>
          </div>
        </div>
        <div>
          <label class="toggle-row"><input type="checkbox" id="toggle-auto-morph" ${s.theme.portrait_auto_morph === true ? "checked" : ""}> Auto-morph Real Photo &rarr; Living Avatar on page load (off = click photo first)</label>
          <label class="toggle-row"><input type="checkbox" id="toggle-particles" ${s.theme.enable_particles !== false ? "checked" : ""}> Enable Neural Synapse Particles</label>
          <label class="toggle-row"><input type="checkbox" id="toggle-portrait" ${s.theme.enable_portrait_motion !== false ? "checked" : ""}> Enable Living Eye/Head Motion &amp; Click Animations</label>
          <label class="toggle-row"><input type="checkbox" id="toggle-spotlight" ${s.theme.enable_spotlight !== false ? "checked" : ""}> Enable Card Cursor Spotlight</label>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Section Visibility &amp; Headings</h3></div>
        ${sectionDefs
          .map(([key, label]) => {
            const cfg = s.sections[key] || { enabled: true, title: label, subtitle: "" };
            return `
              <div class="item-card">
                <div class="item-card-bar">
                  <label class="toggle-row" style="margin:0;">
                    <input type="checkbox" data-sec-enabled="${esc(key)}" ${cfg.enabled !== false ? "checked" : ""}>
                    <strong>${esc(label)} Section</strong>
                  </label>
                </div>
                <div class="grid-2">
                  <div class="field" style="margin-bottom:0;">
                    <label>Title</label>
                    <input type="text" data-sec-title="${esc(key)}" value="${esc(cfg.title || label)}">
                  </div>
                  <div class="field" style="margin-bottom:0;">
                    <label>Subtitle</label>
                    <input type="text" data-sec-sub="${esc(key)}" value="${esc(cfg.subtitle || "")}">
                  </div>
                </div>
              </div>`;
          })
          .join("")}
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Local Git Changes (${state.gitChanges.length})</h3></div>
        ${state.gitChanges.length ? `<pre class="code-box">${esc(state.gitChanges.join("\n"))}</pre>` : '<p class="muted">Working tree is clean.</p>'}
      </div>
    `;

    els.studioMain.querySelectorAll("[data-quick-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.quickNew === "project") state.editingProjectSlug = null;
        if (btn.dataset.quickNew === "post") state.editingPostSlug = null;
        state.activeTab = btn.dataset.quickTab;
        renderActiveTab();
      });
    });

    document.getElementById("btn-quick-secret")?.addEventListener("click", openSecurityModal);

    const bindColor = (pickerId, textId, key) => {
      const picker = document.getElementById(pickerId);
      const text = document.getElementById(textId);
      picker.addEventListener("input", () => {
        text.value = picker.value;
        s.theme[key] = picker.value;
        setDirty(true);
      });
      text.addEventListener("input", () => {
        if (/^#[0-9a-fA-F]{6}$/.test(text.value.trim())) {
          picker.value = text.value.trim();
        }
        s.theme[key] = text.value.trim();
        setDirty(true);
      });
    };
    bindColor("theme-primary-picker", "theme-primary-text", "primary_color");
    bindColor("theme-accent-picker", "theme-accent-text", "accent_color");

    document.getElementById("theme-default-view").addEventListener("change", (e) => {
      s.theme.portrait_default_view = e.target.value;
      setDirty(true);
    });
    document.getElementById("theme-default-mood").addEventListener("change", (e) => {
      s.theme.portrait_default_mood = e.target.value;
      setDirty(true);
    });
    document.getElementById("toggle-auto-morph").addEventListener("change", (e) => {
      s.theme.portrait_auto_morph = e.target.checked;
      setDirty(true);
    });
    document.getElementById("theme-default-motion").addEventListener("change", (e) => {
      s.theme.portrait_default_mode = e.target.value;
      setDirty(true);
    });
    document.getElementById("toggle-particles").addEventListener("change", (e) => {
      s.theme.enable_particles = e.target.checked;
      setDirty(true);
    });
    document.getElementById("toggle-portrait").addEventListener("change", (e) => {
      s.theme.enable_portrait_motion = e.target.checked;
      setDirty(true);
    });
    document.getElementById("toggle-spotlight").addEventListener("change", (e) => {
      s.theme.enable_spotlight = e.target.checked;
      setDirty(true);
    });

    sectionDefs.forEach(([key, label]) => {
      if (!s.sections[key]) s.sections[key] = { enabled: true, title: label, subtitle: "" };
      els.studioMain.querySelector(`[data-sec-enabled="${key}"]`).addEventListener("change", (e) => {
        s.sections[key].enabled = e.target.checked;
        setDirty(true);
      });
      els.studioMain.querySelector(`[data-sec-title="${key}"]`).addEventListener("input", (e) => {
        s.sections[key].title = e.target.value;
        setDirty(true);
      });
      els.studioMain.querySelector(`[data-sec-sub="${key}"]`).addEventListener("input", (e) => {
        s.sections[key].subtitle = e.target.value;
        setDirty(true);
      });
    });
  }

  function renderHeroTab() {
    const s = state.site;
    const pos = parsePosition(s.profile_image_position);
    const cPos = parsePosition(s.profile_cartoon_position || "50% 42%");
    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h2>Real Portrait &amp; Framing</h2></div>
        <div class="portrait-preview-box">
          <div class="portrait-circle">
            <img id="hero-preview-img" src="${esc(previewSrc(s.profile_image || "./assets/images/profile-placeholder.jpg"))}" alt="Portrait preview" style="object-position:${pos.x}% ${pos.y}%;">
          </div>
          <div style="flex:1; min-width:250px;">
            <div class="field">
              <label for="hero-profile-img">Real Portrait Image Path or URL</label>
              <input id="hero-profile-img" type="text" value="${esc(s.profile_image || "")}">
              <div class="upload-inline">
                <button class="btn btn-outline btn-sm" type="button" id="btn-upload-portrait">Upload New Photo</button>
                <button class="btn btn-outline btn-sm" type="button" id="btn-pick-portrait">Pick from Media</button>
              </div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Horizontal Focus (<span id="pos-x-val">${pos.x}%</span>)</label>
                <input id="pos-x-range" type="range" min="0" max="100" value="${pos.x}">
              </div>
              <div class="field">
                <label>Vertical Focus (<span id="pos-y-val">${pos.y}%</span>)</label>
                <input id="pos-y-range" type="range" min="0" max="100" value="${pos.y}">
              </div>
            </div>
            <div class="field">
              <label for="hero-profile-alt">Real Image Alt Text</label>
              <input id="hero-profile-alt" type="text" value="${esc(s.profile_image_alt || "")}">
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h2>Cartoon Avatar &amp; Framing</h2></div>
        <div class="portrait-preview-box">
          <div class="portrait-circle">
            <img id="hero-cartoon-preview-img" src="${esc(previewSrc(s.profile_cartoon_image || "./assets/images/profile-cartoon.jpg"))}" alt="Cartoon avatar preview" style="object-position:${cPos.x}% ${cPos.y}%;">
          </div>
          <div style="flex:1; min-width:250px;">
            <div class="field">
              <label for="hero-cartoon-img">Cartoon Avatar Path or URL</label>
              <input id="hero-cartoon-img" type="text" value="${esc(s.profile_cartoon_image || "./assets/images/profile-cartoon.jpg")}">
              <div class="upload-inline">
                <button class="btn btn-outline btn-sm" type="button" id="btn-upload-cartoon">Upload Avatar</button>
                <button class="btn btn-outline btn-sm" type="button" id="btn-pick-cartoon">Pick from Media</button>
              </div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Horizontal Focus (<span id="cpos-x-val">${cPos.x}%</span>)</label>
                <input id="cpos-x-range" type="range" min="0" max="100" value="${cPos.x}">
              </div>
              <div class="field">
                <label>Vertical Focus (<span id="cpos-y-val">${cPos.y}%</span>)</label>
                <input id="cpos-y-range" type="range" min="0" max="100" value="${cPos.y}">
              </div>
            </div>
            <div class="field">
              <label for="hero-cartoon-alt">Cartoon Avatar Alt Text</label>
              <input id="hero-cartoon-alt" type="text" value="${esc(s.profile_cartoon_alt || "")}">
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Orbiting Portrait Badges (up to 3)</h3></div>
        <div class="grid-3">
          ${[0, 1, 2]
            .map(
              (idx) => `
              <div class="field">
                <label>Badge ${idx + 1}</label>
                <input type="text" data-orbit-badge="${idx}" value="${esc(s.orbit_badges[idx] || "")}" placeholder="Optional badge">
              </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Hero Text, Brand &amp; Social Links</h3></div>
        <div class="grid-2">
          <div class="field"><label>Hero Eyebrow</label><input id="hero-eyebrow" type="text" value="${esc(s.hero_eyebrow || "")}"></div>
          <div class="field"><label>Hero Title (Name)</label><input id="hero-title" type="text" value="${esc(s.hero_title || "")}"></div>
          <div class="field"><label>Hero Role</label><input id="hero-role" type="text" value="${esc(s.hero_role || "")}"></div>
          <div class="field"><label>Nav Brand Text</label><input id="logo-text" type="text" value="${esc(s.logo_text || s.hero_title || "")}"></div>
          <div class="field"><label>Site Browser Title</label><input id="site-title" type="text" value="${esc(s.site_title || "")}"></div>
          <div class="field"><label>Footer Copyright Name</label><input id="footer-name" type="text" value="${esc(s.footer_name || s.hero_title || "")}"></div>
        </div>
        <div class="field"><label>Hero Tagline</label><textarea id="hero-tagline">${esc(s.hero_tagline || "")}</textarea></div>
        <div class="field"><label>Meta Description</label><input id="site-desc" type="text" value="${esc(s.site_description || "")}"></div>
        <div class="grid-2">
          <div class="field"><label>GitHub URL</label><input id="social-github" type="url" value="${esc(s.social.github || "")}"></div>
          <div class="field"><label>LinkedIn URL</label><input id="social-linkedin" type="url" value="${esc(s.social.linkedin || "")}"></div>
          <div class="field"><label>ICPC Global Profile URL</label><input id="social-icpc" type="url" placeholder="https://icpc.global/ICPCID/..." value="${esc(s.social.icpc || "")}"></div>
          <div class="field"><label>Email</label><input id="social-email" type="email" value="${esc(s.social.email || s.contact.email || "")}"></div>
        </div>
      </div>
    `;

    const imgInput = document.getElementById("hero-profile-img");
    const previewImg = document.getElementById("hero-preview-img");
    const rx = document.getElementById("pos-x-range");
    const ry = document.getElementById("pos-y-range");
    const updatePos = () => {
      const p = `${rx.value}% ${ry.value}%`;
      s.profile_image_position = p;
      previewImg.style.objectPosition = p;
      document.getElementById("pos-x-val").textContent = `${rx.value}%`;
      document.getElementById("pos-y-val").textContent = `${ry.value}%`;
      setDirty(true);
    };
    rx.addEventListener("input", updatePos);
    ry.addEventListener("input", updatePos);

    imgInput.addEventListener("input", (e) => {
      s.profile_image = e.target.value;
      previewImg.src = previewSrc(e.target.value);
      setDirty(true);
    });
    document.getElementById("btn-upload-portrait").addEventListener("click", () => {
      pickAndUpload("uploads", (uploadedPath) => {
        s.profile_image = uploadedPath;
        imgInput.value = uploadedPath;
        previewImg.src = previewSrc(uploadedPath);
        setDirty(true);
      });
    });
    document.getElementById("btn-pick-portrait").addEventListener("click", () => {
      openMediaPicker((chosen) => {
        s.profile_image = chosen;
        imgInput.value = chosen;
        previewImg.src = previewSrc(chosen);
        setDirty(true);
      });
    });

    document.getElementById("hero-profile-alt").addEventListener("input", (e) => { s.profile_image_alt = e.target.value; setDirty(true); });

    const cartoonInput = document.getElementById("hero-cartoon-img");
    const cartoonPreview = document.getElementById("hero-cartoon-preview-img");
    const crx = document.getElementById("cpos-x-range");
    const cry = document.getElementById("cpos-y-range");
    const updateCartoonPos = () => {
      const p = `${crx.value}% ${cry.value}%`;
      s.profile_cartoon_position = p;
      cartoonPreview.style.objectPosition = p;
      document.getElementById("cpos-x-val").textContent = `${crx.value}%`;
      document.getElementById("cpos-y-val").textContent = `${cry.value}%`;
      setDirty(true);
    };
    crx.addEventListener("input", updateCartoonPos);
    cry.addEventListener("input", updateCartoonPos);
    cartoonInput.addEventListener("input", (e) => {
      s.profile_cartoon_image = e.target.value;
      cartoonPreview.src = previewSrc(e.target.value);
      setDirty(true);
    });
    document.getElementById("btn-upload-cartoon").addEventListener("click", () => {
      pickAndUpload("uploads", (uploadedPath) => {
        s.profile_cartoon_image = uploadedPath;
        cartoonInput.value = uploadedPath;
        cartoonPreview.src = previewSrc(uploadedPath);
        setDirty(true);
      });
    });
    document.getElementById("btn-pick-cartoon").addEventListener("click", () => {
      openMediaPicker((chosen) => {
        s.profile_cartoon_image = chosen;
        cartoonInput.value = chosen;
        cartoonPreview.src = previewSrc(chosen);
        setDirty(true);
      });
    });
    document.getElementById("hero-cartoon-alt").addEventListener("input", (e) => { s.profile_cartoon_alt = e.target.value; setDirty(true); });
    els.studioMain.querySelectorAll("[data-orbit-badge]").forEach((el) => {
      el.addEventListener("input", () => {
        const idx = Number(el.dataset.orbitBadge);
        s.orbit_badges[idx] = el.value;
        setDirty(true);
      });
    });

    const bindVal = (id, setter) => {
      document.getElementById(id).addEventListener("input", (e) => {
        setter(e.target.value);
        setDirty(true);
      });
    };
    bindVal("hero-eyebrow", (v) => { s.hero_eyebrow = v; });
    bindVal("hero-title", (v) => { s.hero_title = v; });
    bindVal("hero-role", (v) => { s.hero_role = v; });
    bindVal("logo-text", (v) => { s.logo_text = v; });
    bindVal("site-title", (v) => { s.site_title = v; });
    bindVal("footer-name", (v) => { s.footer_name = v; });
    bindVal("hero-tagline", (v) => { s.hero_tagline = v; });
    bindVal("site-desc", (v) => { s.site_description = v; });
    bindVal("social-github", (v) => { s.social.github = v; });
    bindVal("social-linkedin", (v) => { s.social.linkedin = v; });
    bindVal("social-icpc", (v) => { s.social.icpc = v; });
    bindVal("social-email", (v) => { s.social.email = v; });
  }

  function renderUniversityTab() {
    const uni = state.site.university_life;
    const photos = uni.photos;

    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>University Life Photo Gallery</h2>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-campus">+ Add Campus Photo</button>
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="uni-layout">Gallery Layout Style</label>
            <select id="uni-layout">
              <option value="grid" ${uni.layout === "grid" ? "selected" : ""}>Clean Grid</option>
              <option value="masonry" ${uni.layout === "masonry" ? "selected" : ""}>Masonry Collage</option>
              <option value="spotlight" ${uni.layout === "spotlight" ? "selected" : ""}>Spotlight (Featured spans 2 cols)</option>
            </select>
          </div>
          <div class="field">
            <label>Quick Tip</label>
            <p class="muted small" style="margin:0.35rem 0 0;">Upload photos directly from your computer, set crop focus (e.g. <code>50% 25%</code> for faces), and click <strong>Save &amp; Rebuild</strong>.</p>
          </div>
        </div>
      </div>

      ${photos
        .map(
          (p, i) => `
          <div class="item-card" data-campus-idx="${i}">
            <div class="item-card-bar">
              <strong>#${i + 1} &middot; ${esc(p.title || "Untitled Moment")}</strong>
              <div class="item-card-actions">
                <button class="btn btn-outline btn-sm" type="button" data-uni-move="-1" data-idx="${i}">&uarr;</button>
                <button class="btn btn-outline btn-sm" type="button" data-uni-move="1" data-idx="${i}">&darr;</button>
                <button class="btn btn-danger btn-sm" type="button" data-uni-del="${i}">Delete</button>
              </div>
            </div>
            <div class="thumb-row" style="margin-bottom:0.85rem;">
              <img class="thumb-preview" src="${esc(previewSrc(p.image || "./assets/images/university/seu-campus.svg"))}" alt="Preview" style="object-position:${esc(p.position || "50% 50%")};">
              <div style="flex:1; min-width:220px;">
                <div class="field" style="margin-bottom:0.4rem;">
                  <label>Image Path or URL</label>
                  <input type="text" data-uni-field="image" data-idx="${i}" value="${esc(p.image || "")}">
                </div>
                <div class="upload-inline">
                  <button class="btn btn-outline btn-sm" type="button" data-uni-upload="${i}">Upload Photo</button>
                  <button class="btn btn-outline btn-sm" type="button" data-uni-pick="${i}">Pick from Media</button>
                  <label class="toggle-row" style="margin:0 0 0 0.5rem;">
                    <input type="checkbox" data-uni-featured="${i}" ${p.featured ? "checked" : ""}> Featured
                  </label>
                </div>
              </div>
            </div>
            <div class="grid-3">
              <div class="field"><label>Title</label><input type="text" data-uni-field="title" data-idx="${i}" value="${esc(p.title || "")}"></div>
              <div class="field"><label>Category</label><input type="text" data-uni-field="category" data-idx="${i}" value="${esc(p.category || "Campus")}"></div>
              <div class="field"><label>Date</label><input type="text" data-uni-field="date" data-idx="${i}" value="${esc(p.date || "")}"></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Location</label><input type="text" data-uni-field="location" data-idx="${i}" value="${esc(p.location || "")}"></div>
              <div class="field">
                <label>Crop Position (X% Y%)</label>
                <input type="text" data-uni-field="position" data-idx="${i}" value="${esc(p.position || "50% 50%")}">
                <div class="upload-inline" style="margin-top:0.35rem;">
                  <button class="btn btn-outline btn-sm" type="button" data-uni-pos="50% 25%" data-idx="${i}">Top / Face</button>
                  <button class="btn btn-outline btn-sm" type="button" data-uni-pos="50% 36%" data-idx="${i}">Upper Body</button>
                  <button class="btn btn-outline btn-sm" type="button" data-uni-pos="50% 50%" data-idx="${i}">Center</button>
                </div>
              </div>
            </div>
            <div class="field" style="margin-bottom:0;"><label>Caption / Story</label><textarea data-uni-field="caption" data-idx="${i}">${esc(p.caption || "")}</textarea></div>
          </div>`
        )
        .join("")}
    `;

    document.getElementById("uni-layout").addEventListener("change", (e) => {
      uni.layout = e.target.value;
      setDirty(true);
    });
    document.getElementById("btn-add-campus").addEventListener("click", () => {
      photos.unshift({
        title: "New Campus Moment",
        category: "Campus",
        date: "2026",
        location: "Southeast University",
        caption: "",
        image: "./assets/images/university/seu-campus.svg",
        position: "50% 50%",
        featured: false
      });
      setDirty(true);
      renderUniversityTab();
    });

    els.studioMain.querySelectorAll("[data-uni-move]").forEach((btn) => {
      btn.addEventListener("click", () => moveItem(photos, Number(btn.dataset.idx), Number(btn.dataset.uniMove)));
    });
    els.studioMain.querySelectorAll("[data-uni-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        photos.splice(Number(btn.dataset.uniDel), 1);
        setDirty(true);
        renderUniversityTab();
      });
    });
    els.studioMain.querySelectorAll("[data-uni-featured]").forEach((chk) => {
      chk.addEventListener("change", () => {
        photos[Number(chk.dataset.uniFeatured)].featured = chk.checked;
        setDirty(true);
      });
    });
    els.studioMain.querySelectorAll("[data-uni-field]").forEach((el) => {
      el.addEventListener("input", () => {
        const idx = Number(el.dataset.idx);
        const field = el.dataset.uniField;
        photos[idx][field] = el.value;
        if (field === "image" || field === "position") {
          const thumb = els.studioMain.querySelector(`[data-campus-idx="${idx}"] .thumb-preview`);
          if (thumb) {
            if (field === "image") thumb.src = previewSrc(el.value);
            if (field === "position") thumb.style.objectPosition = el.value;
          }
        }
        setDirty(true);
      });
    });
    els.studioMain.querySelectorAll("[data-uni-pos]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        const pos = btn.dataset.uniPos;
        photos[idx].position = pos;
        const inputEl = els.studioMain.querySelector(`[data-uni-field="position"][data-idx="${idx}"]`);
        if (inputEl) inputEl.value = pos;
        const thumb = els.studioMain.querySelector(`[data-campus-idx="${idx}"] .thumb-preview`);
        if (thumb) thumb.style.objectPosition = pos;
        setDirty(true);
      });
    });

    els.studioMain.querySelectorAll("[data-uni-upload]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.uniUpload);
        pickAndUpload("university", (uploadedPath) => {
          photos[idx].image = uploadedPath;
          setDirty(true);
          renderUniversityTab();
        });
      });
    });
    els.studioMain.querySelectorAll("[data-uni-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.uniPick);
        openMediaPicker((chosen) => {
          photos[idx].image = chosen;
          setDirty(true);
          renderUniversityTab();
        });
      });
    });
  }

  function renderAboutTab() {
    const a = state.site.about;
    const r = state.resume;
    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h2>About Section Paragraphs</h2></div>
        <div class="field"><label>Paragraph 1</label><textarea id="about-p1">${esc(a.p1 || "")}</textarea></div>
        <div class="field"><label>Paragraph 2</label><textarea id="about-p2">${esc(a.p2 || "")}</textarea></div>
        <div class="field"><label>Paragraph 3</label><textarea id="about-p3">${esc(a.p3 || "")}</textarea></div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Resume Settings &amp; PDF Upload</h3>
          <button class="btn btn-outline btn-sm" type="button" id="btn-upload-resume">Upload New Resume PDF</button>
        </div>
        <div class="grid-3">
          <div class="field"><label>Asset Filename</label><input id="res-filename" type="text" value="${esc(r.filename || "resume.pdf")}"></div>
          <div class="field"><label>Button Display Text</label><input id="res-display" type="text" value="${esc(r.display_text || "View Resume")}"></div>
          <div class="field"><label>Download Filename</label><input id="res-download" type="text" value="${esc(r.download_filename || "Abid-Hasan-Resume.pdf")}"></div>
        </div>
        <button class="btn btn-primary btn-sm" type="button" id="btn-save-resume">Save Resume Settings</button>
      </div>
    `;

    document.getElementById("about-p1").addEventListener("input", (e) => { a.p1 = e.target.value; setDirty(true); });
    document.getElementById("about-p2").addEventListener("input", (e) => { a.p2 = e.target.value; setDirty(true); });
    document.getElementById("about-p3").addEventListener("input", (e) => { a.p3 = e.target.value; setDirty(true); });

    document.getElementById("btn-save-resume").addEventListener("click", async () => {
      try {
        const res = await api("/api/resume", {
          method: "PUT",
          body: JSON.stringify({
            filename: document.getElementById("res-filename").value,
            display_text: document.getElementById("res-display").value,
            download_filename: document.getElementById("res-download").value
          })
        });
        state.resume = res.resume;
        state.summary = res.summary;
        toast("Resume settings saved & rebuilt!", "success");
      } catch (err) {
        toast(err.message, "error");
      }
    });

    document.getElementById("btn-upload-resume").addEventListener("click", () => {
      pickAndUpload("root", () => {
        renderAboutTab();
      }, { accept: ".pdf,application/pdf", asResume: true });
    });
  }

  function renderEducationTab() {
    const edu = state.site.education;
    const ach = state.site.achievements;

    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>Education Timeline</h2>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-edu">+ Add Education</button>
        </div>
        ${edu
          .map(
            (item, i) => `
            <div class="item-card">
              <div class="item-card-bar">
                <strong>${esc(item.degree || "Education #" + (i + 1))}</strong>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-edu-move="-1" data-idx="${i}">&uarr;</button>
                  <button class="btn btn-outline btn-sm" type="button" data-edu-move="1" data-idx="${i}">&darr;</button>
                  <button class="btn btn-danger btn-sm" type="button" data-edu-del="${i}">Delete</button>
                </div>
              </div>
              <div class="grid-2">
                <div class="field"><label>Badge</label><input type="text" data-edu-field="badge" data-idx="${i}" value="${esc(item.badge || "")}"></div>
                <div class="field"><label>Dates</label><input type="text" data-edu-field="dates" data-idx="${i}" value="${esc(item.dates || "")}"></div>
                <div class="field"><label>Degree</label><input type="text" data-edu-field="degree" data-idx="${i}" value="${esc(item.degree || "")}"></div>
                <div class="field"><label>School</label><input type="text" data-edu-field="school" data-idx="${i}" value="${esc(item.school || "")}"></div>
              </div>
              <div class="field" style="margin-bottom:0;">
                <label>Bullet Details (one per line)</label>
                <textarea data-edu-details="${i}">${esc((item.details || []).join("\n"))}</textarea>
              </div>
            </div>`
          )
          .join("")}
      </div>

      <div class="panel">
        <div class="panel-header">
          <h2>Achievements &amp; Awards</h2>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-ach">+ Add Achievement</button>
        </div>
        ${ach
          .map(
            (item, i) => `
            <div class="item-card">
              <div class="item-card-bar">
                <strong>${esc(item.title || "Achievement #" + (i + 1))}</strong>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-ach-move="-1" data-idx="${i}">&uarr;</button>
                  <button class="btn btn-outline btn-sm" type="button" data-ach-move="1" data-idx="${i}">&darr;</button>
                  <button class="btn btn-danger btn-sm" type="button" data-ach-del="${i}">Delete</button>
                </div>
              </div>
              <div class="grid-3">
                <div class="field"><label>Title</label><input type="text" data-ach-field="title" data-idx="${i}" value="${esc(item.title || "")}"></div>
                <div class="field"><label>Year</label><input type="text" data-ach-field="year" data-idx="${i}" value="${esc(item.year || "")}"></div>
                <div class="field">
                  <label>Icon</label>
                  <select data-ach-field="icon" data-idx="${i}">
                    ${["star", "award", "cap", "code", "trophy"]
                      .map((ic) => `<option value="${ic}" ${item.icon === ic ? "selected" : ""}>${ic}</option>`)
                      .join("")}
                  </select>
                </div>
              </div>
              <div class="field"><label>Description</label><textarea data-ach-field="description" data-idx="${i}">${esc(item.description || "")}</textarea></div>
              <div class="grid-2" style="margin-bottom:0;">
                <div class="field" style="margin-bottom:0;"><label>Verification / Profile URL (optional)</label><input type="url" data-ach-field="url" data-idx="${i}" placeholder="https://icpc.global/ICPCID/..." value="${esc(item.url || "")}"></div>
                <div class="field" style="margin-bottom:0;"><label>Link Label (optional)</label><input type="text" data-ach-field="link_label" data-idx="${i}" placeholder="Verify Credential" value="${esc(item.link_label || "")}"></div>
              </div>
            </div>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("btn-add-edu").addEventListener("click", () => {
      edu.push({ badge: "University", degree: "New Degree", dates: "2026", school: "Institution", details: [] });
      setDirty(true);
      renderEducationTab();
    });
    document.getElementById("btn-add-ach").addEventListener("click", () => {
      ach.push({ title: "New Achievement", description: "", year: "2026", icon: "trophy" });
      setDirty(true);
      renderEducationTab();
    });
    els.studioMain.querySelectorAll("[data-edu-move]").forEach((b) => b.addEventListener("click", () => moveItem(edu, Number(b.dataset.idx), Number(b.dataset.eduMove))));
    els.studioMain.querySelectorAll("[data-edu-del]").forEach((b) => b.addEventListener("click", () => { edu.splice(Number(b.dataset.eduDel), 1); setDirty(true); renderEducationTab(); }));
    els.studioMain.querySelectorAll("[data-edu-field]").forEach((el) => el.addEventListener("input", () => { edu[Number(el.dataset.idx)][el.dataset.eduField] = el.value; setDirty(true); }));
    els.studioMain.querySelectorAll("[data-edu-details]").forEach((el) => el.addEventListener("input", () => {
      edu[Number(el.dataset.eduDetails)].details = el.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      setDirty(true);
    }));
    els.studioMain.querySelectorAll("[data-ach-move]").forEach((b) => b.addEventListener("click", () => moveItem(ach, Number(b.dataset.idx), Number(b.dataset.achMove))));
    els.studioMain.querySelectorAll("[data-ach-del]").forEach((b) => b.addEventListener("click", () => { ach.splice(Number(b.dataset.achDel), 1); setDirty(true); renderEducationTab(); }));
    els.studioMain.querySelectorAll("[data-ach-field]").forEach((el) => el.addEventListener("input", () => { ach[Number(el.dataset.idx)][el.dataset.achField] = el.value; setDirty(true); }));
  }

  function renderSkillsTab() {
    const certs = state.site.certifications;
    const skills = state.site.skills;
    const tests = state.site.testimonials;

    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>Skills Categories</h2>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-skill">+ Add Skill Category</button>
        </div>
        ${skills
          .map(
            (sk, i) => `
            <div class="item-card">
              <div class="item-card-bar">
                <strong>${esc(sk.category || "Category #" + (i + 1))}</strong>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-sk-move="-1" data-idx="${i}">&uarr;</button>
                  <button class="btn btn-outline btn-sm" type="button" data-sk-move="1" data-idx="${i}">&darr;</button>
                  <button class="btn btn-danger btn-sm" type="button" data-sk-del="${i}">Delete</button>
                </div>
              </div>
              <div class="grid-2">
                <div class="field" style="margin-bottom:0;"><label>Category Name</label><input type="text" data-sk-field="category" data-idx="${i}" value="${esc(sk.category || "")}"></div>
                <div class="field" style="margin-bottom:0;"><label>Items (comma-separated)</label><input type="text" data-sk-field="items" data-idx="${i}" value="${esc(sk.items || "")}"></div>
              </div>
            </div>`
          )
          .join("")}
      </div>

      <div class="panel">
        <div class="panel-header">
          <h2>Certifications</h2>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-cert">+ Add Certification</button>
        </div>
        ${certs
          .map(
            (c, i) => `
            <div class="item-card">
              <div class="item-card-bar">
                <strong>${esc(c.title || "Certification #" + (i + 1))}</strong>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-ct-move="-1" data-idx="${i}">&uarr;</button>
                  <button class="btn btn-outline btn-sm" type="button" data-ct-move="1" data-idx="${i}">&darr;</button>
                  <button class="btn btn-danger btn-sm" type="button" data-ct-del="${i}">Delete</button>
                </div>
              </div>
              <div class="grid-3">
                <div class="field"><label>Platform</label><input type="text" data-ct-field="platform" data-idx="${i}" value="${esc(c.platform || "")}"></div>
                <div class="field"><label>Title</label><input type="text" data-ct-field="title" data-idx="${i}" value="${esc(c.title || "")}"></div>
                <div class="field"><label>Date</label><input type="text" data-ct-field="date" data-idx="${i}" value="${esc(c.date || "")}"></div>
              </div>
              <div class="field" style="margin-bottom:0;"><label>Description</label><textarea data-ct-field="description" data-idx="${i}">${esc(c.description || "")}</textarea></div>
            </div>`
          )
          .join("")}
      </div>

      <div class="panel">
        <div class="panel-header">
          <h2>Testimonials</h2>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-test">+ Add Testimonial</button>
        </div>
        ${tests
          .map(
            (t, i) => `
            <div class="item-card">
              <div class="item-card-bar">
                <strong>${esc(t.name || "Person #" + (i + 1))}</strong>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-ts-move="-1" data-idx="${i}">&uarr;</button>
                  <button class="btn btn-outline btn-sm" type="button" data-ts-move="1" data-idx="${i}">&darr;</button>
                  <button class="btn btn-danger btn-sm" type="button" data-ts-del="${i}">Delete</button>
                </div>
              </div>
              <div class="grid-3">
                <div class="field"><label>Name</label><input type="text" data-ts-field="name" data-idx="${i}" value="${esc(t.name || "")}"></div>
                <div class="field"><label>Role</label><input type="text" data-ts-field="role" data-idx="${i}" value="${esc(t.role || "")}"></div>
                <div class="field">
                  <label>Photo</label>
                  <input type="text" data-ts-field="image" data-idx="${i}" value="${esc(t.image || "")}">
                  <div class="upload-inline">
                    <button class="btn btn-outline btn-sm" type="button" data-ts-upload="${i}">Upload</button>
                    <button class="btn btn-outline btn-sm" type="button" data-ts-pick="${i}">Media</button>
                  </div>
                </div>
              </div>
              <div class="field" style="margin-bottom:0;"><label>Quote</label><textarea data-ts-field="quote" data-idx="${i}">${esc(t.quote || "")}</textarea></div>
            </div>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("btn-add-skill").addEventListener("click", () => { skills.push({ category: "New Category", items: "" }); setDirty(true); renderSkillsTab(); });
    document.getElementById("btn-add-cert").addEventListener("click", () => { certs.push({ platform: "Coursera", title: "New Certification", description: "", date: "2026" }); setDirty(true); renderSkillsTab(); });
    document.getElementById("btn-add-test").addEventListener("click", () => { tests.push({ name: "Reviewer Name", role: "Colleague", quote: "", image: "" }); setDirty(true); renderSkillsTab(); });

    els.studioMain.querySelectorAll("[data-sk-move]").forEach((b) => b.addEventListener("click", () => moveItem(skills, Number(b.dataset.idx), Number(b.dataset.skMove))));
    els.studioMain.querySelectorAll("[data-sk-del]").forEach((b) => b.addEventListener("click", () => { skills.splice(Number(b.dataset.skDel), 1); setDirty(true); renderSkillsTab(); }));
    els.studioMain.querySelectorAll("[data-sk-field]").forEach((el) => el.addEventListener("input", () => { skills[Number(el.dataset.idx)][el.dataset.skField] = el.value; setDirty(true); }));

    els.studioMain.querySelectorAll("[data-ct-move]").forEach((b) => b.addEventListener("click", () => moveItem(certs, Number(b.dataset.idx), Number(b.dataset.ctMove))));
    els.studioMain.querySelectorAll("[data-ct-del]").forEach((b) => b.addEventListener("click", () => { certs.splice(Number(b.dataset.ctDel), 1); setDirty(true); renderSkillsTab(); }));
    els.studioMain.querySelectorAll("[data-ct-field]").forEach((el) => el.addEventListener("input", () => { certs[Number(el.dataset.idx)][el.dataset.ctField] = el.value; setDirty(true); }));

    els.studioMain.querySelectorAll("[data-ts-move]").forEach((b) => b.addEventListener("click", () => moveItem(tests, Number(b.dataset.idx), Number(b.dataset.tsMove))));
    els.studioMain.querySelectorAll("[data-ts-del]").forEach((b) => b.addEventListener("click", () => { tests.splice(Number(b.dataset.tsDel), 1); setDirty(true); renderSkillsTab(); }));
    els.studioMain.querySelectorAll("[data-ts-field]").forEach((el) => el.addEventListener("input", () => { tests[Number(el.dataset.idx)][el.dataset.tsField] = el.value; setDirty(true); }));
    els.studioMain.querySelectorAll("[data-ts-upload]").forEach((btn) => btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.tsUpload);
      pickAndUpload("testimonials", (p) => { tests[idx].image = p; setDirty(true); renderSkillsTab(); });
    }));
    els.studioMain.querySelectorAll("[data-ts-pick]").forEach((btn) => btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.tsPick);
      openMediaPicker((p) => { tests[idx].image = p; setDirty(true); renderSkillsTab(); });
    }));
  }

  function renderProjectsTab() {
    const current = state.projects.find((p) => p.slug === state.editingProjectSlug) || {
      slug: null,
      title: "",
      description: "",
      tech: "",
      github_url: "",
      demo_url: "",
      video_url: "",
      image: "./assets/images/projects/project-1.png",
      category: "Web Apps",
      stars: 0,
      forks: 0,
      order: 0,
      date: new Date().toISOString().split("T")[0],
      featured: true
    };

    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>${current.slug ? "Edit Project" : "Add New Project"}</h2>
          ${current.slug ? '<button class="btn btn-outline btn-sm" type="button" id="btn-new-proj">+ New Project Mode</button>' : ""}
        </div>
        <form id="proj-form">
          <div class="grid-3">
            <div class="field"><label>Title</label><input id="pj-title" type="text" required value="${esc(current.title)}"></div>
            <div class="field"><label>Order (lower = first)</label><input id="pj-order" type="number" value="${esc(current.order)}"></div>
            <div class="field"><label>Date</label><input id="pj-date" type="date" value="${esc(current.date || new Date().toISOString().split("T")[0])}"></div>
          </div>
          <div class="field"><label>Description</label><textarea id="pj-desc" required>${esc(current.description)}</textarea></div>
          <div class="grid-2">
            <div class="field"><label>Tech Stack (comma-separated)</label><input id="pj-tech" type="text" value="${esc(current.tech)}"></div>
            <div class="field">
              <label>Preview Image</label>
              <input id="pj-image" type="text" value="${esc(current.image)}">
              <div class="upload-inline">
                <button class="btn btn-outline btn-sm" type="button" id="btn-pj-upload">Upload Image</button>
                <button class="btn btn-outline btn-sm" type="button" id="btn-pj-pick">Pick Media</button>
              </div>
            </div>
          </div>
          <div class="grid-3">
            <div class="field"><label>GitHub URL</label><input id="pj-github" type="url" value="${esc(current.github_url)}"></div>
            <div class="field"><label>Demo URL</label><input id="pj-demo" type="url" value="${esc(current.demo_url)}"></div>
            <div class="field"><label>Video URL</label><input id="pj-video" type="url" value="${esc(current.video_url)}"></div>
          </div>
          <div class="grid-2">
            <div class="field"><label>Category</label><input id="pj-category" type="text" value="${esc(current.category || "Web Apps")}" placeholder="AI / ML, Web Apps, Mobile & Java, Systems & CS"></div>
            <div class="field"><label>GitHub Stars</label><input id="pj-stars" type="number" min="0" value="${esc(current.stars || 0)}"></div>
          </div>
          <label class="toggle-row"><input id="pj-featured" type="checkbox" ${current.featured ? "checked" : ""}> Featured Project</label>
          <button class="btn btn-primary" type="submit">${current.slug ? "Update Project & Rebuild" : "Create Project & Rebuild"}</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Existing Projects (${state.projects.length})</h3></div>
        ${state.projects
          .map(
            (p) => `
            <div class="item-card">
              <div class="item-card-bar">
                <div><strong>${esc(p.title)}</strong> <span class="pill">order ${esc(p.order)}</span></div>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-pj-edit="${esc(p.slug)}">Edit</button>
                  <button class="btn btn-danger btn-sm" type="button" data-pj-del="${esc(p.slug)}">Delete</button>
                </div>
              </div>
              <p class="muted small" style="margin:0;">${esc(p.description)}</p>
            </div>`
          )
          .join("")}
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Open Source Contributions (${state.site.open_source.length})</h3>
          <button class="btn btn-primary btn-sm" type="button" id="btn-add-oss">+ Add Merged PR</button>
        </div>
        ${state.site.open_source
          .map(
            (o, i) => `
            <div class="item-card">
              <div class="item-card-bar">
                <strong>${esc(o.project || "Open Source #" + (i + 1))}</strong>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-oss-move="-1" data-idx="${i}">&uarr;</button>
                  <button class="btn btn-outline btn-sm" type="button" data-oss-move="1" data-idx="${i}">&darr;</button>
                  <button class="btn btn-danger btn-sm" type="button" data-oss-del="${i}">Delete</button>
                </div>
              </div>
              <div class="grid-2">
                <div class="field"><label>Repository (owner/repo)</label><input type="text" data-oss-field="project" data-idx="${i}" value="${esc(o.project || "")}"></div>
                <div class="field"><label>Category</label><input type="text" data-oss-field="category" data-idx="${i}" value="${esc(o.category || "")}"></div>
                <div class="field"><label>Merged PR URL</label><input type="url" data-oss-field="pr_url" data-idx="${i}" value="${esc(o.pr_url || "")}"></div>
                <div class="field"><label>Repository URL</label><input type="url" data-oss-field="repo_url" data-idx="${i}" value="${esc(o.repo_url || "")}"></div>
              </div>
              <div class="field" style="margin-bottom:0;"><label>Factual Summary</label><textarea data-oss-field="summary" data-idx="${i}">${esc(o.summary || "")}</textarea></div>
            </div>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("btn-new-proj")?.addEventListener("click", () => { state.editingProjectSlug = null; renderProjectsTab(); });
    document.getElementById("btn-pj-upload").addEventListener("click", () => pickAndUpload("projects", (p) => { document.getElementById("pj-image").value = p; }));
    document.getElementById("btn-pj-pick").addEventListener("click", () => openMediaPicker((p) => { document.getElementById("pj-image").value = p; }));

    document.getElementById("proj-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById("pj-title").value,
        order: Number(document.getElementById("pj-order").value) || 0,
        date: document.getElementById("pj-date").value,
        description: document.getElementById("pj-desc").value,
        tech: document.getElementById("pj-tech").value,
        image: document.getElementById("pj-image").value,
        category: document.getElementById("pj-category").value,
        stars: Number(document.getElementById("pj-stars").value) || 0,
        forks: Number(current.forks) || 0,
        github_url: document.getElementById("pj-github").value,
        demo_url: document.getElementById("pj-demo").value,
        video_url: document.getElementById("pj-video").value,
        featured: document.getElementById("pj-featured").checked
      };
      try {
        const res = current.slug
          ? await api(`/api/projects/${encodeURIComponent(current.slug)}`, { method: "PUT", body: JSON.stringify(payload) })
          : await api("/api/projects", { method: "POST", body: JSON.stringify(payload) });
        state.projects = res.projects;
        state.summary = res.summary;
        state.editingProjectSlug = null;
        toast(current.slug ? "Project updated & rebuilt!" : "Project created & rebuilt!", "success");
        renderProjectsTab();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    els.studioMain.querySelectorAll("[data-pj-edit]").forEach((b) => b.addEventListener("click", () => {
      state.editingProjectSlug = b.dataset.pjEdit;
      renderProjectsTab();
    }));
    els.studioMain.querySelectorAll("[data-pj-del]").forEach((b) => b.addEventListener("click", async () => {
      try {
        const res = await api(`/api/projects/${encodeURIComponent(b.dataset.pjDel)}`, { method: "DELETE" });
        state.projects = res.projects;
        state.summary = res.summary;
        if (state.editingProjectSlug === b.dataset.pjDel) state.editingProjectSlug = null;
        toast("Project deleted & rebuilt!", "success");
        renderProjectsTab();
      } catch (err) {
        toast(err.message, "error");
      }
    }));

    const oss = state.site.open_source;
    document.getElementById("btn-add-oss")?.addEventListener("click", () => {
      oss.unshift({ project: "owner/repo", category: "Open Source", summary: "", pr_url: "", repo_url: "" });
      setDirty(true);
      renderProjectsTab();
    });
    els.studioMain.querySelectorAll("[data-oss-move]").forEach((b) =>
      b.addEventListener("click", () => moveItem(oss, Number(b.dataset.idx), Number(b.dataset.ossMove)))
    );
    els.studioMain.querySelectorAll("[data-oss-del]").forEach((b) =>
      b.addEventListener("click", () => {
        oss.splice(Number(b.dataset.ossDel), 1);
        setDirty(true);
        renderProjectsTab();
      })
    );
    els.studioMain.querySelectorAll("[data-oss-field]").forEach((el) =>
      el.addEventListener("input", () => {
        oss[Number(el.dataset.idx)][el.dataset.ossField] = el.value;
        setDirty(true);
      })
    );
  }

  function renderBlogTab() {
    const current = state.posts.find((p) => p.slug === state.editingPostSlug) || {
      slug: null,
      title: "",
      date: new Date().toISOString().split("T")[0],
      badge: "Article",
      excerpt: "",
      tags: "AI, Deep Learning",
      cover: "",
      body: ""
    };

    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>${current.slug ? "Edit Blog Post" : "Write New Blog Post"}</h2>
          ${current.slug ? '<button class="btn btn-outline btn-sm" type="button" id="btn-new-post">+ New Post Mode</button>' : ""}
        </div>
        <form id="blog-form">
          <div class="grid-3">
            <div class="field"><label>Title</label><input id="bl-title" type="text" required value="${esc(current.title)}"></div>
            <div class="field"><label>Date</label><input id="bl-date" type="date" value="${esc(current.date)}"></div>
            <div class="field"><label>Badge / Category</label><input id="bl-badge" type="text" value="${esc(current.badge)}"></div>
          </div>
          <div class="grid-2">
            <div class="field"><label>Tags (comma-separated)</label><input id="bl-tags" type="text" value="${esc(current.tags)}"></div>
            <div class="field">
              <label>Cover Image URL / Path</label>
              <input id="bl-cover" type="text" value="${esc(current.cover)}">
              <div class="upload-inline">
                <button class="btn btn-outline btn-sm" type="button" id="btn-bl-upload">Upload Cover</button>
                <button class="btn btn-outline btn-sm" type="button" id="btn-bl-pick">Pick Media</button>
              </div>
            </div>
          </div>
          <div class="field"><label>Excerpt</label><textarea id="bl-excerpt">${esc(current.excerpt)}</textarea></div>
          <div class="field"><label>Markdown Body</label><textarea id="bl-body" style="min-height:220px; font-family:monospace;">${esc(current.body)}</textarea></div>
          <button class="btn btn-primary" type="submit">${current.slug ? "Update Post & Rebuild" : "Publish Post & Rebuild"}</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Blog Posts (${state.posts.length})</h3></div>
        ${state.posts
          .map(
            (p) => `
            <div class="item-card">
              <div class="item-card-bar">
                <div><strong>${esc(p.title)}</strong> <span class="pill">${esc(p.date)}</span> <span class="pill">${esc(p.badge)}</span></div>
                <div class="item-card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-bl-edit="${esc(p.slug)}">Edit</button>
                  <button class="btn btn-danger btn-sm" type="button" data-bl-del="${esc(p.slug)}">Delete</button>
                </div>
              </div>
              <p class="muted small" style="margin:0;">${esc(p.excerpt)}</p>
            </div>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("btn-new-post")?.addEventListener("click", () => { state.editingPostSlug = null; renderBlogTab(); });
    document.getElementById("btn-bl-upload").addEventListener("click", () => pickAndUpload("uploads", (p) => { document.getElementById("bl-cover").value = p; }));
    document.getElementById("btn-bl-pick").addEventListener("click", () => openMediaPicker((p) => { document.getElementById("bl-cover").value = p; }));

    document.getElementById("blog-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById("bl-title").value,
        date: document.getElementById("bl-date").value,
        badge: document.getElementById("bl-badge").value,
        tags: document.getElementById("bl-tags").value,
        cover: document.getElementById("bl-cover").value,
        excerpt: document.getElementById("bl-excerpt").value,
        body: document.getElementById("bl-body").value
      };
      try {
        const res = current.slug
          ? await api(`/api/blog/${encodeURIComponent(current.slug)}`, { method: "PUT", body: JSON.stringify(payload) })
          : await api("/api/blog", { method: "POST", body: JSON.stringify(payload) });
        state.posts = res.posts;
        state.summary = res.summary;
        state.editingPostSlug = null;
        toast(current.slug ? "Blog post updated & rebuilt!" : "Blog post published & rebuilt!", "success");
        renderBlogTab();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    els.studioMain.querySelectorAll("[data-bl-edit]").forEach((b) => b.addEventListener("click", () => {
      state.editingPostSlug = b.dataset.blEdit;
      renderBlogTab();
    }));
    els.studioMain.querySelectorAll("[data-bl-del]").forEach((b) => b.addEventListener("click", async () => {
      try {
        const res = await api(`/api/blog/${encodeURIComponent(b.dataset.blDel)}`, { method: "DELETE" });
        state.posts = res.posts;
        state.summary = res.summary;
        if (state.editingPostSlug === b.dataset.blDel) state.editingPostSlug = null;
        toast("Post deleted & rebuilt!", "success");
        renderBlogTab();
      } catch (err) {
        toast(err.message, "error");
      }
    }));
  }

  function renderMediaTab() {
    const c = state.site.contact;
    els.studioMain.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h2>Contact Settings</h2></div>
        <div class="grid-2">
          <div class="field"><label>Contact Email</label><input id="ct-email" type="email" value="${esc(c.email || "")}"></div>
          <div class="field"><label>Redirect URL (_next)</label><input id="ct-redirect" type="url" value="${esc(c.redirect_url || "")}"></div>
        </div>
        <div class="field"><label>Form Endpoint (FormSubmit URL)</label><input id="ct-endpoint" type="url" value="${esc(c.form_endpoint || "")}"></div>
        <div class="field" style="margin-bottom:0;"><label>Contact Intro Text</label><textarea id="ct-desc">${esc(c.description || "")}</textarea></div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Media Library (${state.media.length})</h3>
          <div class="upload-inline">
            <button class="btn btn-primary btn-sm" type="button" id="btn-upload-campus-media">+ Upload University Photo</button>
            <button class="btn btn-outline btn-sm" type="button" id="btn-upload-any-media">+ Upload Image</button>
          </div>
        </div>
        <div class="media-grid">
          ${state.media
            .map(
              (m) => `
              <div class="media-tile">
                ${m.type === "image" ? `<img src="${esc(previewSrc(m.path))}" alt="${esc(m.name)}">` : '<div style="height:120px; display:grid; place-items:center; background:#e2e8f0; font-weight:700;">PDF</div>'}
                <div class="media-tile-body">
                  <div class="media-tile-name">${esc(m.name)}</div>
                  <div class="muted small">${esc(m.path)}</div>
                  <div class="upload-inline">
                    <button class="btn btn-outline btn-sm" type="button" data-copy-path="${esc(m.path)}">Copy Path</button>
                    ${m.type === "image" ? `<button class="btn btn-danger btn-sm" type="button" data-del-media="${esc(m.path)}">Delete</button>` : ""}
                  </div>
                </div>
              </div>`
            )
            .join("")}
        </div>
      </div>
    `;

    document.getElementById("ct-email").addEventListener("input", (e) => { c.email = e.target.value; setDirty(true); });
    document.getElementById("ct-redirect").addEventListener("input", (e) => { c.redirect_url = e.target.value; setDirty(true); });
    document.getElementById("ct-endpoint").addEventListener("input", (e) => { c.form_endpoint = e.target.value; setDirty(true); });
    document.getElementById("ct-desc").addEventListener("input", (e) => { c.description = e.target.value; setDirty(true); });

    document.getElementById("btn-upload-campus-media").addEventListener("click", () => pickAndUpload("university", renderMediaTab));
    document.getElementById("btn-upload-any-media").addEventListener("click", () => pickAndUpload("uploads", renderMediaTab));

    els.studioMain.querySelectorAll("[data-copy-path]").forEach((b) => {
      b.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(b.dataset.copyPath);
          toast(`Copied ${b.dataset.copyPath}`, "success");
        } catch {
          toast(b.dataset.copyPath);
        }
      });
    });

    els.studioMain.querySelectorAll("[data-del-media]").forEach((b) => {
      b.addEventListener("click", async () => {
        try {
          const res = await api("/api/media", { method: "DELETE", body: JSON.stringify({ path: b.dataset.delMedia }) });
          state.media = res.files || [];
          toast("Deleted image file", "success");
          renderMediaTab();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });
  }

  function renderActiveTab() {
    els.studioNav.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tab === state.activeTab);
    });
    const renderers = {
      overview: renderOverviewTab,
      hero: renderHeroTab,
      university: renderUniversityTab,
      about: renderAboutTab,
      education: renderEducationTab,
      skills: renderSkillsTab,
      projects: renderProjectsTab,
      blog: renderBlogTab,
      media: renderMediaTab,
      "resume-builder": () => window.ResumeBuilder.render(els.studioMain, state, { toast })
    };
    (renderers[state.activeTab] || renderOverviewTab)();
  }

  async function refreshSecretLinkDisplay() {
    const input = document.getElementById("secret-link-url");
    if (!input) return;
    input.value = "Loading...";
    try {
      const res = await api("/api/auth/quick-link");
      input.value = window.location.origin + res.path;
    } catch (err) {
      input.value = err.message || "Unavailable";
    }
  }

  function openSecurityModal() {
    document.getElementById("pwd-username").value = state.username || "abid";
    document.getElementById("pwd-current").value = "";
    document.getElementById("pwd-new").value = "";
    document.getElementById("pwd-error").textContent = "";
    els.passwordModal.hidden = false;
    refreshSecretLinkDisplay();
  }

  // Event wiring
  els.studioNav.addEventListener("click", (e) => {
    const tab = e.target.closest(".nav-tab");
    if (!tab) return;
    state.activeTab = tab.dataset.tab;
    renderActiveTab();
  });

  document.getElementById("btn-save-site").addEventListener("click", saveSiteAndRebuild);
  document.getElementById("btn-rebuild").addEventListener("click", async () => {
    try {
      const res = await api("/api/build", { method: "POST" });
      state.summary = res.summary || {};
      toast("Site rebuilt!", "success");
      if (state.activeTab === "overview") renderActiveTab();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  document.getElementById("btn-publish")?.addEventListener("click", async () => {
    const btn = document.getElementById("btn-publish");
    const prevText = btn ? btn.textContent : "";
    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Publishing...";
      }
      if (state.dirty) {
        await api("/api/site", {
          method: "PUT",
          body: JSON.stringify(state.site)
        });
        setDirty(false);
      }
      const res = await api("/api/git/publish", {
        method: "POST",
        body: JSON.stringify({ message: "Update portfolio content from Studio" })
      });
      const gitRes = await api("/api/git/status");
      state.gitChanges = gitRes.changes || [];
      if (res.pushed) {
        toast("Published live to GitHub Pages! Updates go live in ~1 min.", "success");
      } else {
        toast(res.message || "Everything is already up to date.", "info");
      }
      if (state.activeTab === "overview") renderActiveTab();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prevText;
      }
    }
  });

  document.getElementById("btn-copy-secret-link")?.addEventListener("click", async () => {
    const input = document.getElementById("secret-link-url");
    if (!input || !input.value.startsWith("http")) return;
    try {
      await navigator.clipboard.writeText(input.value);
      toast("Secret quick-access link copied! Bookmark it locally.", "success");
    } catch {
      input.select();
      toast("Select & copy the secret link above.", "info");
    }
  });

  document.getElementById("btn-rotate-secret-link")?.addEventListener("click", async () => {
    try {
      const res = await api("/api/auth/rotate-key", { method: "POST" });
      const input = document.getElementById("secret-link-url");
      if (input) input.value = window.location.origin + res.path;
      toast("Generated a fresh secret link (old link disabled).", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  });

  document.getElementById("btn-logout").addEventListener("click", async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {}
    state.username = null;
    showView(state.backendMode === "github" ? "offline" : "login");
  });

  document.getElementById("btn-open-password").addEventListener("click", openSecurityModal);

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", () => {
      document.getElementById(el.dataset.closeModal).hidden = true;
    });
  });

  document.getElementById("setup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("setup-username").value.trim();
    const password = document.getElementById("setup-password").value;
    const confirm = document.getElementById("setup-confirm").value;
    const errEl = document.getElementById("setup-error");
    errEl.textContent = "";
    if (password !== confirm) {
      errEl.textContent = "Passwords do not match.";
      return;
    }
    try {
      const res = await api("/api/auth/setup", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });
      state.username = res.username;
      syncTopbarMode();
      showView("studio");
      await loadAllData();
      toast("Local admin account created!", "success");
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("login-username").value.trim();
    const password = document.getElementById("login-password").value;
    const errEl = document.getElementById("login-error");
    errEl.textContent = "";
    try {
      const res = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });
      state.username = res.username;
      syncTopbarMode();
      showView("studio");
      await loadAllData();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("pwd-error");
    errEl.textContent = "";
    try {
      const res = await api("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          username: document.getElementById("pwd-username").value.trim(),
          currentPassword: document.getElementById("pwd-current").value,
          newPassword: document.getElementById("pwd-new").value
        })
      });
      state.username = res.username;
      syncTopbarMode();
      els.passwordModal.hidden = true;
      toast("Admin credentials updated!", "success");
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("btn-gh-oauth")?.addEventListener("click", async () => {
    const errEl = document.getElementById("gh-oauth-error");
    const btn = document.getElementById("btn-gh-oauth");
    if (errEl) errEl.textContent = "";
    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Waiting for GitHub sign-in...";
      }
      const session = await window.PortfolioGitHubBackend.startOAuthLogin();
      state.backendMode = "github";
      state.username = session.username;
      syncTopbarMode();
      showView("studio");
      await loadAllData();
      toast(`Signed in online as @${session.username}!`, "success");
    } catch (err) {
      if (errEl) errEl.textContent = err.message || "GitHub sign-in failed.";
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Sign In with GitHub \u2192";
      }
    }
  });

  document.getElementById("gh-token-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("gh-oauth-error");
    const tokenInput = document.getElementById("gh-token-input");
    if (errEl) errEl.textContent = "";
    try {
      const session = await window.PortfolioGitHubBackend.loginWithToken(tokenInput?.value || "");
      if (tokenInput) tokenInput.value = "";
      state.backendMode = "github";
      state.username = session.username;
      syncTopbarMode();
      showView("studio");
      await loadAllData();
      toast(`Connected online as @${session.username}!`, "success");
    } catch (err) {
      if (errEl) errEl.textContent = err.message || "Could not validate GitHub token.";
    }
  });

  async function init() {
    const params = new URLSearchParams(window.location.search);
    const urlKey = params.get("key");
    let localOnline = false;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1800);
      const healthRes = await fetch("/api/health", { credentials: "same-origin", signal: ctrl.signal });
      clearTimeout(timer);
      if (healthRes.ok) {
        const healthJson = await healthRes.json();
        if (healthJson && healthJson.ok) localOnline = true;
      }
    } catch {
      localOnline = false;
    }

    if (localOnline) {
      state.backendMode = "local";
      if (urlKey) {
        window.history.replaceState({}, "", window.location.pathname);
      }
      try {
        const auth = await api("/api/auth/me");
        if (auth.setupRequired) {
          showView("setup");
        } else if (urlKey) {
          try {
            const res = await api("/api/auth/key-login", {
              method: "POST",
              body: JSON.stringify({ key: urlKey })
            });
            state.username = res.username;
            syncTopbarMode();
            showView("studio");
            await loadAllData();
            toast("Signed in with secret quick link!", "success");
          } catch (err) {
            if (auth.authenticated) {
              state.username = auth.username;
              syncTopbarMode();
              showView("studio");
              await loadAllData();
            } else {
              showView("login");
              const errEl = document.getElementById("login-error");
              if (errEl) errEl.textContent = err.message || "Secret link is invalid or was regenerated.";
            }
          }
        } else if (!auth.authenticated) {
          showView("login");
        } else {
          state.username = auth.username;
          syncTopbarMode();
          showView("studio");
          await loadAllData();
        }
      } catch {
        showView("login");
      }
      return;
    }

    // Online GitHub Mode (no local Node server running)
    state.backendMode = "github";
    syncTopbarMode();
    try {
      const ghSession = await window.PortfolioGitHubBackend?.verifySavedSession();
      if (ghSession) {
        state.username = ghSession.username;
        syncTopbarMode();
        showView("studio");
        await loadAllData();
        return;
      }
    } catch {
      // Fall back to sign-in view
    }
    showView("offline");
  }

  init();
})();
