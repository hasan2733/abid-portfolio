(function () {
  "use strict";

  // 1. Category filter tabs (Projects & Open Source)
  function initFilterGroup(barSelector, cardSelector) {
    const bar = document.querySelector(barSelector);
    const cards = Array.from(document.querySelectorAll(cardSelector));
    if (!bar || !cards.length) return;

    bar.addEventListener("click", function (e) {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      const target = (btn.dataset.filter || "all").toLowerCase();

      cards.forEach(function (card) {
        const cat = (card.dataset.category || "").toLowerCase();
        const show = target === "all" || cat === target;
        card.classList.toggle("is-filtered-out", !show);
        if (show) card.classList.add("is-visible");
      });

      bar.querySelectorAll("[data-filter]").forEach(function (b) {
        const active = (b.dataset.filter || "").toLowerCase() === target;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
    });
  }

  initFilterGroup(".project-filters", "#projects .project-card");
  initFilterGroup(".oss-filters", "#open-source .opensource-card");

  // 2. Contribution heatmap interactions & mobile scroll alignment
  const heatmapScroll = document.querySelector(".gh-heatmap-scroll");
  const heatmapStatus = document.getElementById("gh-heatmap-status");
  if (heatmapScroll) {
    heatmapScroll.scrollLeft = heatmapScroll.scrollWidth;
    heatmapScroll.addEventListener("mouseover", function (e) {
      const cell = e.target.closest(".gh-heatmap-day");
      if (cell && heatmapStatus && cell.dataset.tip) {
        heatmapStatus.textContent = cell.dataset.tip;
      }
    });
    heatmapScroll.addEventListener("focusin", function (e) {
      const cell = e.target.closest(".gh-heatmap-day");
      if (cell && heatmapStatus && cell.dataset.tip) {
        heatmapStatus.textContent = cell.dataset.tip;
      }
    });
    heatmapScroll.addEventListener("click", function (e) {
      const cell = e.target.closest(".gh-heatmap-day");
      if (cell && heatmapStatus && cell.dataset.tip) {
        heatmapStatus.textContent = cell.dataset.tip;
      }
    });
  }

  // 3. Progressive live GitHub refresh (uses public REST API with 20-minute cache)
  const CACHE_KEY = "abid_github_live_v1";
  const CACHE_TTL_MS = 20 * 60 * 1000;
  const GH_USER = "hasan2733";

  function timeAgo(iso) {
    if (!iso) return "";
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 60) return Math.max(1, mins) + "m ago";
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + "h ago";
    const days = Math.floor(hrs / 24);
    if (days < 30) return days + "d ago";
    return String(iso).slice(0, 10);
  }

  function formatEventLabel(ev) {
    const repo = ev.repo ? ev.repo.name : "";
    const shortRepo = repo.replace(/^hasan2733\//, "");
    if (ev.type === "PushEvent") {
      return { action: "Pushed commits to", repo: shortRepo || repo, url: "https://github.com/" + repo };
    }
    if (ev.type === "PullRequestEvent") {
      const act = ev.payload && ev.payload.action ? ev.payload.action : "updated";
      const prUrl = ev.payload && ev.payload.pull_request ? ev.payload.pull_request.html_url : "https://github.com/" + repo;
      const prTitle = ev.payload && ev.payload.pull_request ? ev.payload.pull_request.title : "";
      return { action: "PR " + act + " in", repo: repo, detail: prTitle, url: prUrl };
    }
    if (ev.type === "PullRequestReviewEvent") {
      return { action: "Reviewed pull request in", repo: shortRepo || repo, url: "https://github.com/" + repo };
    }
    if (ev.type === "IssuesEvent") {
      const act = ev.payload && ev.payload.action ? ev.payload.action : "updated";
      return { action: "Issue " + act + " in", repo: shortRepo || repo, url: "https://github.com/" + repo };
    }
    if (ev.type === "CreateEvent") {
      return { action: "Updated repository", repo: shortRepo || repo, url: "https://github.com/" + repo };
    }
    return { action: ev.type.replace(/Event$/, "") + " in", repo: shortRepo || repo, url: "https://github.com/" + repo };
  }

  function applyLiveData(data) {
    if (!data) return;
    const setStat = function (key, val) {
      if (val === null || val === undefined) return;
      const el = document.querySelector('[data-gh-stat="' + key + '"]');
      if (el) el.textContent = String(val);
    };

    if (typeof data.totalStars === "number") setStat("stars", data.totalStars);
    if (typeof data.publicRepos === "number") setStat("repos", data.publicRepos);
    if (typeof data.followers === "number") setStat("followers", data.followers);
    if (typeof data.externalMergedPRs === "number") setStat("merged", data.externalMergedPRs);

    const feed = document.getElementById("gh-activity-feed");
    if (feed && Array.isArray(data.events) && data.events.length) {
      feed.innerHTML = "";
      data.events.slice(0, 5).forEach(function (ev) {
        const info = formatEventLabel(ev);
        const li = document.createElement("li");
        li.className = "gh-activity-item";

        const meta = document.createElement("div");
        meta.className = "gh-activity-item__main";
        const span = document.createElement("span");
        span.textContent = info.action + " ";
        const a = document.createElement("a");
        a.href = info.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = info.repo;
        meta.appendChild(span);
        meta.appendChild(a);
        if (info.detail) {
          const detail = document.createElement("span");
          detail.className = "gh-activity-item__detail";
          detail.textContent = " — " + info.detail;
          meta.appendChild(detail);
        }

        const timeEl = document.createElement("time");
        timeEl.className = "gh-activity-item__time";
        timeEl.textContent = timeAgo(ev.created_at);

        li.appendChild(meta);
        li.appendChild(timeEl);
        feed.appendChild(li);
      });
    }
  }

  async function refreshGitHubStats() {
    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
          applyLiveData(cached.payload);
          return;
        }
      }
    } catch {}

    try {
      const [userRes, reposRes, prRes, eventsRes] = await Promise.all([
        fetch("https://api.github.com/users/" + GH_USER),
        fetch("https://api.github.com/users/" + GH_USER + "/repos?per_page=100"),
        fetch("https://api.github.com/search/issues?q=type:pr+is:merged+author:" + GH_USER + "+-user:" + GH_USER + "&per_page=1"),
        fetch("https://api.github.com/users/" + GH_USER + "/events/public?per_page=8")
      ]);
      if (!userRes.ok || !reposRes.ok) return;

      const user = await userRes.json();
      const repos = await reposRes.json();
      const totalStars = Array.isArray(repos)
        ? repos.reduce(function (sum, r) { return sum + (r.stargazers_count || 0); }, 0)
        : null;
      const prJson = prRes.ok ? await prRes.json() : null;
      const eventsJson = eventsRes.ok ? await eventsRes.json() : [];

      const payload = {
        totalStars: totalStars,
        publicRepos: user.public_repos,
        followers: user.followers,
        externalMergedPRs: prJson && typeof prJson.total_count === "number" ? prJson.total_count : null,
        events: Array.isArray(eventsJson) ? eventsJson : []
      };
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), payload: payload }));
      } catch {}
      applyLiveData(payload);
    } catch {
      // Fall back silently to statically built GitHub snapshot
    }
  }

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(refreshGitHubStats, { timeout: 2500 });
  } else {
    setTimeout(refreshGitHubStats, 1200);
  }
})();
