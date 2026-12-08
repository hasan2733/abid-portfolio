const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { marked } = require('marked');

const BASE_DIR = __dirname;

const ACHIEVEMENT_ICONS = {
  star: '<path fill="currentColor" d="M12 2l2.4 7.4h7.6l-6 4.6 2.3 7-6.3-4.6L5.7 21l2.3-7-6-4.6h7.6z" />',
  award: '<path fill="currentColor" d="M4 6h16v2H4V6zm2 5h12v2H6v-2zm-2 5h16v2H4v-2z" />',
  cap: '<path fill="currentColor" d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm0 13.5L4 12v2.5l8 4.5 8-4.5V12l-8 4.5z" />',
  code: '<path fill="currentColor" d="M8.7 15.9L4.8 12l3.9-3.9L7.3 6.7 2 12l5.3 5.3 1.4-1.4zm6.6 0l3.9-3.9-3.9-3.9 1.4-1.4L22 12l-5.3 5.3-1.4-1.4z" />',
  trophy: '<path fill="currentColor" d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z" />'
};

// Parse CMS frontmatter while preserving the multiline Markdown body verbatim.
function parseCmsFrontmatter(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');

  if (!content.startsWith('---')) {
    return { data: {}, body: '' };
  }

  const lines = content.split(/\r?\n/);
  if (lines.at(-1) === '') {
    lines.pop();
  }
  const closingDelimiterIndex = lines.findIndex((line, index) => index > 0 && /^---\s*$/.test(line));
  const bodyLineIndex = lines.findIndex((line, index) => index > 0 && /^body:\s*/.test(line));

  if (bodyLineIndex === -1) {
    if (closingDelimiterIndex === -1) {
      const frontmatter = lines.slice(1).join('\n');
      return { data: yaml.load(frontmatter, { schema: yaml.JSON_SCHEMA }) || {}, body: '' };
    }

    const frontmatter = lines.slice(1, closingDelimiterIndex).join('\n');
    const data = yaml.load(frontmatter, { schema: yaml.JSON_SCHEMA }) || {};
    return { data, body: lines.slice(closingDelimiterIndex + 1).join('\n') };
  }

  const frontmatter = lines.slice(1, bodyLineIndex).join('\n');
  const data = yaml.load(frontmatter, { schema: yaml.JSON_SCHEMA }) || {};
  const bodyLine = lines[bodyLineIndex].replace(/^body:\s*/, '');
  const bodyLines = [bodyLine, ...lines.slice(bodyLineIndex + 1)];

  if (bodyLines.at(-1) === '---') {
    bodyLines.pop();
  }

  let body = bodyLines.join('\n');
  if (body.startsWith('"')) {
    body = body.slice(1);
    if (body.endsWith('"')) {
      body = body.slice(0, -1);
    }
  }

  return { data, body };
}

function readYaml(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return yaml.load(content) || {};
  } catch (e) {
    console.error(`Error reading ${filePath}:`, e.message);
    return {};
  }
}

function capitalizeFirstLetter(string) {
  if (!string) return '';
  return string.charAt(0).toUpperCase() + string.slice(1);
}

