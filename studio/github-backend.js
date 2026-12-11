(function (global) {
  "use strict";

  const OWNER = "hasan2733";
  const REPO = "abid-portfolio";
  const BRANCH = "main";
  const OAUTH_BASE = "https://decap-proxy.abidhasan27.workers.dev";
  const STORAGE_KEY = "abid_studio_gh_auth";
  const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
  const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);
  const ALLOWED_UPLOAD_FOLDERS = new Set(["university", "uploads", "projects", "testimonials", "root"]);

  const shaMap = new Map();
  const previewOverrides = new Map();

  function b64EncodeUtf8(str) {
    const bytes = new TextEncoder().encode(String(str));
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function b64DecodeUtf8(b64) {
    const binary = atob(String(b64 || "").replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  }

  function base64ByteLength(b64) {
    const clean = String(b64 || "").replace(/\s+/g, "");
    if (!clean) return 0;
    const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
    return Math.floor((clean.length * 3) / 4) - padding;
  }

  function slugify(text) {
    return (
      String(text || "item")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || "item"
    );
  }

  function isValidSlug(slug) {
    return /^[a-zA-Z0-9_-]{1,120}$/.test(String(slug || ""));
  }

  function extname(name) {
    const idx = String(name || "").lastIndexOf(".");
    return idx === -1 ? "" : name.slice(idx).toLowerCase();
  }

  function basenameWithoutExt(name) {
    const slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
    const base = slash === -1 ? name : name.slice(slash + 1);
    const dot = base.lastIndexOf(".");
    return dot === -1 ? base : base.slice(0, dot);
  }

  function encodeGitHubPath(repoPath) {
    return repoPath
      .replace(/^\/+/, "")
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
  }

  function parseCmsFrontmatter(content) {
    const text = String(content || "");
    const y = global.jsyaml;
    if (!y) throw new Error("YAML parser failed to load");
    if (!text.startsWith("---")) {
      return { data: {}, body: "" };
    }

    const lines = text.split(/\r?\n/);
    if (lines.at(-1) === "") lines.pop();
    const closingIdx = lines.findIndex((line, index) => index > 0 && /^---\s*$/.test(line));
    const bodyIdx = lines.findIndex((line, index) => index > 0 && /^body:\s*/.test(line));

    if (bodyIdx === -1) {
      if (closingIdx === -1) {
        return { data: y.load(lines.slice(1).join("\n"), { schema: y.JSON_SCHEMA }) || {}, body: "" };
      }
      const fm = lines.slice(1, closingIdx).join("\n");
      return {
        data: y.load(fm, { schema: y.JSON_SCHEMA }) || {},
        body: lines.slice(closingIdx + 1).join("\n")
      };
    }

    const fm = lines.slice(1, bodyIdx).join("\n");
    const data = y.load(fm, { schema: y.JSON_SCHEMA }) || {};
    const bodyLine = lines[bodyIdx].replace(/^body:\s*/, "");
    const bodyLines = [bodyLine, ...lines.slice(bodyIdx + 1)];
    if (bodyLines.at(-1) === "---") bodyLines.pop();
    let body = bodyLines.join("\n");
    if (body.startsWith('"')) {
      body = body.slice(1);
      if (body.endsWith('"')) body = body.slice(0, -1);
    }
    return { data, body };
  }

  function serializeMarkdownWithFrontmatter(frontmatterObj, body = "") {
    const y = global.jsyaml;
    if (!y) throw new Error("YAML parser failed to load");
    const cleanFm = {};
    Object.entries(frontmatterObj).forEach(([key, value]) => {
      if (value !== undefined) cleanFm[key] = value;
    });
    const fmYaml = y.dump(cleanFm, { lineWidth: 100, noRefs: true }).trimEnd();
    const bodyStr = String(body || "").replace(/^\r?\n+/, "");
    return bodyStr ? `---\n${fmYaml}\n---\n${bodyStr}\n` : `---\n${fmYaml}\n---\n`;
  }

  function getSavedSession() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.token ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    global.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  function clearSession() {
    global.localStorage.removeItem(STORAGE_KEY);
    shaMap.clear();
  }

  function getToken() {
    return getSavedSession()?.token || "";
  }

  async function ghRequest(apiPath, options = {}, customToken) {
    const token = customToken || getToken();
    if (!token) {
      throw Object.assign(new Error("GitHub authentication required"), { statusCode: 401 });
    }
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    };
    const res = await fetch(`https://api.github.com${apiPath}`, {
      ...options,
      cache: "no-store",
      headers
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      if (res.status === 401) clearSession();
      const msg = (data && data.message) || `GitHub API error (${res.status})`;
      throw Object.assign(new Error(msg), { statusCode: res.status });
    }
    return data;
  }

  async function loginWithToken(rawToken) {
    const token = String(rawToken || "").trim();
    if (!token) throw new Error("GitHub token cannot be empty");
    const user = await ghRequest("/user", {}, token);
    const repoInfo = await ghRequest(`/repos/${OWNER}/${REPO}`, {}, token);
    if (repoInfo && repoInfo.permissions && repoInfo.permissions.push === false) {
      throw new Error(`Signed in as @${user.login}, but this account does not have write permission on ${OWNER}/${REPO}.`);
    }
    const session = {
      token,
      username: user.login,
      avatarUrl: user.avatar_url || "",
      savedAt: new Date().toISOString()
    };
    saveSession(session);
    return session;
  }

  async function verifySavedSession() {
    const saved = getSavedSession();
    if (!saved) return null;
    try {
      const user = await ghRequest("/user", {}, saved.token);
      const updated = { ...saved, username: user.login };
      saveSession(updated);
      return updated;
    } catch {
      clearSession();
      return null;
    }
  }

  function startOAuthLogin() {
    return new Promise((resolve, reject) => {
      const width = 620;
      const height = 740;
      const left = Math.max(0, Math.round((global.screen.width - width) / 2));
      const top = Math.max(0, Math.round((global.screen.height - height) / 2));
      const authUrl = `${OAUTH_BASE}/auth?provider=github&site_id=${encodeURIComponent("abidhasan27.me")}`;
      const popup = global.open(
        authUrl,
        "abid-github-oauth",
        `width=${width},height=${height},left=${left},top=${top},noopener=no`
      );
      if (!popup) {
        reject(new Error("Popup was blocked by browser. Allow popups or sign in using a GitHub Token below."));
        return;
      }

      let finished = false;
      let pollTimer = null;

      function cleanup() {
        global.removeEventListener("message", onMessage);
        if (pollTimer) clearInterval(pollTimer);
      }

      async function onMessage(e) {
        if (e.origin !== OAUTH_BASE) return;
        const msg = e.data;
        if (msg === "authorizing:github") {
          try {
            e.source.postMessage("authorizing:github", e.origin);
          } catch {}
          return;
        }
        if (typeof msg === "string" && msg.startsWith("authorization:github:success:")) {
          finished = true;
          cleanup();
          try {
            popup.close();
          } catch {}
          try {
            const payload = JSON.parse(msg.slice("authorization:github:success:".length));
            const session = await loginWithToken(payload.token);
            resolve(session);
          } catch (err) {
            reject(err);
          }
          return;
        }
        if (typeof msg === "string" && msg.startsWith("authorization:github:error:")) {
          finished = true;
          cleanup();
          try {
            popup.close();
          } catch {}
          reject(new Error(msg.slice("authorization:github:error:".length) || "GitHub OAuth login failed"));
        }
      }

      global.addEventListener("message", onMessage);

      pollTimer = setInterval(() => {
        if (popup.closed && !finished) {
          cleanup();
          reject(new Error("GitHub sign-in window was closed before completing."));
        }
      }, 450);
    });
  }

  async function getFileText(repoPath) {
    const clean = repoPath.replace(/^\/+/, "");
    const data = await ghRequest(`/repos/${OWNER}/${REPO}/contents/${encodeGitHubPath(clean)}?ref=${BRANCH}`);
    if (data.sha) shaMap.set(clean, data.sha);
    return b64DecodeUtf8(data.content || "");
  }

  async function ensureSha(repoPath) {
    const clean = repoPath.replace(/^\/+/, "");
    if (shaMap.has(clean)) return shaMap.get(clean);
    try {
      const data = await ghRequest(`/repos/${OWNER}/${REPO}/contents/${encodeGitHubPath(clean)}?ref=${BRANCH}`);
      if (data && data.sha) {
        shaMap.set(clean, data.sha);
        return data.sha;
      }
    } catch (err) {
      if (err.statusCode === 404) return null;
      throw err;
    }
    return null;
  }

  async function putFileBase64(repoPath, base64Content, commitMsg, requireNew = false) {
    const clean = repoPath.replace(/^\/+/, "");
    const existingSha = await ensureSha(clean);
    if (requireNew && existingSha) {
      throw Object.assign(new Error("An entry with this slug already exists"), { statusCode: 409 });
    }
    const payload = {
      message: commitMsg,
      content: base64Content,
      branch: BRANCH
    };
    if (existingSha) payload.sha = existingSha;
    const res = await ghRequest(`/repos/${OWNER}/${REPO}/contents/${encodeGitHubPath(clean)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    if (res && res.content && res.content.sha) {
      shaMap.set(clean, res.content.sha);
    }
    return res;
  }

  async function putFileText(repoPath, textContent, commitMsg, requireNew = false) {
    return putFileBase64(repoPath, b64EncodeUtf8(textContent), commitMsg, requireNew);
  }

  async function deleteFile(repoPath, commitMsg) {
    const clean = repoPath.replace(/^\/+/, "");
    const sha = await ensureSha(clean);
    if (!sha) {
      throw Object.assign(new Error("File not found in repository"), { statusCode: 404 });
    }
    await ghRequest(`/repos/${OWNER}/${REPO}/contents/${encodeGitHubPath(clean)}`, {
      method: "DELETE",
      body: JSON.stringify({
        message: commitMsg,
        sha,
        branch: BRANCH
      })
    });
    shaMap.delete(clean);
  }

  async function listRepoDirFiles(dirPath) {
    const clean = dirPath.replace(/^\/+/, "").replace(/\/+$/, "");
    const entries = await ghRequest(`/repos/${OWNER}/${REPO}/contents/${encodeGitHubPath(clean)}?ref=${BRANCH}`);
    if (!Array.isArray(entries)) return [];
    entries.forEach((e) => {
      if (e.path && e.sha) shaMap.set(e.path, e.sha);
    });
    return entries.filter((e) => e.type === "file");
  }

  async function listProjectsRemote() {
    const files = (await listRepoDirFiles("content/projects")).filter((f) => f.name.endsWith(".md"));
    const items = await Promise.all(
      files.map(async (f) => {
        const text = await getFileText(f.path);
        const { data } = parseCmsFrontmatter(text);
        return {
          slug: f.name.replace(/\.md$/, ""),
          title: data.title || "",
          description: data.description || "",
          tech: data.tech || "",
          github_url: data.github_url || "",
          demo_url: data.demo_url || "",
          video_url: data.video_url || "",
          image: data.image || "",
          category: data.category || "Software",
          stars: Number(data.stars) || 0,
          forks: Number(data.forks) || 0,
          featured: Boolean(data.featured),
          order: Number(data.order) || 0,
          date: data.date ? String(data.date) : ""
        };
      })
    );
    items.sort((a, b) => a.order - b.order);
    return items;
  }

  async function listBlogRemote() {
    const files = (await listRepoDirFiles("content/blog")).filter((f) => f.name.endsWith(".md"));
    const items = await Promise.all(
      files.map(async (f) => {
        const text = await getFileText(f.path);
        const { data, body } = parseCmsFrontmatter(text);
        return {
          slug: f.name.replace(/\.md$/, ""),
          title: data.title || "",
          date: data.date ? String(data.date) : "",
          badge: data.badge || "Article",
          excerpt: data.excerpt || "",
          tags: data.tags ? String(data.tags) : "",
          cover: data.cover || "",
          body: body || ""
        };
      })
    );
    items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return items;
  }

  async function listMediaRemote() {
    const repoInfo = await ghRequest(`/repos/${OWNER}/${REPO}/branches/${BRANCH}`);
    const treeSha = repoInfo?.commit?.commit?.tree?.sha || BRANCH;
    const treeRes = await ghRequest(`/repos/${OWNER}/${REPO}/git/trees/${encodeURIComponent(treeSha)}?recursive=1`);
    const tree = Array.isArray(treeRes?.tree) ? treeRes.tree : [];
    const results = [];
    tree.forEach((node) => {
      if (node.type !== "blob" || !node.path.startsWith("assets/")) return;
      const name = node.path.split("/").pop() || "";
      if (!name || name.startsWith(".")) return;
      const ext = extname(name);
      if (ALLOWED_IMAGE_EXTS.has(ext) || ext === ".pdf") {
        shaMap.set(node.path, node.sha);
        results.push({
          name,
          path: `./${node.path}`,
          size: node.size || 0,
          type: ext === ".pdf" ? "pdf" : "image",
          modifiedAt: ""
        });
      }
    });
    results.sort((a, b) => a.path.localeCompare(b.path));
    return results;
  }

  async function handleApi(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const pathname = String(url).split("?")[0];
    const body = options.body ? JSON.parse(options.body) : {};
    const y = global.jsyaml;
    if (!y) throw new Error("YAML engine missing");

    if (method === "GET" && pathname === "/api/site") {
      const [siteTxt, resumeTxt, summaryTxt] = await Promise.all([
        getFileText("content/site.yml"),
        getFileText("content/resume.yml"),
        getFileText("content/build-summary.json").catch(() => "{}")
      ]);
      const site = y.load(siteTxt) || {};
      const resume = y.load(resumeTxt) || {};
      let summary = {};
      try {
        summary = JSON.parse(summaryTxt || "{}");
      } catch {}
      return { site, resume, summary };
    }

    if (method === "PUT" && pathname === "/api/site") {
      const dumped = y.dump(body, { lineWidth: 100, noRefs: true });
      await putFileText("content/site.yml", dumped, "Update site settings from Studio");
      return {
        ok: true,
        site: body,
        summary: {
          timestamp: new Date().toISOString(),
          campusPhotoCount: Array.isArray(body?.university_life?.photos) ? body.university_life.photos.length : 0,
          achievementCount: Array.isArray(body?.achievements) ? body.achievements.length : 0
        }
      };
    }

    if (method === "GET" && pathname === "/api/resume") {
      return { resume: y.load(await getFileText("content/resume.yml")) || {} };
    }

    if (method === "PUT" && pathname === "/api/resume") {
      const resume = {
        filename: String(body.filename || "resume.pdf").trim(),
        display_text: String(body.display_text || "View Resume").trim(),
        download_filename: String(body.download_filename || "Abid-Hasan-Resume.pdf").trim()
      };
      await putFileText("content/resume.yml", y.dump(resume, { lineWidth: 100, noRefs: true }), "Update resume settings from Studio");
      return { ok: true, resume, summary: { timestamp: new Date().toISOString(), resumeFilename: resume.filename } };
    }

    if (method === "GET" && pathname === "/api/projects") {
      return { projects: await listProjectsRemote() };
    }

    if (method === "POST" && pathname === "/api/projects") {
      const title = String(body.title || "").trim();
      if (!title) throw new Error("Project title is required");
      const dateStr = String(body.date || new Date().toISOString().split("T")[0]).trim();
      const slug = `${slugify(dateStr)}-${slugify(title)}`;
      const content = serializeMarkdownWithFrontmatter({
        title,
        description: String(body.description || ""),
        tech: String(body.tech || ""),
        github_url: String(body.github_url || ""),
        demo_url: String(body.demo_url || ""),
        video_url: String(body.video_url || ""),
        image: String(body.image || "./assets/images/projects/project-1.png"),
        category: String(body.category || "Software").trim(),
        stars: Number(body.stars) || 0,
        forks: Number(body.forks) || 0,
        featured: Boolean(body.featured),
        order: Number(body.order) || 0,
        date: dateStr
      });
      await putFileText(`content/projects/${slug}.md`, content, `Add project "${title}" from Studio`, true);
      const projects = await listProjectsRemote();
      return { ok: true, slug, projects, summary: { timestamp: new Date().toISOString(), projectCount: projects.length } };
    }

    if (pathname.startsWith("/api/projects/")) {
      const slug = decodeURIComponent(pathname.slice("/api/projects/".length));
      if (!isValidSlug(slug)) throw new Error("Invalid project slug");
      const repoPath = `content/projects/${slug}.md`;
      if (method === "PUT") {
        const title = String(body.title || "").trim();
        if (!title) throw new Error("Project title is required");
        const content = serializeMarkdownWithFrontmatter({
          title,
          description: String(body.description || ""),
          tech: String(body.tech || ""),
          github_url: String(body.github_url || ""),
          demo_url: String(body.demo_url || ""),
          video_url: String(body.video_url || ""),
          image: String(body.image || "./assets/images/projects/project-1.png"),
          category: String(body.category || "Software").trim(),
          stars: Number(body.stars) || 0,
          forks: Number(body.forks) || 0,
          featured: Boolean(body.featured),
          order: Number(body.order) || 0,
          date: String(body.date || "")
        });
        await putFileText(repoPath, content, `Update project "${title}" from Studio`);
        const projects = await listProjectsRemote();
        return { ok: true, projects, summary: { timestamp: new Date().toISOString(), projectCount: projects.length } };
      }
      if (method === "DELETE") {
        await deleteFile(repoPath, `Delete project "${slug}" from Studio`);
        const projects = await listProjectsRemote();
        return { ok: true, projects, summary: { timestamp: new Date().toISOString(), projectCount: projects.length } };
      }
    }

    if (method === "GET" && pathname === "/api/blog") {
      return { posts: await listBlogRemote() };
    }

    if (method === "POST" && pathname === "/api/blog") {
      const title = String(body.title || "").trim();
      if (!title) throw new Error("Post title is required");
      const dateStr = String(body.date || new Date().toISOString().split("T")[0]).trim();
      const slug = `${slugify(dateStr)}-${slugify(title)}`;
      const content = serializeMarkdownWithFrontmatter(
        {
          title,
          date: dateStr,
          badge: String(body.badge || "Article"),
          excerpt: String(body.excerpt || ""),
          tags: String(body.tags || ""),
          cover: String(body.cover || "")
        },
        String(body.body || "")
      );
      await putFileText(`content/blog/${slug}.md`, content, `Add blog post "${title}" from Studio`, true);
      const posts = await listBlogRemote();
      return { ok: true, slug, posts, summary: { timestamp: new Date().toISOString(), blogPostCount: posts.length } };
    }

    if (pathname.startsWith("/api/blog/")) {
      const slug = decodeURIComponent(pathname.slice("/api/blog/".length));
      if (!isValidSlug(slug)) throw new Error("Invalid blog slug");
      const repoPath = `content/blog/${slug}.md`;
      if (method === "PUT") {
        const title = String(body.title || "").trim();
        if (!title) throw new Error("Post title is required");
        const content = serializeMarkdownWithFrontmatter(
          {
            title,
            date: String(body.date || new Date().toISOString().split("T")[0]),
            badge: String(body.badge || "Article"),
            excerpt: String(body.excerpt || ""),
            tags: String(body.tags || ""),
            cover: String(body.cover || "")
          },
          String(body.body || "")
        );
        await putFileText(repoPath, content, `Update blog post "${title}" from Studio`);
        const posts = await listBlogRemote();
        return { ok: true, posts, summary: { timestamp: new Date().toISOString(), blogPostCount: posts.length } };
      }
      if (method === "DELETE") {
        await deleteFile(repoPath, `Delete blog post "${slug}" from Studio`);
        const posts = await listBlogRemote();
        return { ok: true, posts, summary: { timestamp: new Date().toISOString(), blogPostCount: posts.length } };
      }
    }

    if (method === "GET" && pathname === "/api/media") {
      return { files: await listMediaRemote() };
    }

    if (method === "POST" && pathname === "/api/upload") {
      const rawName = String(body.filename || "upload").trim();
      const folder = String(body.folder || "uploads").trim();
      const dataUrl = String(body.dataUrl || "");
      if (!ALLOWED_UPLOAD_FOLDERS.has(folder)) throw new Error("Unsupported upload folder");
      const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) throw new Error("Expected base64 dataUrl payload");
      const b64Payload = match[2];
      const byteSize = base64ByteLength(b64Payload);
      if (byteSize <= 0 || byteSize > MAX_UPLOAD_BYTES) {
        throw new Error("File must be between 1 byte and 10 MB");
      }

      const ext = extname(rawName);
      const baseName = slugify(basenameWithoutExt(rawName));

      if (folder === "root" || ext === ".pdf") {
        if (ext !== ".pdf") throw new Error("Only PDF files are allowed for resume upload");
        const targetName = body.asResume ? "resume.pdf" : `${baseName}.pdf`;
        const repoPath = `assets/${targetName}`;
        await putFileBase64(repoPath, b64Payload, `Upload ${targetName} from Studio`);
        if (body.asResume) {
          const resumeCfg = y.load(await getFileText("content/resume.yml")) || {};
          resumeCfg.filename = targetName;
          await putFileText("content/resume.yml", y.dump(resumeCfg, { lineWidth: 100, noRefs: true }), "Update resume filename from Studio");
        }
        return { ok: true, path: `./${repoPath}`, filename: targetName };
      }

      if (!ALLOWED_IMAGE_EXTS.has(ext)) {
        throw new Error("Only PNG, JPG, WEBP, GIF, and SVG images are supported");
      }
      const stamp = Date.now().toString(36);
      const fileName = `${baseName}-${stamp}${ext}`;
      const repoPath = `assets/images/${folder}/${fileName}`;
      await putFileBase64(repoPath, b64Payload, `Upload ${fileName} from Studio`);
      const relPath = `./${repoPath}`;
      previewOverrides.set(relPath, dataUrl);
      return { ok: true, path: relPath, filename: fileName };
    }

    if (method === "DELETE" && pathname === "/api/media") {
      const relPath = String(body.path || "").replace(/^\.\//, "");
      if (!relPath.startsWith("assets/images/")) {
        throw new Error("Can only delete existing files under assets/images/");
      }
      await deleteFile(relPath, `Delete ${relPath} from Studio`);
      return { ok: true, files: await listMediaRemote() };
    }

    if (method === "GET" && pathname === "/api/git/status") {
      return { available: true, changes: [] };
    }

    if (method === "POST" && pathname === "/api/build") {
      return { ok: true, summary: { timestamp: new Date().toISOString() } };
    }

    if (method === "POST" && pathname === "/api/git/publish") {
      return {
        ok: true,
        pushed: true,
        message: "Saved directly to GitHub — Pages deploys automatically!"
      };
    }

    if (method === "POST" && pathname === "/api/auth/logout") {
      clearSession();
      return { ok: true };
    }

    throw new Error(`Unsupported online route: ${pathname}`);
  }

  function getPreviewUrl(relPath) {
    return previewOverrides.get(relPath) || null;
  }

  global.PortfolioGitHubBackend = {
    OAUTH_BASE,
    getSavedSession,
    verifySavedSession,
    startOAuthLogin,
    loginWithToken,
    clearSession,
    handleApi,
    getPreviewUrl
  };
})(window);