function htmlEscape(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function sanitizeUrl(url, fallback = '#') {
  const val = String(url || '').trim();
  if (!val) return fallback;
  if (/^(https?:\/\/|mailto:|\/|\.\/|\.\.\/|#)/i.test(val)) {
    return val;
  }
  return fallback;
}

function sanitizeHexColor(hex, fallback) {
  const val = String(hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val;
  if (/^#[0-9a-fA-F]{3}$/.test(val)) {
    return `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}`;
  }
  return fallback;
}

function darkenHex(hex, amount = 0.25) {
  const clean = sanitizeHexColor(hex, '#2c5282').slice(1);
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${[r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')}`;
}

function toBlogRelPath(assetPath, fallback) {
  const clean = sanitizeUrl(assetPath, fallback);
  if (clean.startsWith('./')) return `../../${clean.slice(2)}`;
  if (/^(https?:\/\/|\/)/.test(clean)) return clean;
  return `../../${clean}`;
}

function findWebpVariant(src) {
  const val = String(src || '').trim();
  if (!val || /^https?:\/\//i.test(val)) return null;
  const clean = val.split('#')[0].split('?')[0];
  const ext = path.extname(clean).toLowerCase();
  if (!['.jpg', '.jpeg', '.png'].includes(ext)) return null;
  const webpRel = clean.slice(0, -ext.length) + '.webp';
  const diskRel = webpRel.startsWith('/') ? webpRel.slice(1) : webpRel.replace(/^\.\//, '');
  if (fs.existsSync(path.join(BASE_DIR, diskRel))) {
    return webpRel;
  }
  return null;
}

function renderPicture(src, imgTagHtml) {
  const webpSrc = findWebpVariant(src);
  if (!webpSrc) return imgTagHtml;
  return `<picture class="responsive-picture"><source srcset="${htmlEscape(webpSrc)}" type="image/webp">${imgTagHtml}</picture>`;
}

function renderMarkdown(body) {
  return marked.parse(body, {
    gfm: true,
    breaks: false,
    html: false
  });
}

function replaceDivContents(html, className, contents) {
  const openingTagPattern = /<div\b[^>]*\bclass="([^"]*)"[^>]*>/gi;
  let openingTag;

  while ((openingTag = openingTagPattern.exec(html)) !== null) {
    if (!openingTag[1].split(/\s+/).includes(className)) continue;

    const tags = /<\/?div\b[^>]*>/gi;
    tags.lastIndex = openingTagPattern.lastIndex;
    let depth = 1;
    let tag;

    while ((tag = tags.exec(html)) !== null) {
      depth += tag[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        return `${html.slice(0, openingTagPattern.lastIndex)}${contents}${html.slice(tag.index)}`;
      }
    }

    throw new Error(`Could not find closing </div> for "${className}"`);
  }

  throw new Error(`Could not find <div> with class "${className}"`);
}

function replaceSectionContents(html, sectionId, contents) {
  const openingTagPattern = /<section\b([^>]*)>/gi;
  let openingTag;

  while ((openingTag = openingTagPattern.exec(html)) !== null) {
    if (!new RegExp(`\\bid="${sectionId}"`).test(openingTag[1])) continue;

    const tags = /<\/?section\b[^>]*>/gi;
    tags.lastIndex = openingTagPattern.lastIndex;
    let depth = 1;
    let tag;

    while ((tag = tags.exec(html)) !== null) {
      depth += tag[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        return `${html.slice(0, openingTagPattern.lastIndex)}${contents}${html.slice(tag.index)}`;
      }
    }

    throw new Error(`Could not find closing </section> for "${sectionId}"`);
  }

  throw new Error(`Could not find <section> with id "${sectionId}"`);
}

function buildThemeCss(theme = {}) {
  const primary = sanitizeHexColor(theme.primary_color, '#2c5282');
  const primaryHover = darkenHex(primary, 0.25);
  const accent = sanitizeHexColor(theme.accent_color, '#2563eb');
  return `:root { --color-primary: ${primary}; --color-primary-hover: ${primaryHover}; --color-accent-bright: ${accent}; }`;
}

function setSectionVisibility(html, sectionId, enabled) {
  let result = html.replace(
    new RegExp(`(<section\\b[^>]*\\bid="${sectionId}"[^>]*\\bclass=")([^"]*)(")`),
    (match, pre, cls, post) => {
      const cleaned = cls.split(/\s+/).filter(c => c && c !== 'is-section-hidden');
      if (enabled === false) cleaned.push('is-section-hidden');
      return `${pre}${cleaned.join(' ')}${post}`;
    }
  );

  result = result.replace(
    new RegExp(`<li(?:\\s+class="[^"]*")?>(<a\\b[^>]*href="#${sectionId}"[^>]*>[\\s\\S]*?<\\/a>)<\\/li>`),
    enabled === false
      ? `<li class="is-section-hidden">$1</li>`
      : `<li>$1</li>`
  );

  return result;
}

function updateSectionHeader(html, sectionId, title, subtitle) {
  const pattern = new RegExp(
    `(<section\\b[^>]*\\bid="${sectionId}"[^>]*>[\\s\\S]*?<header class="section__header[^"]*">\\s*)<h2 class="section__title">[\\s\\S]*?<\\/h2>\\s*<p class="section__subtitle">[\\s\\S]*?<\\/p>(\\s*<\\/header>)`
  );
  return html.replace(
    pattern,
    `$1<h2 class="section__title">${htmlEscape(title)}</h2>\n          <p class="section__subtitle">${htmlEscape(subtitle)}</p>$2`
  );
}

function generateProjectsHTML(projects) {
  if (projects.length === 0) return '';
  return projects.map((project, index) => {
    const techList = project.tech ? project.tech.split(',').map(t => t.trim()).filter(t => t) : ['HTML', 'CSS', 'JavaScript'];
    const hasGithub = project.github_url && project.github_url !== '';
    const hasDemo = project.demo_url && project.demo_url !== '';
    const hasVideo = project.video_url && project.video_url !== '';
    const rawImage = String(project.image || '').replace(/^\.\.\/assets\//, './assets/');
    const imageSrc = sanitizeUrl(rawImage, './assets/images/projects/project-1.png');
    const imgHtml = renderPicture(
      imageSrc,
      `<img class="project-card__img" src="${htmlEscape(imageSrc)}" alt="${htmlEscape(project.title)} preview" loading="lazy" decoding="async">`
    );
    return `
    <article class="project-card project-card--has-bg reveal reveal-delay-${Math.min(index + 1, 4)}">
      <div class="project-card__media">
        ${imgHtml}
      </div>
      <div class="project-card__body">
        <h3 class="project-card__title">${htmlEscape(project.title)}</h3>
        <p class="project-card__desc">${htmlEscape(project.description)}</p>
        <ul class="chip-list chip-list--sm">
          ${techList.map(tech => `<li class="chip">${htmlEscape(capitalizeFirstLetter(tech))}</li>`).join('')}
        </ul>
        <div class="project-card__links">
          ${hasGithub ? `<a href="${htmlEscape(sanitizeUrl(project.github_url))}" class="project-link" target="_blank" rel="noopener noreferrer">Source Code</a>` : ''}
          ${hasDemo ? `<a href="${htmlEscape(sanitizeUrl(project.demo_url))}" class="project-link" target="_blank" rel="noopener noreferrer">Demo</a>` : ''}
          ${hasVideo ? `<a href="${htmlEscape(sanitizeUrl(project.video_url))}" class="project-link" target="_blank" rel="noopener noreferrer">Video</a>` : ''}
        </div>
      </div>
    </article>`;
  }).join('');
}

function generateBlogCardsHTML(blogPosts) {
  return blogPosts.map((post, index) => {
    const tags = post.tags ? post.tags.slice(0, 3).map(tag => `<span class="blog-tag">${htmlEscape(tag)}</span>`).join('') : '';
    const shortDate = String(post.date).split('-').slice(1).join('/');
    const thumbHtml = post.cover
      ? `
      <div class="blog-card__thumb-wrap">
        <img class="blog-card__thumb" src="${htmlEscape(toBlogRelPath(post.cover, ''))}" alt="${htmlEscape(post.title)} cover" loading="lazy" decoding="async">
      </div>`
      : '';
    return `
    <article class="blog-card reveal reveal-delay-${Math.min(index + 1, 3)}">${thumbHtml}
      <div class="blog-card__header">
        <span class="blog-card__badge">${htmlEscape(post.badge)}</span>
        <h3 class="blog-card__title">${htmlEscape(post.title)}</h3>
        <time class="blog-card__date" datetime="${htmlEscape(post.date)}">${htmlEscape(shortDate)}</time>
      </div>
      <p class="blog-card__excerpt">${htmlEscape(post.excerpt)}</p>
      <div class="blog-card__tags">
        ${tags}
      </div>
      <a href="./${htmlEscape(post.filename)}.html" class="blog-card__link">Read More <span aria-hidden="true">→</span></a>
    </article>`;
  }).join('');
}

function updateHeroSection(content, resumeContent, html) {
  let result = html;
  const logoText = content.logo_text || content.hero_title || 'Abid Hasan';
  const footerName = content.footer_name || content.hero_title || 'Abid Hasan';
  const resumeFile = `./assets/${String(resumeContent?.filename || 'resume.pdf').replace(/^\/+/, '')}`;
  const resumeLabel = resumeContent?.display_text || 'View Resume';
  const resumeDownload = resumeContent?.download_filename || 'Abid-Hasan-Resume.pdf';

  const githubUrl = sanitizeUrl(content.social?.github, 'https://github.com/hasan2733');
  const linkedinUrl = sanitizeUrl(content.social?.linkedin, 'https://www.linkedin.com/in/abidhasan720');
  const emailAddr = content.social?.email || content.contact?.email || 'abid.hasan.tng@gmail.com';

  result = result.replace(
    /<title>[\s\S]*?<\/title>/,
    `<title>${htmlEscape(content.site_title || `${logoText} | Portfolio`)}</title>`
  );
  if (content.site_description) {
    result = result.replace(
      /<meta name="description" content="[^"]*">/,
      `<meta name="description" content="${htmlEscape(content.site_description)}">`
    );
  }
  result = result.replace(
    /<style id="theme-vars">[\s\S]*?<\/style>/,
    `<style id="theme-vars">${buildThemeCss(content.theme)}</style>`
  );

  const theme = content.theme || {};
  const defaultView = theme.portrait_default_view === 'cartoon' ? 'cartoon' : 'real';
  const autoMorph = theme.portrait_auto_morph === false ? 'false' : 'true';
  const defaultMood = ['happy', 'focused', 'curious', 'cool'].includes(theme.portrait_default_mood)
    ? theme.portrait_default_mood
    : 'happy';
  const defaultMode = theme.portrait_default_mode || 'cartoon-pop';
  const bodyAttrs = [
    `data-particles="${theme.enable_particles === false ? 'false' : 'true'}"`,
    `data-portrait-motion="${theme.enable_portrait_motion === false ? 'false' : 'true'}"`,
    `data-portrait-view="${htmlEscape(defaultView)}"`,
    `data-auto-morph="${autoMorph}"`,
    `data-portrait-mood="${htmlEscape(defaultMood)}"`,
    `data-portrait-mode="${htmlEscape(defaultMode)}"`,
    `data-spotlight="${theme.enable_spotlight === false ? 'false' : 'true'}"`
  ].join(' ');
  result = result.replace(/<body[^>]*>/, `<body ${bodyAttrs}>`);

  result = result.replace(
    /<a class="nav__logo" href="#hero">[\s\S]*?<\/a>/,
    `<a class="nav__logo" href="#hero">${htmlEscape(logoText)}</a>`
  );
  result = result.replace(
    /<a class="nav__link nav__link--cta" href="[^"]*"/,
    `<a class="nav__link nav__link--cta" href="${htmlEscape(resumeFile)}"`
  );

  result = result.replace(
    /<p class="hero__eyebrow">[\s\S]*?<\/p>/,
    `<p class="hero__eyebrow"><span class="hero__eyebrow-dot" aria-hidden="true"></span>${htmlEscape(content.hero_eyebrow || 'Open to AI/ML Internships')}</p>`
  );
  result = result.replace(
    /<h1 class="hero__title">[\s\S]*?<\/h1>/,
    `<h1 class="hero__title"><span class="hero__title-text">${htmlEscape(content.hero_title || 'Abid Hasan')}</span></h1>`
  );
  const roleText = content.hero_role || 'Computer Science Student & Aspiring AI/ML Engineer';
  result = result.replace(
    /<p class="hero__role" data-role-text="[^"]*">[\s\S]*?<\/p>/,
    `<p class="hero__role" data-role-text="${htmlEscape(roleText)}">${htmlEscape(roleText)}</p>`
  );
  const taglineText = content.hero_tagline || 'Building intelligent systems with a focus on Deep Learning and clean software engineering. Passionate about solving complex problems and continuous learning in the AI space.';
  result = result.replace(
    /<p class="hero__tagline">[\s\S]*?<\/p>/,
    `<p class="hero__tagline">${htmlEscape(taglineText)}</p>`
  );

  result = result.replace(
    /<div class="hero__actions">[\s\S]*?<\/div>/,
    `<div class="hero__actions">
                <a class="btn btn--primary" href="${htmlEscape(resumeFile)}" target="_blank" rel="noopener noreferrer">${htmlEscape(resumeLabel)}</a>
                <a class="btn btn--secondary" href="${htmlEscape(resumeFile)}" download="${htmlEscape(resumeDownload)}">Download
                  PDF</a>
                <a class="btn btn--outline" href="#contact">Contact Me</a>
              </div>`
  );

  result = result.replace(
    /(<div class="hero__social">[\s\S]*?<a href=")[^"]*(" class="social-link"[^>]*aria-label="GitHub profile")/,
    `$1${htmlEscape(githubUrl)}$2`
  );
  result = result.replace(
    /(aria-label="GitHub profile"[\s\S]*?<a href=")[^"]*(" class="social-link"[^>]*aria-label="LinkedIn profile")/,
    `$1${htmlEscape(linkedinUrl)}$2`
  );
  result = result.replace(
    /(<a href=")mailto:[^"]*(" class="social-link" aria-label="Send email")/,
    `$1mailto:${htmlEscape(emailAddr)}$2`
  );

  const profileImage = sanitizeUrl(content.profile_image, './assets/images/profile-placeholder.jpg');
  const profileAlt = content.profile_image_alt || `${logoText} — portrait`;
  const profilePos = String(content.profile_image_position || '50% 34%').replace(/[^0-9a-zA-Z%., -]/g, '');

  const cartoonImage = sanitizeUrl(content.profile_cartoon_image, './assets/images/profile-cartoon.jpg');
  const cartoonAlt = content.profile_cartoon_alt || `${logoText} — computer-generated 3D cartoon avatar`;
  const cartoonPos = String(content.profile_cartoon_position || '50% 42%').replace(/[^0-9a-zA-Z%., -]/g, '');

  const moodImgs = content.profile_mood_images || {};
  const moodHappy = findWebpVariant(sanitizeUrl(moodImgs.happy || cartoonImage, cartoonImage)) || sanitizeUrl(moodImgs.happy || cartoonImage, cartoonImage);
  const moodFocused = findWebpVariant(sanitizeUrl(moodImgs.focused, './assets/images/avatar-focused.jpg')) || './assets/images/avatar-focused.jpg';
  const moodCurious = findWebpVariant(sanitizeUrl(moodImgs.curious, './assets/images/avatar-curious.jpg')) || './assets/images/avatar-curious.jpg';
  const moodCool = findWebpVariant(sanitizeUrl(moodImgs.cool, './assets/images/avatar-cool.jpg')) || './assets/images/avatar-cool.jpg';

  const primaryPortrait = defaultView === 'real' ? profileImage : cartoonImage;
  const preloadHref = findWebpVariant(primaryPortrait) || primaryPortrait;
  result = result.replace(
    /<link rel="preload" as="image" id="hero-preload" href="[^"]*">/,
    `<link rel="preload" as="image" id="hero-preload" href="${htmlEscape(preloadHref)}">`
  );

  result = result.replace(
    /<div class="hero__photo-wrap" data-photo-interactive[^>]*>/,
    `<div class="hero__photo-wrap" data-photo-interactive data-portrait-view="${htmlEscape(defaultView)}" data-avatar-mood="${htmlEscape(defaultMood)}" data-click-motion="${htmlEscape(defaultMode)}"\n              data-mood-happy="${htmlEscape(moodHappy)}"\n              data-mood-focused="${htmlEscape(moodFocused)}"\n              data-mood-curious="${htmlEscape(moodCurious)}"\n              data-mood-cool="${htmlEscape(moodCool)}">`
  );

  const realImgTag = renderPicture(
    profileImage,
    `<img class="hero__photo hero__photo--real" src="${htmlEscape(profileImage)}" alt="${htmlEscape(profileAlt)}" style="--photo-pos: ${htmlEscape(profilePos)};" width="320" height="320" fetchpriority="${defaultView === 'real' ? 'high' : 'low'}" decoding="${defaultView === 'real' ? 'sync' : 'async'}">`
  );
  const cartoonImgTag = renderPicture(
    cartoonImage,
    `<img class="hero__photo hero__photo--cartoon" src="${htmlEscape(cartoonImage)}" alt="${htmlEscape(cartoonAlt)}" style="--photo-pos: ${htmlEscape(cartoonPos)};" width="320" height="320" fetchpriority="${defaultView === 'cartoon' ? 'high' : 'low'}" decoding="${defaultView === 'cartoon' ? 'sync' : 'async'}">`
  );

  result = result.replace(
    /<button class="hero__photo-frame"[\s\S]*?<\/button>/,
    `<button class="hero__photo-frame" type="button" title="Click to switch between Real Photo &amp; Living Avatar" aria-label="Switch between real portrait and animated cartoon avatar">
                  ${realImgTag}
                  ${cartoonImgTag}
                  <canvas class="hero__avatar-eyes-canvas" aria-hidden="true"></canvas>
                  <span class="hero__photo-sheen" aria-hidden="true"></span>
                </button>`
  );

  const badges = Array.isArray(content.orbit_badges) ? content.orbit_badges : ['AI / ML', 'ICPC · Deep Learning'];
  const badgesHtml = [1, 2, 3].map((i) => {
    const val = badges[i - 1];
    if (!val) return '';
    const dot = i === 1 ? '<span class="hero__orbit-badge-dot"></span>' : '';
    return `\n                  <span class="hero__orbit-badge hero__orbit-badge--${i}">${dot}${htmlEscape(val)}</span>`;
  }).join('');
  result = replaceDivContents(result, 'hero__orbit-badges', `${badgesHtml}\n                `);

  result = result.replace(
    /<p>&copy; <span id="year"><\/span> .*?\. All rights reserved\.<\/p>/,
    `<p>&copy; <span id="year"></span> ${htmlEscape(footerName)}. All rights reserved.</p>`
  );
  result = result.replace(
    /(<div class="site-footer__links">[\s\S]*?<a href=")[^"]*(" target="_blank" rel="noopener noreferrer" class="footer-link">GitHub<\/a>)/,
    `$1${htmlEscape(githubUrl)}$2`
  );
  result = result.replace(
    /(GitHub<\/a>[\s\S]*?<a href=")[^"]*(" target="_blank" rel="noopener noreferrer" class="footer-link">LinkedIn<\/a>)/,
    `$1${htmlEscape(linkedinUrl)}$2`
  );

  return result;
}

function updateAboutSection(content, html) {
  const paragraphs = Array.isArray(content.about?.paragraphs) && content.about.paragraphs.length
    ? content.about.paragraphs
    : [
        content.about?.p1 || 'I am a fourth-year Computer Science and Engineering undergraduate at Southeast University.',
        content.about?.p2 || '',
        content.about?.p3 || ''
      ].filter(Boolean);

  const aboutContent = `\n      ${paragraphs.map(p => `<p>${htmlEscape(p)}</p>`).join('\n      ')}\n    `;
  return replaceDivContents(html, 'about__content', aboutContent);
}

function updateEducationSection(content, html) {
  const educationList = content.education || [];
  const educationItems = educationList.map((edu) => {
    const detailsHtml = (edu.details || []).map(detail => `<li>${htmlEscape(detail)}</li>`).join('');
    return `
    <article class="education-card education-card--large reveal">
      <span class="education-card__badge">${htmlEscape(edu.badge || 'Education')}</span>
      <div class="education-card__header">
        <h3 class="education-card__degree">${htmlEscape(edu.degree || '')}</h3>
        <span class="education-card__dates">${htmlEscape(edu.dates || '')}</span>
      </div>
      <p class="education-card__school">${htmlEscape(edu.school || '')}</p>
      <ul class="education-card__list">
        ${detailsHtml}
      </ul>
    </article>`;
  }).join('');

  return replaceDivContents(html, 'education-timeline', educationItems);
}

function updateAchievementsSection(content, html) {
  const list = content.achievements;
  if (!Array.isArray(list)) return html;

  const items = list.map((ach, idx) => {
    const iconSvg = ACHIEVEMENT_ICONS[ach.icon] || ACHIEVEMENT_ICONS.star;
    return `
          <article class="achievement-card reveal reveal-delay-${Math.min(idx + 1, 3)}">
            <div class="achievement-card__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28">
                ${iconSvg}
              </svg>
            </div>
            <h3 class="achievement-card__title">${htmlEscape(ach.title || '')}</h3>
            <p class="achievement-card__desc">${htmlEscape(ach.description || '')}</p>
            <span class="achievement-card__year">${htmlEscape(ach.year || '')}</span>
          </article>`;
  }).join('');

  return replaceDivContents(html, 'achievements-grid', `${items}\n        `);
}

function updateSkillsSection(content, html) {
  const skillsList = content.skills || [];
  const skillsItems = skillsList.map((skillCat) => {
    const items = skillCat?.items ? String(skillCat.items).split(',').map(i => i.trim()).filter(Boolean) : [];
    return `
    <div class="skills-grid__item">
      <span class="skills-grid__category">${htmlEscape(capitalizeFirstLetter(skillCat?.category || 'Skills'))}</span>
      <div class="skills-grid__list">
        ${items.map(item => `<span class="skill-chip">${htmlEscape(item)}</span>`).join('')}
      </div>
    </div>`;
  }).join('');

  return replaceDivContents(html, 'skills-grid', skillsItems);
}

function updateCertificationsSection(content, html) {
  const certList = content.certifications || [];
  const certItems = certList.map((cert) => `
    <article class="cert-card reveal">
      <span class="cert-card__platform">${htmlEscape(cert.platform || '')}</span>
      <h3 class="cert-card__title">${htmlEscape(cert.title || '')}</h3>
      <p class="cert-card__desc">${htmlEscape(cert.description || '')}</p>
      <span class="cert-card__date">${htmlEscape(cert.date || '')}</span>
    </article>`).join('');

  return replaceDivContents(html, 'cert-grid', certItems);
}

function updateTestimonialsSection(content, html) {
  const testimonialList = content.testimonials || [];
  const testimonialItems = testimonialList.map((test, i) => {
    const imgSrc = test.image ? sanitizeUrl(test.image) : '';
    const imgHtml = imgSrc
      ? renderPicture(imgSrc, `<img class="testimonial-card__photo" src="${htmlEscape(imgSrc)}" alt="${htmlEscape(test.name || 'Testimonial author')}" width="72" height="72" loading="lazy" decoding="async">`)
      : '';
    return `
    <article class="testimonial-card reveal reveal-delay-${Math.min(i + 1, 3)}">
      ${imgHtml}
      <blockquote class="testimonial-card__quote">
        <p>&ldquo;${htmlEscape(test.quote || '')}&rdquo;</p>
      </blockquote>
      <cite class="testimonial-card__cite">
        <span class="testimonial-card__name">${htmlEscape(test.name || '')}</span>
        <span class="testimonial-card__role">${htmlEscape(test.role || '')}</span>
      </cite>
    </article>`;
  }).join('');

  return replaceDivContents(html, 'testimonials-scroll', testimonialItems);
}

function updateUniversityLifeSection(content, html) {
  const uni = content.university_life || {};
  const secCfg = content.sections?.university_life || {};
  const title = secCfg.title || 'University Life';
  const subtitle = secCfg.subtitle || 'Moments, contests, and campus memories at Southeast University';
  const layout = ['grid', 'masonry', 'spotlight'].includes(uni.layout) ? uni.layout : 'grid';
  const photos = Array.isArray(uni.photos) ? uni.photos : [];

  const categories = [];
  photos.forEach(p => {
    const cat = String(p.category || 'Campus').trim();
    if (cat && !categories.some(c => c.toLowerCase() === cat.toLowerCase())) {
      categories.push(cat);
    }
  });

  const filtersHtml = categories.length > 0
    ? `<button class="campus-filter-btn is-active" type="button" role="tab" aria-selected="true" data-filter="all">All (${photos.length})</button>` +
      categories.map(cat => `<button class="campus-filter-btn" type="button" role="tab" aria-selected="false" data-filter="${htmlEscape(cat)}">${htmlEscape(cat)}</button>`).join('')
    : '';

  const cardsHtml = photos.map((photo, idx) => {
    const imgSrc = sanitizeUrl(photo.image, './assets/images/university/seu-campus.svg');
    const webpOpt = findWebpVariant(imgSrc) || imgSrc;
    const pos = String(photo.position || '50% 50%').replace(/[^0-9a-zA-Z%., -]/g, '');
    const cat = String(photo.category || 'Campus').trim();
    const featuredClass = photo.featured ? ' campus-card--featured' : '';
    const campusImgHtml = renderPicture(
      imgSrc,
      `<img class="campus-card__img" src="${htmlEscape(imgSrc)}" alt="${htmlEscape(photo.title || 'University life photo')}" loading="lazy" decoding="async" style="object-position: ${htmlEscape(pos)};">`
    );
    return `
          <button class="campus-card${featuredClass} reveal reveal-delay-${Math.min((idx % 3) + 1, 3)}"
            type="button"
            data-category="${htmlEscape(cat)}"
            data-image="${htmlEscape(webpOpt)}"
            data-title="${htmlEscape(photo.title || '')}"
            data-date="${htmlEscape(photo.date || '')}"
            data-location="${htmlEscape(photo.location || '')}"
            data-caption="${htmlEscape(photo.caption || '')}">
            <span class="campus-card__media">
              ${campusImgHtml}
              <span class="campus-card__expand" aria-hidden="true">&#x2922;</span>
            </span>
            <span class="campus-card__body">
              <span class="campus-card__meta">
                <span class="campus-card__badge">${htmlEscape(cat)}</span>
                <span class="campus-card__date">${htmlEscape(photo.date || '')}</span>
              </span>
              <h3 class="campus-card__title">${htmlEscape(photo.title || '')}</h3>
              <p class="campus-card__caption">${htmlEscape(photo.caption || '')}</p>
              ${photo.location ? `<span class="campus-card__location">${htmlEscape(photo.location)}</span>` : ''}
            </span>
          </button>`;
  }).join('');

  return replaceSectionContents(html, 'university-life', `
      <div class="container">
        <header class="section__header reveal">
          <h2 class="section__title">${htmlEscape(title)}</h2>
          <p class="section__subtitle">${htmlEscape(subtitle)}</p>
        </header>
        <div class="campus-filters" role="tablist" aria-label="Filter university photos">${filtersHtml}</div>
        <div class="campus-grid campus-grid--${layout}">${cardsHtml}</div>
      </div>
    `);
}

function updateContactSection(content, html) {
  let result = html;
  const contactDesc = content.contact?.description || 'I am open to collaboration, internship opportunities, and questions about my work. Fill out the form or reach me directly.';
  const contactEmail = content.contact?.email || content.social?.email || 'abid.hasan.tng@gmail.com';
  const redirectUrl = sanitizeUrl(content.contact?.redirect_url, 'https://abidhasan27.me/#contact');
  const formEndpoint = sanitizeUrl(content.contact?.form_endpoint, 'https://formsubmit.co/abid.hasan.tng@gmail.com');

  result = replaceDivContents(result, 'contact-info', `
            <p>${htmlEscape(contactDesc)}</p>
            <p class="contact-info__email"><strong>Email:</strong> <a href="mailto:${htmlEscape(contactEmail)}">${htmlEscape(contactEmail)}</a></p>
          `);

  result = result.replace(
    /<input type="hidden" name="_next" value="[^"]*">/,
    `<input type="hidden" name="_next" value="${htmlEscape(redirectUrl)}">`
  );

  result = result.replace(
    /<form class="contact-form" id="contact-form" name="contact" method="POST" action="[^"]*" novalidate>/,
    `<form class="contact-form" id="contact-form" name="contact" method="POST" action="${htmlEscape(formEndpoint)}" novalidate>`
  );

  return result;
}

function updateProjectsOnMainPage(content, projects, html) {
  const secCfg = content.sections?.projects || {};
  const title = secCfg.title || 'Projects';
  const subtitle = secCfg.subtitle || 'Selected work and experiments';
  const projectsGrid = generateProjectsHTML(projects);

  return replaceSectionContents(html, 'projects', `
    <div class="container">
      <header class="section__header reveal">
        <h2 class="section__title">${htmlEscape(title)}</h2>
        <p class="section__subtitle">${htmlEscape(subtitle)}</p>
      </header>
      <div class="projects-grid">${projectsGrid}</div>
    </div>
  `);
}

function applySectionConfigs(content, html) {
  const defaults = {
    about: ['About', 'A little about who I am'],
    education: ['Education', 'Academic journey'],
    achievements: ['Achievements', 'Milestones and recognition'],
    certifications: ['Certifications', 'Online courses and credentials'],
    skills: ['Skills', 'Technologies I work with'],
    projects: ['Projects', 'Selected work and experiments'],
    university_life: ['University Life', 'Moments, contests, and campus memories at Southeast University'],
    testimonials: ['Testimonials', 'What people say about me'],
    contact: ['Contact', 'Send me a message']
  };
  const idMap = { university_life: 'university-life' };

  let result = html;
  for (const [key, [defTitle, defSub]] of Object.entries(defaults)) {
    const domId = idMap[key] || key;
    const cfg = content.sections?.[key] || {};
    result = updateSectionHeader(result, domId, cfg.title || defTitle, cfg.subtitle || defSub);
    result = setSectionVisibility(result, domId, cfg.enabled !== false);
  }
  return result;
}

function buildPortfolio() {
  console.log('Loading content files...');
  const siteContent = readYaml(path.join(BASE_DIR, 'content/site.yml'));
  const resumeContent = readYaml(path.join(BASE_DIR, 'content/resume.yml'));

  const projectsDir = path.join(BASE_DIR, 'content/projects');
  const projectFiles = fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir).filter(f => f.endsWith('.md')) : [];
  const projects = projectFiles.map(f => {
    const { data } = parseCmsFrontmatter(path.join(projectsDir, f));
    return {
      filename: f.replace('.md', ''),
      title: data.title || '',
      description: data.description || '',
      tech: data.tech || '',
      github_url: data.github_url || '',
      demo_url: data.demo_url || '',
      video_url: data.video_url || '',
      image: data.image || '',
      featured: Boolean(data.featured),
      order: Number(data.order) || 0
    };
  });
  projects.sort((a, b) => a.order - b.order);

  const blogDir = path.join(BASE_DIR, 'content/blog');
  const blogFiles = fs.existsSync(blogDir) ? fs.readdirSync(blogDir).filter(f => f.endsWith('.md')).sort() : [];
  const blogPosts = blogFiles.map(f => {
    const { data, body } = parseCmsFrontmatter(path.join(blogDir, f));
    return {
      filename: f.replace('.md', ''),
      title: data.title || '',
      date: data.date || new Date().toISOString().split('T')[0],
      badge: data.badge || 'Article',
      excerpt: data.excerpt || '',
      tags: data.tags ? String(data.tags).split(',').map(t => t.trim()).filter(Boolean) : [],
      cover: data.cover || '',
      body: body || ''
    };
  });
  blogPosts.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const indexPath = path.join(BASE_DIR, 'index.html');
  let finalIndex = fs.readFileSync(indexPath, 'utf8');
  finalIndex = updateHeroSection(siteContent, resumeContent, finalIndex);
  finalIndex = updateAboutSection(siteContent, finalIndex);
  finalIndex = updateEducationSection(siteContent, finalIndex);
  finalIndex = updateAchievementsSection(siteContent, finalIndex);
  finalIndex = updateSkillsSection(siteContent, finalIndex);
  finalIndex = updateCertificationsSection(siteContent, finalIndex);
  finalIndex = updateProjectsOnMainPage(siteContent, projects, finalIndex);
  finalIndex = updateUniversityLifeSection(siteContent, finalIndex);
  finalIndex = updateTestimonialsSection(siteContent, finalIndex);
  finalIndex = updateContactSection(siteContent, finalIndex);
  finalIndex = applySectionConfigs(siteContent, finalIndex);
  fs.writeFileSync(indexPath, finalIndex);

  const blogPostsDir = path.join(BASE_DIR, 'pages/blogs');
  if (!fs.existsSync(blogPostsDir)) {
    fs.mkdirSync(blogPostsDir, { recursive: true });
  }

  const blogIndexPath = path.join(blogPostsDir, 'index.html');
  let blogIndexContent = fs.readFileSync(blogIndexPath, 'utf8');
  const logoText = siteContent.logo_text || siteContent.hero_title || 'Abid Hasan';
  const footerName = siteContent.footer_name || siteContent.hero_title || 'Abid Hasan';
  const githubUrl = sanitizeUrl(siteContent.social?.github, 'https://github.com/hasan2733');
  const linkedinUrl = sanitizeUrl(siteContent.social?.linkedin, 'https://www.linkedin.com/in/abidhasan720');
  const resumeRel = toBlogRelPath(`./assets/${String(resumeContent?.filename || 'resume.pdf').replace(/^\/+/, '')}`, '../../assets/resume.pdf');
  const themeCss = buildThemeCss(siteContent.theme);
  const particlesFlag = siteContent.theme?.enable_particles === false ? 'false' : 'true';
  const spotlightFlag = siteContent.theme?.enable_spotlight === false ? 'false' : 'true';

  blogIndexContent = blogIndexContent
    .replace(/<style id="theme-vars">[\s\S]*?<\/style>/, `<style id="theme-vars">${themeCss}</style>`)
    .replace(/<body[^>]*>/, `<body data-particles="${particlesFlag}" data-spotlight="${spotlightFlag}">`)
    .replace(/<a class="nav__logo" href="\.\.\/\.\.\/">[\s\S]*?<\/a>/, `<a class="nav__logo" href="../../">${htmlEscape(logoText)}</a>`)
    .replace(/<a class="nav__link nav__link--cta" href="[^"]*"/, `<a class="nav__link nav__link--cta" href="${htmlEscape(resumeRel)}"`)
    .replace(/<p>&copy; <span id="year"><\/span> .*?\. All rights reserved\.<\/p>/, `<p>&copy; <span id="year"></span> ${htmlEscape(footerName)}. All rights reserved.</p>`);

  blogIndexContent = replaceSectionContents(blogIndexContent, 'blog-posts', `
    <div class="container">
      <header class="section__header reveal">
        <h2 class="section__title">Latest Articles</h2>
        <p class="section__subtitle">Recent posts and tutorials</p>
      </header>
      <div class="blog-grid">
        ${generateBlogCardsHTML(blogPosts)}
      </div>
    </div>
  `);
  fs.writeFileSync(blogIndexPath, blogIndexContent);

  const generatedFiles = new Set(['index.html']);
  blogPosts.forEach(post => {
    const fileName = `${post.filename}.html`;
    generatedFiles.add(fileName);
    const postPath = path.join(blogPostsDir, fileName);
    const tagsHtml = post.tags ? post.tags.map(tag => `<span class="blog-tag">${htmlEscape(tag)}</span>`).join('') : '';
    const coverHtml = post.cover ? `<img src="${htmlEscape(toBlogRelPath(post.cover, ''))}" alt="${htmlEscape(post.title)} cover" class="blog-post__cover">` : '';
    const blogPostHTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${htmlEscape(post.title)} - ${htmlEscape(logoText)} | Portfolio</title>
  <link rel="icon" href="../../assets/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=Source+Serif+4:ital,opsz,wght@0,8..60,500;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
  <noscript><link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=Source+Serif+4:ital,opsz,wght@0,8..60,500;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet"></noscript>
  <link rel="stylesheet" href="../../css/styles.css?v=7">
  <link rel="stylesheet" href="../../css/gradients.css">
  <link rel="stylesheet" href="../../css/animations.css?v=2">
  <link rel="stylesheet" href="../../css/futuristic.css?v=7">
  <link rel="stylesheet" href="../../css/blog.css?v=3">
  <style id="theme-vars">${themeCss}</style>
</head>
<body data-particles="${particlesFlag}" data-spotlight="${spotlightFlag}">
  <div class="bg-gradient" aria-hidden="true">
    <div class="bg-gradient__layer"></div>
    <div class="bg-gradient__layer bg-gradient__layer--secondary"></div>
    <div class="gradient-orb gradient-orb--1"></div>
    <div class="gradient-orb gradient-orb--2"></div>
    <div class="gradient-orb gradient-orb--3"></div>
  </div>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header" id="top">
    <nav class="nav container" aria-label="Main navigation">
      <a class="nav__logo" href="../../">${htmlEscape(logoText)}</a>
      <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-menu" aria-label="Open menu">
        <span class="nav__toggle-bar"></span>
        <span class="nav__toggle-bar"></span>
        <span class="nav__toggle-bar"></span>
      </button>
      <ul class="nav__menu" id="nav-menu">
        <li><a class="nav__link" href="../../#hero">Home</a></li>
        <li><a class="nav__link" href="../../#about">About</a></li>
        <li><a class="nav__link" href="../../#education">Education</a></li>
        <li><a class="nav__link" href="../../#achievements">Awards</a></li>
        <li><a class="nav__link" href="../../#certifications">Certs</a></li>
        <li><a class="nav__link" href="../../#skills">Skills</a></li>
        <li><a class="nav__link" href="../../#projects">Projects</a></li>
        <li><a class="nav__link" href="../../#university-life">Campus</a></li>
        <li><a class="nav__link is-active" href="./index.html">Blog</a></li>
        <li><a class="nav__link" href="../../#testimonials">Reviews</a></li>
        <li><a class="nav__link" href="../../#contact">Contact</a></li>
        <li><a class="nav__link nav__link--cta" href="${htmlEscape(resumeRel)}" target="_blank" rel="noopener noreferrer">Resume</a></li>
      </ul>
    </nav>
  </header>
  <main id="main">
    <section class="section">
      <div class="container">
        <article class="blog-post">
          <header class="blog-post__header">
            <h1 class="blog-post__title">${htmlEscape(post.title)}</h1>
            <div class="blog-post__meta">
              <span class="blog-post__date">${htmlEscape(post.date)}</span>
              <span class="blog-post__badge">${htmlEscape(post.badge)}</span>
            </div>
          </header>
          ${coverHtml}
          <div class="blog-post__content">
            ${post.body ? renderMarkdown(post.body) : '<p>Content will be added via CMS.</p>'}
          </div>
          <footer class="blog-post__footer">
            <div class="blog-post__tags">
              ${tagsHtml}
            </div>
            <a href="./index.html" class="blog-post__back">← Back to Blog</a>
          </footer>
        </article>
      </div>
    </section>
  </main>
  <footer class="site-footer">
    <div class="container site-footer__inner">
      <p>&copy; <span id="year"></span> ${htmlEscape(footerName)}. All rights reserved.</p>
      <div class="site-footer__links">
        <a href="../../#hero" class="footer-link">Back to top</a>
        <a href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">GitHub</a>
        <a href="${htmlEscape(linkedinUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">LinkedIn</a>
      </div>
    </div>
  </footer>
  <script defer src="../../js/main.js"></script>
  <script defer src="../../js/animations.js?v=7"></script>
  <script defer src="../../js/particles.js?v=6"></script>
</body>
</html>`;

    fs.writeFileSync(postPath, blogPostHTML);
  });

  // Remove orphaned generated blog HTML files when posts are deleted
  fs.readdirSync(blogPostsDir)
    .filter(f => f.endsWith('.html') && !generatedFiles.has(f))
    .forEach(stale => fs.unlinkSync(path.join(blogPostsDir, stale)));

  const campusCount = Array.isArray(siteContent.university_life?.photos)
    ? siteContent.university_life.photos.length
    : 0;
  const achievementCount = Array.isArray(siteContent.achievements)
    ? siteContent.achievements.length
    : 0;

  const summary = {
    timestamp: new Date().toISOString(),
    projectCount: projects.length,
    blogPostCount: blogPosts.length,
    campusPhotoCount: campusCount,
    achievementCount,
    resumeFilename: resumeContent?.filename
  };

  fs.writeFileSync(
    path.join(BASE_DIR, 'content/build-summary.json'),
    JSON.stringify(summary, null, 2)
  );

  console.log('Build completed successfully!');
  console.log(`- Updated index.html (${projects.length} projects, ${campusCount} campus photos, ${achievementCount} achievements)`);
  console.log(`- Updated blog index and generated ${blogPosts.length} blog posts`);
  console.log('- Summary: content/build-summary.json');

  return summary;
}

if (require.main === module) {
  buildPortfolio();
}

module.exports = { buildPortfolio, parseCmsFrontmatter };
