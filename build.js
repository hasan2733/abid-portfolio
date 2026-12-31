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

function normalizeSiteUrl(raw) {
  const clean = String(raw || 'https://abidhasan27.me').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(clean) ? clean : 'https://abidhasan27.me';
}

function toAbsoluteUrl(urlOrPath, siteUrl) {
  const val = String(urlOrPath || '').trim();
  if (!val) return `${siteUrl}/`;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('./')) return `${siteUrl}/${val.slice(2)}`;
  if (val.startsWith('/')) return `${siteUrl}${val}`;
  return `${siteUrl}/${val}`;
}

function resolveSocialProfiles(content) {
  const social = content?.social || {};
  const githubUrl = sanitizeUrl(social.github, 'https://github.com/hasan2733');
  const linkedinUrl = sanitizeUrl(social.linkedin, 'https://www.linkedin.com/in/abidhasan720');
  const icpcRaw = social.icpc === undefined ? 'https://icpc.global/ICPCID/FPYY32E6NOGV' : social.icpc;
  const icpcUrl = icpcRaw ? sanitizeUrl(icpcRaw, '') : '';
  const icpcIdMatch = icpcUrl.match(/\/ICPCID\/([A-Za-z0-9_-]+)/i);
  const icpcId = icpcIdMatch ? icpcIdMatch[1] : '';
  const emailAddr = social.email || content?.contact?.email || 'abid.hasan.tng@gmail.com';
  return { githubUrl, linkedinUrl, icpcUrl, icpcId, emailAddr };
}

function renderHeroSocialLinks({ githubUrl, linkedinUrl, icpcUrl, icpcId, emailAddr }) {
  const icpcLabel = icpcId ? `ICPC Global Profile (${icpcId})` : 'ICPC Global Profile';
  const icpcLink = icpcUrl
    ? `
                <a href="${htmlEscape(icpcUrl)}" class="social-link social-link--icpc" target="_blank" rel="noopener noreferrer"
                  title="${htmlEscape(icpcLabel)}" aria-label="${htmlEscape(icpcLabel)}">
                  <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
                    <path fill="currentColor" d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z" />
                  </svg>
                </a>`
    : '';
  return `<div class="hero__social">
                <a href="${htmlEscape(githubUrl)}" class="social-link" target="_blank" rel="noopener noreferrer"
                  title="GitHub (@hasan2733)" aria-label="GitHub profile">
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <path fill="currentColor"
                      d="M12 2C6.477 2 2 6.484 2 12.021c0 4.428 2.865 8.166 6.839 9.492.5.092.682-.217.682-.483 0-.237-.009-.868-.014-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.021C22 6.484 17.522 2 12 2z" />
                  </svg>
                </a>
                <a href="${htmlEscape(linkedinUrl)}" class="social-link" target="_blank" rel="noopener noreferrer"
                  title="LinkedIn (Abid Hasan)" aria-label="LinkedIn profile">
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <path fill="currentColor"
                      d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                  </svg>
                </a>${icpcLink}
                <a href="mailto:${htmlEscape(emailAddr)}" class="social-link" title="Send email" aria-label="Send email">
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <path fill="currentColor"
                      d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
                  </svg>
                </a>
              </div>`;
}

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSeoMetaHtml({
  title,
  description,
  canonicalUrl,
  ogType = 'website',
  imageUrl,
  imageAlt = 'Abid Hasan portrait',
  authorName = 'Abid Hasan',
  siteName = 'Abid Hasan Portfolio',
  publishedTime = ''
}) {
  const profileMeta = ogType === 'profile'
    ? `\n  <meta property="profile:first_name" content="Abid">\n  <meta property="profile:last_name" content="Hasan">`
    : '';
  const articleMeta = ogType === 'article' && publishedTime
    ? `\n  <meta property="article:published_time" content="${htmlEscape(publishedTime)}">\n  <meta property="article:author" content="${htmlEscape(authorName)}">`
    : '';
  return `<title>${htmlEscape(title)}</title>
  <meta name="description" content="${htmlEscape(description)}">
  <meta name="author" content="${htmlEscape(authorName)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${htmlEscape(canonicalUrl)}">
  <meta property="og:type" content="${htmlEscape(ogType)}">
  <meta property="og:site_name" content="${htmlEscape(siteName)}">
  <meta property="og:title" content="${htmlEscape(title)}">
  <meta property="og:description" content="${htmlEscape(description)}">
  <meta property="og:url" content="${htmlEscape(canonicalUrl)}">
  <meta property="og:image" content="${htmlEscape(imageUrl)}">
  <meta property="og:image:alt" content="${htmlEscape(imageAlt)}">
  <meta property="og:locale" content="en_US">
  <meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff">
  <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0d1526">${profileMeta}${articleMeta}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${htmlEscape(title)}">
  <meta name="twitter:description" content="${htmlEscape(description)}">
  <meta name="twitter:image" content="${htmlEscape(imageUrl)}">`;
}

function buildPersonEntity(content, siteUrl) {
  const name = content.hero_title || 'Abid Hasan';
  const { githubUrl, linkedinUrl, icpcUrl, icpcId } = resolveSocialProfiles(content);
  const profileImgRaw = sanitizeUrl(content.profile_image, './assets/images/profile-placeholder.jpg');
  const profileImg = toAbsoluteUrl(profileImgRaw.includes('cutout') ? './assets/images/profile-placeholder.jpg' : profileImgRaw, siteUrl);
  const sameAs = [githubUrl, linkedinUrl, icpcUrl, 'https://learnwithabid.tech/'].filter(u => u && u !== '#');
  const skillNames = (Array.isArray(content.skills) ? content.skills : [])
    .flatMap(s => String(s?.items || '').split(',').map(i => i.trim()).filter(Boolean));
  const knowsAbout = Array.from(new Set([
    'Artificial Intelligence',
    'Machine Learning',
    'Deep Learning',
    'Software Development',
    'Competitive Programming',
    'ICPC',
    'Open Source Software',
    ...skillNames
  ])).slice(0, 22);

  return {
    '@type': 'Person',
    '@id': `${siteUrl}/#person`,
    name,
    url: `${siteUrl}/`,
    image: profileImg,
    jobTitle: content.hero_role || 'Computer Science Student & AI/ML Software Developer',
    description: content.site_description || 'Computer Science and Engineering student at Southeast University, Bangladesh.',
    identifier: icpcUrl && icpcId ? {
      '@type': 'PropertyValue',
      propertyID: 'ICPCID',
      name: 'ICPC Global ID',
      value: icpcId,
      url: icpcUrl
    } : undefined,
    affiliation: {
      '@type': 'CollegeOrUniversity',
      name: 'Southeast University',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Dhaka',
        addressCountry: 'BD'
      }
    },
    homeLocation: {
      '@type': 'Country',
      name: 'Bangladesh'
    },
    knowsAbout,
    sameAs
  };
}

function buildHomeJsonLd(content, siteUrl) {
  const title = content.site_title || 'Abid Hasan — CSE Student & AI/ML Developer, Bangladesh';
  const person = buildPersonEntity(content, siteUrl);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: `${content.hero_title || 'Abid Hasan'} Portfolio`,
        publisher: { '@id': `${siteUrl}/#person` }
      },
      {
        '@type': 'ProfilePage',
        '@id': `${siteUrl}/#profilepage`,
        url: `${siteUrl}/`,
        name: title,
        isPartOf: { '@id': `${siteUrl}/#website` },
        mainEntity: { '@id': `${siteUrl}/#person` }
      },
      person
    ]
  };
}

function replaceSeoMetaAndSchema(html, metaHtml, schemaObj) {
  const jsonLd = JSON.stringify(schemaObj, null, 2).replace(/</g, '\\u003c');
  return html
    .replace(/<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/, `<!-- SEO_META_START -->\n  ${metaHtml}\n  <!-- SEO_META_END -->`)
    .replace(/<script type="application\/ld\+json" id="structured-data">[\s\S]*?<\/script>/, `<script type="application/ld+json" id="structured-data">\n${jsonLd}\n  </script>`);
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
  const diskRel = webpRel.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '').replace(/^\//, '');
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
  const renderer = new marked.Renderer();
  renderer.heading = function ({ tokens, depth }) {
    const level = Math.min(6, depth + 1);
    return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
  };
  return marked.parse(body, {
    renderer,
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
    const detailHref = `./pages/projects/${htmlEscape(project.filename)}.html`;
    const category = project.category || 'Software';
    const repoSlug = (String(project.github_url || '').match(/github\.com\/([^/]+\/[^/#?]+)/) || [])[1] || '';
    const starBadge = project.stars > 0
      ? `<span class="project-card__star-badge" data-repo-stars="${htmlEscape(repoSlug.toLowerCase())}" aria-label="${project.stars} GitHub star${project.stars === 1 ? '' : 's'}">&#9733; ${project.stars}</span>`
      : '';
    const imgAlt = imageSrc.endsWith('.svg') ? `${project.title} project illustration` : `${project.title} software project screenshot`;
    const demoUrl = sanitizeUrl(project.demo_url);
    const demoLabel = /\.apk($|\?)/i.test(demoUrl) ? 'Download APK' : (/\/releases\//.test(demoUrl) ? 'Release' : 'Live site');
    const imgHtml = renderPicture(
      imageSrc,
      `<img class="project-card__img" src="${htmlEscape(imageSrc)}" alt="${htmlEscape(imgAlt)}" width="640" height="380" loading="eager" fetchpriority="low" decoding="async">`
    );
    return `
    <article class="project-card project-card--has-bg reveal reveal-delay-${Math.min((index % 4) + 1, 4)}" data-category="${htmlEscape(category)}">
      <div class="project-card__media">
        ${starBadge}
        ${imgHtml}
      </div>
      <div class="project-card__body">
        <h3 class="project-card__title"><a href="${detailHref}">${htmlEscape(project.title)}</a></h3>
        <p class="project-card__desc">${htmlEscape(project.description)}</p>
        <ul class="chip-list chip-list--sm">
          ${techList.map(tech => `<li class="chip">${htmlEscape(capitalizeFirstLetter(tech))}</li>`).join('')}
        </ul>
        <div class="project-card__links">
          <a href="${detailHref}" class="project-link">${htmlEscape(project.title)} details</a>
          ${hasGithub ? `<a href="${htmlEscape(sanitizeUrl(project.github_url))}" class="project-link" target="_blank" rel="noopener noreferrer" aria-label="View ${htmlEscape(project.title)} source code on GitHub">GitHub repo</a>` : ''}
          ${hasDemo ? `<a href="${htmlEscape(demoUrl)}" class="project-link" target="_blank" rel="noopener noreferrer" aria-label="Open ${htmlEscape(project.title)} ${demoLabel.toLowerCase()}">${demoLabel}</a>` : ''}
          ${hasVideo ? `<a href="${htmlEscape(sanitizeUrl(project.video_url))}" class="project-link" target="_blank" rel="noopener noreferrer" aria-label="Watch ${htmlEscape(project.title)} demo video">Demo video</a>` : ''}
        </div>
      </div>
    </article>`;
  }).join('');
}

function generateProjectFiltersHTML(projects) {
  const categories = [];
  projects.forEach(p => {
    const cat = String(p.category || '').trim();
    if (cat && !categories.some(c => c.toLowerCase() === cat.toLowerCase())) {
      categories.push(cat);
    }
  });
  if (!categories.length) return '';
  return `<div class="filter-pills project-filters" role="tablist" aria-label="Filter projects by category">
    <button class="filter-pill is-active" type="button" role="tab" aria-selected="true" data-filter="all">All (${projects.length})</button>
    ${categories.map(c => `<button class="filter-pill" type="button" role="tab" aria-selected="false" data-filter="${htmlEscape(c)}">${htmlEscape(c)}</button>`).join('')}
  </div>`;
}

function formatCompactStars(n) {
  const num = Number(n) || 0;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
}

function heatmapLevel(count) {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  if (count <= 10) return 3;
  return 4;
}

function generateGitHubDashboardHTML(ghData, content) {
  const stats = ghData?.stats || {};
  const yearlyContrib = stats.yearlyContributions ?? 0;
  const yearlyCommits = stats.yearlyCommits ?? 0;
  const yearlyPRs = stats.yearlyPullRequests ?? 0;
  const yearlyIssues = stats.yearlyIssues ?? 0;
  const yearlyReviews = stats.yearlyReviews ?? 0;
  const externalMerged = stats.externalMergedPRs ?? 0;
  const externalRepos = stats.externalReposCount ?? (Array.isArray(content.open_source) ? content.open_source.length : 0);
  const totalMergedAll = stats.totalMergedPRsAll ?? externalMerged;
  const totalStars = stats.totalStars ?? 0;
  const totalForks = stats.totalForks ?? 0;
  const publicRepos = stats.publicRepos ?? 0;
  const ownedRepos = stats.ownedRepos ?? 0;
  const forkedRepos = stats.forkedRepos ?? 0;
  const followers = stats.followers ?? 0;
  const githubUrl = sanitizeUrl(content.social?.github, 'https://github.com/hasan2733');

  const weeks = Array.isArray(ghData?.calendarWeeks) ? ghData.calendarWeeks : [];
  const heatmapWeeksHtml = weeks.map(week => `
    <div class="gh-heatmap-week">
      ${week.map(day => {
        const tip = `${day.date}: ${day.count} contribution${day.count === 1 ? '' : 's'}`;
        return `<span class="gh-heatmap-day" tabindex="0" data-level="${heatmapLevel(day.count)}" data-tip="${htmlEscape(tip)}" title="${htmlEscape(tip)}" aria-label="${htmlEscape(tip)}"></span>`;
      }).join('')}
    </div>`).join('');

  const breakdownSum = Math.max(1, yearlyCommits + yearlyIssues + yearlyPRs + yearlyReviews);
  const pctCommits = ((yearlyCommits / breakdownSum) * 100).toFixed(1);
  const pctIssues = ((yearlyIssues / breakdownSum) * 100).toFixed(1);
  const pctPRs = ((yearlyPRs / breakdownSum) * 100).toFixed(1);
  const pctReviews = ((yearlyReviews / breakdownSum) * 100).toFixed(1);

  const langsHtml = (Array.isArray(ghData?.topLanguages) ? ghData.topLanguages : [])
    .map(l => `<span class="gh-lang-pill">${htmlEscape(l.name)} (${l.repos})</span>`)
    .join('');

  const mergedActivityItems = (Array.isArray(ghData?.recentMergedPRs) ? [...ghData.recentMergedPRs].sort((a, b) => String(b.closed_at).localeCompare(String(a.closed_at))).slice(0, 5) : []).map(pr => `
    <li class="gh-activity-item">
      <div class="gh-activity-item__main">
        Merged <a href="${htmlEscape(sanitizeUrl(pr.url))}" target="_blank" rel="noopener noreferrer">#${pr.number} in ${htmlEscape(pr.repo)}</a>
        <span class="gh-activity-item__detail"> — ${htmlEscape(pr.title)}</span>
      </div>
      <time class="gh-activity-item__time" datetime="${htmlEscape((pr.closed_at || '').slice(0, 10))}">${htmlEscape((pr.closed_at || '').slice(0, 10))}</time>
    </li>`).join('');

  return `
    <div class="gh-stats-grid reveal">
      <div class="gh-stat-card">
        <span class="gh-stat-card__value" data-gh-stat="contributions">${yearlyContrib}</span>
        <span class="gh-stat-card__label">Contributions (1Y)</span>
        <span class="gh-stat-card__sub">${yearlyCommits} commits · ${yearlyPRs} PRs · ${yearlyIssues} issues</span>
      </div>
      <div class="gh-stat-card">
        <span class="gh-stat-card__value" data-gh-stat="merged">${externalMerged}</span>
        <span class="gh-stat-card__label">Merged OSS PRs</span>
        <span class="gh-stat-card__sub">${externalRepos} external repos · ${totalMergedAll} total merged</span>
      </div>
      <div class="gh-stat-card">
        <span class="gh-stat-card__value" data-gh-stat="stars">${totalStars}</span>
        <span class="gh-stat-card__label">GitHub Stars</span>
        <span class="gh-stat-card__sub">Across public repos · ${totalForks} forks</span>
      </div>
      <div class="gh-stat-card">
        <span class="gh-stat-card__value" data-gh-stat="repos">${publicRepos}</span>
        <span class="gh-stat-card__label">Public Repositories</span>
        <span class="gh-stat-card__sub">${ownedRepos} original · ${forkedRepos} OSS forks</span>
      </div>
      <div class="gh-stat-card">
        <span class="gh-stat-card__value">${externalRepos}</span>
        <span class="gh-stat-card__label">OSS Projects Merged</span>
        <span class="gh-stat-card__sub">Includes Ant Design &amp; Home Assistant</span>
      </div>
      <div class="gh-stat-card">
        <span class="gh-stat-card__value" data-gh-stat="followers">${followers}</span>
        <span class="gh-stat-card__label">GitHub Followers</span>
        <span class="gh-stat-card__sub">@hasan2733 · Since Jan 2024</span>
      </div>
    </div>

    <div class="gh-dashboard-grid reveal">
      <div class="gh-panel">
        <div class="gh-panel__header">
          <h3 class="gh-panel__title">${yearlyContrib} contributions in the last year</h3>
          <a class="gh-panel__link" href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer">View @hasan2733 on GitHub &rarr;</a>
        </div>
        <div class="gh-heatmap-scroll">
          <div class="gh-heatmap" role="img" aria-label="GitHub 52-week contribution activity calendar">${heatmapWeeksHtml}</div>
        </div>
        <div class="gh-heatmap-footer">
          <span id="gh-heatmap-status">Hover or tap any square to inspect daily contributions</span>
          <span class="gh-heatmap-legend">Less
            <span class="gh-heatmap-day" data-level="0" aria-hidden="true"></span>
            <span class="gh-heatmap-day" data-level="1" aria-hidden="true"></span>
            <span class="gh-heatmap-day" data-level="2" aria-hidden="true"></span>
            <span class="gh-heatmap-day" data-level="3" aria-hidden="true"></span>
            <span class="gh-heatmap-day" data-level="4" aria-hidden="true"></span>
          More</span>
        </div>
        <div style="margin-top:1.15rem;">
          <div class="gh-contrib-bar" aria-hidden="true">
            <span class="gh-contrib-seg--commits" style="width:${pctCommits}%"></span>
            <span class="gh-contrib-seg--issues" style="width:${pctIssues}%"></span>
            <span class="gh-contrib-seg--prs" style="width:${pctPRs}%"></span>
            <span class="gh-contrib-seg--reviews" style="width:${pctReviews}%"></span>
          </div>
          <div class="gh-contrib-meta">
            <span><i class="gh-contrib-dot" style="background:#2563eb;"></i>Commits: ${yearlyCommits}</span>
            <span><i class="gh-contrib-dot" style="background:#0ea5e9;"></i>Issues: ${yearlyIssues}</span>
            <span><i class="gh-contrib-dot" style="background:#10b981;"></i>Pull Requests: ${yearlyPRs}</span>
            <span><i class="gh-contrib-dot" style="background:#8b5cf6;"></i>Code Reviews: ${yearlyReviews}</span>
          </div>
          <div class="gh-lang-pills">${langsHtml}</div>
        </div>
      </div>

      <div class="gh-panel">
        <div class="gh-panel__header">
          <h3 class="gh-panel__title">Recent GitHub &amp; Merged Activity</h3>
          <a class="gh-panel__link" href="https://github.com/pulls?q=is%3Apr+author%3Ahasan2733+is%3Amerged" target="_blank" rel="noopener noreferrer">All merged PRs &rarr;</a>
        </div>
        <ul class="gh-activity-list" id="gh-activity-feed">
          ${mergedActivityItems}
        </ul>
      </div>
    </div>
  `;
}


// Merge curated open-source cards (content/site.yml) with auto-synced repo
// data (content/github-data.json -> ossRepos, written by scripts/sync-github.js).
// Counts, stars and latest PR always come from the API sync; curated
// summary/category are kept, and brand-new repos appear automatically.
function mergeOpenSourceList(content, ghData) {
  const curated = Array.isArray(content.open_source) ? content.open_source : [];
  const auto = Array.isArray(ghData?.ossRepos) ? ghData.ossRepos : [];
  const autoByRepo = new Map(auto.map(r => [String(r.project || '').toLowerCase(), r]));
  const seen = new Set();
  const merged = curated.map(item => {
    const key = String(item.project || '').toLowerCase();
    seen.add(key);
    const a = autoByRepo.get(key);
    if (!a) return item;
    return {
      ...item,
      merged_count: a.merged_count ?? item.merged_count,
      repo_stars: a.repo_stars ?? item.repo_stars,
      pr_url: a.pr_url || item.pr_url,
      repo_url: a.repo_url || item.repo_url
    };
  });
  auto.forEach(a => {
    const key = String(a.project || '').toLowerCase();
    if (!key || seen.has(key)) return;
    merged.push({
      project: a.project,
      category: (a.language ? a.language + ' · ' : '') + 'Open Source',
      filter: 'Open Source',
      merged_count: a.merged_count || 1,
      repo_stars: a.repo_stars || 0,
      summary: a.latest_title ? 'Latest merged PR: ' + a.latest_title : 'Merged pull request contribution.',
      pr_url: a.pr_url,
      repo_url: a.repo_url
    });
  });
  return merged;
}

function generateOpenSourceFiltersHTML(list) {
  const filters = [];
  list.forEach(item => {
    const f = String(item.filter || item.category || '').trim();
    if (f && !filters.some(x => x.toLowerCase() === f.toLowerCase())) {
      filters.push(f);
    }
  });
  if (!filters.length) return '';
  return `<div class="filter-pills oss-filters" role="tablist" aria-label="Filter open source contributions">
    <button class="filter-pill is-active" type="button" role="tab" aria-selected="true" data-filter="all">All Repos (${list.length})</button>
    ${filters.map(f => `<button class="filter-pill" type="button" role="tab" aria-selected="false" data-filter="${htmlEscape(f)}">${htmlEscape(f)}</button>`).join('')}
  </div>`;
}

function generateOpenSourceHTML(list) {
  if (!Array.isArray(list) || list.length === 0) return '';
  return list.map((item, index) => {
    const repoName = item.project || 'Open Source Project';
    const repoUrl = sanitizeUrl(item.repo_url, 'https://github.com/hasan2733');
    const prUrl = sanitizeUrl(item.pr_url, repoUrl);
    const filterCat = item.filter || item.category || 'Open Source';
    const mergedCount = Number(item.merged_count) || 1;
    const mergedLabel = `${mergedCount} merged PR${mergedCount === 1 ? '' : 's'}`;
    const starPill = Number(item.repo_stars) > 0
      ? `<span class="opensource-card__stars-pill" title="${item.repo_stars} GitHub stars on upstream repository">&#9733; ${formatCompactStars(item.repo_stars)}</span>`
      : '';
    return `
        <article class="opensource-card reveal reveal-delay-${Math.min((index % 3) + 1, 3)}" data-category="${htmlEscape(filterCat)}" data-repo="${htmlEscape(repoName)}">
          <div class="opensource-card__meta-row">
            <span class="opensource-card__badge">${htmlEscape(item.category || 'Open Source')}</span>
            <div class="opensource-card__pills">
              <span class="opensource-card__merged-pill">${htmlEscape(mergedLabel)}</span>
              ${starPill}
            </div>
          </div>
          <h3 class="opensource-card__title">${htmlEscape(repoName)}</h3>
          <p class="opensource-card__desc">${htmlEscape(item.summary || '')}</p>
          <div class="opensource-card__links">
            <a href="${htmlEscape(prUrl)}" target="_blank" rel="noopener noreferrer" aria-label="View merged pull request in ${htmlEscape(repoName)}">Merged PR on GitHub</a>
            <a href="${htmlEscape(repoUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${htmlEscape(repoName)} GitHub repository">Repository</a>
          </div>
        </article>`;
  }).join('');
}

function generateBlogCardsHTML(blogPosts) {
  return blogPosts.map((post, index) => {
    const tags = post.tags ? post.tags.slice(0, 3).map(tag => `<span class="blog-tag">${htmlEscape(tag)}</span>`).join('') : '';
    const shortDate = String(post.date).split('-').slice(1).join('/');
    return `
    <article class="blog-card reveal reveal-delay-${Math.min(index + 1, 3)}">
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

function updateHeroSection(content, resumeContent, html, siteUrl) {
  let result = html;
  const logoText = content.logo_text || content.hero_title || 'Abid Hasan';
  const footerName = content.footer_name || content.hero_title || 'Abid Hasan';
  const resumeFile = `./assets/${String(resumeContent?.filename || 'resume.pdf').replace(/^\/+/, '')}`;
  const resumeLabel = resumeContent?.display_text || 'View Resume';
  const resumeDownload = resumeContent?.download_filename || 'Abid-Hasan-Resume.pdf';

  const socialProfiles = resolveSocialProfiles(content);
  const { githubUrl, linkedinUrl, icpcUrl } = socialProfiles;
  const profileImage = sanitizeUrl(content.profile_image, './assets/images/profile-placeholder.jpg');
  const profileAlt = content.profile_image_alt || `${logoText} — portrait`;
  const siteTitle = content.site_title || `${logoText} — CSE Student & AI/ML Developer, Bangladesh`;
  const siteDesc = content.site_description || 'Portfolio of Abid Hasan, Computer Science and Engineering student at Southeast University, Bangladesh.';

  result = replaceSeoMetaAndSchema(
    result,
    buildSeoMetaHtml({
      title: siteTitle,
      description: siteDesc,
      canonicalUrl: `${siteUrl}/`,
      ogType: 'profile',
      imageUrl: toAbsoluteUrl(profileImage.includes('cutout') ? './assets/images/profile-placeholder.jpg' : profileImage, siteUrl),
      imageAlt: profileAlt,
      authorName: logoText,
      siteName: `${logoText} Portfolio`
    }),
    buildHomeJsonLd(content, siteUrl)
  );
  result = result.replace(
    /<style id="theme-vars">[\s\S]*?<\/style>/,
    `<style id="theme-vars">${buildThemeCss(content.theme)}</style>`
  );
  result = result.replace(
    /href="\.\/css\/styles\.css\?v=\d+"/,
    'href="./css/styles.css?v=32"'
  );
  result = result.replace(/css\/theme\.css\?v=\d+/, 'css/theme.css?v=13');
  result = result.replace(/css\/animations\.css\?v=\d+/, 'css/animations.css?v=3');
  result = result.replace(/css\/futuristic\.css\?v=\d+/, 'css/futuristic.css?v=12');
  result = result.replace(/js\/theme\.js\?v=\d+/, 'js/theme.js?v=5');
  result = result.replace(/js\/animations\.js\?v=\d+/, 'js/animations.js?v=14');
  result = result.replace(/js\/main\.js(\?v=\d+)?/, 'js/main.js?v=1');
  result = result.replace(/js\/particles\.js\?v=\d+/, 'js/particles.js?v=8');
  result = result.replace(/js\/gallery\.js\?v=\d+/, 'js/gallery.js?v=12');
  result = result.replace(/js\/testimonials\.js\?v=\d+/, 'js/testimonials.js?v=7');
  result = result.replace(/js\/contact\.js(\?v=\d+)?/, 'js/contact.js?v=2');
  result = result.replace(/js\/mouse-fx\.js\?v=\d+/, 'js/mouse-fx.js?v=6');
  if (!result.includes('css/theme.css')) {
    result = result.replace(
      /(<link rel="stylesheet" href="\.\/css\/futuristic\.css[^>]*>)/,
      '$1\n  <link rel="stylesheet" href="./css/theme.css?v=12">'
    );
  }
  if (!result.includes("abid-theme")) {
    result = result.replace(/<head>/, '<head>\n  <script>(function(){try{var t=localStorage.getItem("abid-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>');
  }
  if (!result.includes('class="theme-toggle"')) {
    result = result.replace('<button class="nav__toggle"', '<button class="theme-toggle" type="button" aria-pressed="false" aria-label="Switch to night mode" title="Night mode"><span class="theme-toggle__icon" aria-hidden="true">🌙</span></button>\n      <button class="nav__toggle"');
  }
  if (!result.includes('js/theme.js')) {
    result = result.replace(
      /(<script defer src="\.\/js\/main\.js[^"]*"><\/script>)/,
      '<script defer src="./js/theme.js?v=5"></script>\n  $1'
    );
  }

  const theme = content.theme || {};
  const defaultView = theme.portrait_default_view === 'cartoon' ? 'cartoon' : 'real';
  const autoMorph = theme.portrait_auto_morph === true ? 'true' : 'false';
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
    `<p class="hero__eyebrow"><span class="hero__eyebrow-dot" aria-hidden="true"></span>${htmlEscape(content.hero_eyebrow || 'CSE Student · Southeast University, Bangladesh')}</p>`
  );
  const roleText = content.hero_role || 'Computer Science Student at Southeast University · AI/ML & Open-Source Contributor';
  result = result.replace(
    /<h1 class="hero__title">[\s\S]*?<\/h1>/,
    `<h1 class="hero__title"><span class="hero__title-text">${htmlEscape(content.hero_title || 'Abid Hasan')}</span><span class="visually-hidden"> — </span><span class="hero__role hero__title-sub" data-role-text="${htmlEscape(roleText)}">${htmlEscape(roleText)}</span></h1>`
  );
  const taglineText = content.hero_tagline || 'Computer Science and Engineering (CSE) student in Bangladesh focusing on AI/ML, Deep Learning, full-stack software development, and open-source contribution.';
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
                <a class="btn btn--outline" href="#projects">View Projects</a>
              </div>`
  );

  result = result.replace(
    /<div class="hero__social">[\s\S]*?<\/div>/,
    renderHeroSocialLinks(socialProfiles)
  );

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
    `<link rel="preload" as="image" id="hero-preload" href="${htmlEscape(preloadHref)}"${preloadHref.endsWith('.webp') ? ' type="image/webp"' : ''} fetchpriority="high">`
  );

  result = result.replace(
    /<div class="hero__photo-wrap" data-photo-interactive[^>]*>/,
    `<div class="hero__photo-wrap" data-photo-interactive data-portrait-view="${htmlEscape(defaultView)}" data-mood-unlocked="${defaultView === 'cartoon' ? 'true' : 'false'}" data-avatar-mood="${htmlEscape(defaultMood)}" data-click-motion="${htmlEscape(defaultMode)}"\n              data-mood-happy="${htmlEscape(moodHappy)}"\n              data-mood-focused="${htmlEscape(moodFocused)}"\n              data-mood-curious="${htmlEscape(moodCurious)}"\n              data-mood-cool="${htmlEscape(moodCool)}">`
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
    /<div class="hero__stage-cue"[\s\S]*?<\/div>/g,
    ''
  );
  result = result.replace(
    /<button class="hero__photo-frame"[\s\S]*?<\/button>/,
    `<button class="hero__photo-frame" type="button" title="Click to switch between Real Photo &amp; Interactive 3D Avatar" aria-label="Switch between real portrait and interactive 3D avatar">
                  ${realImgTag}
                  ${cartoonImgTag}
                  <div class="hero__avatar-3d-host" aria-hidden="true"></div>
                  <span class="hero__photo-sheen" aria-hidden="true"></span>
                </button>`
  );

  result = result.replace(
    /(<div class="hero__mood-bar")/,
    `<div class="hero__stage-cue" aria-hidden="true"><span class="hero__stage-cue-dot" aria-hidden="true"></span>Tap for 3D Avatar</div>\n              $1`
  );

  result = replaceDivContents(
    result,
    'hero__mood-bar',
    `
                <button class="hero__mood-btn is-active" type="button" data-mood-pick="real">Real</button>
                <button class="hero__mood-btn" type="button" data-mood-pick="happy">Happy</button>
                <button class="hero__mood-btn" type="button" data-mood-pick="focused">Focused</button>
                <button class="hero__mood-btn" type="button" data-mood-pick="curious">Curious</button>
                <button class="hero__mood-btn" type="button" data-mood-pick="cool">Wink</button>
                <button class="hero__mood-btn hero__mood-btn--spin" type="button" data-motion-spin title="Spin 3D Avatar">&#8635; Spin</button>
              `
  );

  const badges = Array.isArray(content.orbit_badges) ? content.orbit_badges : ['AI / ML', 'CSE · Research', 'ICPC · Deep Learning'];
  const badgesHtml = [1, 2, 3].map((i) => {
    const val = badges[i - 1];
    if (!val) return '';
    const dot = i === 1 ? '<span class="hero__orbit-badge-dot"></span>' : '';
    return `\n                  <span class="hero__orbit-badge hero__orbit-badge--${i}">${dot}${htmlEscape(val)}</span>`;
  }).join('');
  result = replaceDivContents(result, 'hero__orbit-badges', `${badgesHtml}\n                `);

  result = result.replace(
    /<p>&copy; <span id="year">\d*<\/span> .*?\. All rights reserved\.<\/p>/,
    `<p>&copy; <span id="year">2026</span> ${htmlEscape(footerName)}. All rights reserved.</p>`
  );
  result = replaceDivContents(
    result,
    'site-footer__links',
    `
        <a href="#hero" class="footer-link">Home</a>
        <a href="./pages/projects/index.html" class="footer-link">Projects</a>
        <a href="#open-source" class="footer-link">Open Source</a>
        <a href="https://learnwithabid.tech/blogs.html" class="footer-link">Blog</a>
        <a href="${htmlEscape(resumeFile)}" target="_blank" rel="noopener noreferrer" class="footer-link">Resume</a>
        <a href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">GitHub</a>
        <a href="${htmlEscape(linkedinUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">LinkedIn</a>
        ${icpcUrl ? `<a href="${htmlEscape(icpcUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">ICPC Profile</a>\n        ` : ''}<a href="#contact" class="footer-link">Contact</a>
      `
  );

  return result;
}

function updateAboutSection(content, resumeContent, ghData, html) {
  const paragraphs = Array.isArray(content.about?.paragraphs) && content.about.paragraphs.length
    ? content.about.paragraphs
    : [
        content.about?.p1 || 'I am Abid Hasan, a Computer Science and Engineering undergraduate at Southeast University, Bangladesh.',
        content.about?.p2 || '',
        content.about?.p3 || ''
      ].filter(Boolean);

  const { githubUrl, linkedinUrl, icpcUrl } = resolveSocialProfiles(content);
  const resumeFile = `./assets/${String(resumeContent?.filename || 'resume.pdf').replace(/^\/+/, '')}`;
  const mergedExt = Number(ghData?.stats?.externalMergedPRs) || 37;

  const aboutContent = `\n      ${paragraphs.map(p => `<p>${htmlEscape(p)}</p>`).join('\n      ')}
      <div class="about__metrics">
        <div class="about__metric">
          <span class="about__metric-value">4.00</span>
          <span class="about__metric-label">Current CGPA · SEU CSE</span>
        </div>
        <div class="about__metric">
          <span class="about__metric-value">100%</span>
          <span class="about__metric-label">Merit Tuition Scholarship</span>
        </div>
        <div class="about__metric">
          <span class="about__metric-value">${mergedExt}+</span>
          <span class="about__metric-label">Merged Open-Source PRs</span>
        </div>
        <div class="about__metric">
          <span class="about__metric-value">ICPC ’24</span>
          <span class="about__metric-label">Honorable Mention</span>
        </div>
      </div>
      <div class="about__links">
        <a class="about__link-pill" href="#projects">Featured Projects</a>
        <a class="about__link-pill" href="#open-source">Open Source Contributions</a>
        <a class="about__link-pill" href="${htmlEscape(resumeFile)}" target="_blank" rel="noopener noreferrer">View Resume PDF</a>
        <a class="about__link-pill" href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer">GitHub Profile</a>
        <a class="about__link-pill" href="${htmlEscape(linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn Profile</a>${icpcUrl ? `\n        <a class="about__link-pill" href="${htmlEscape(icpcUrl)}" target="_blank" rel="noopener noreferrer">ICPC Global Profile</a>` : ''}
      </div>\n    `;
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
    const rawUrl = ach.url ? sanitizeUrl(ach.url, '') : '';
    const linkHtml = rawUrl
      ? `<a class="achievement-card__link" href="${htmlEscape(rawUrl)}" target="_blank" rel="noopener noreferrer">${htmlEscape(ach.link_label || 'Verify Credential')} &rarr;</a>`
      : '';
    return `
          <article class="achievement-card reveal reveal-delay-${Math.min(idx + 1, 3)}">
            <div class="achievement-card__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28">
                ${iconSvg}
              </svg>
            </div>
            <h3 class="achievement-card__title">${htmlEscape(ach.title || '')}</h3>
            <p class="achievement-card__desc">${htmlEscape(ach.description || '')}</p>
            <div class="achievement-card__meta">
              <span class="achievement-card__year">${htmlEscape(ach.year || '')}</span>
              ${linkHtml}
            </div>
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

function certSortKey(cert) {
  const raw = String(cert.date || '');
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const m = raw.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})/i);
  if (m) return Number(m[2]) * 100 + months[m[1].toLowerCase()];
  const y = raw.match(/(\d{4})/);
  return y ? Number(y[1]) * 100 : 0;
}

function sortedCertifications(content) {
  return [...(content.certifications || [])].sort((a, b) => certSortKey(b) - certSortKey(a));
}

function generateCertCardsHTML(certList) {
  return certList.map((cert, i) => `
    <article class="cert-card reveal reveal-delay-${Math.min((i % 3) + 1, 3)}">
      <span class="cert-card__platform">${htmlEscape(cert.platform || '')}</span>
      <h3 class="cert-card__title">${htmlEscape(cert.title || '')}</h3>
      <p class="cert-card__desc">${htmlEscape(cert.description || '')}</p>
      <div class="cert-card__footer">
        <span class="cert-card__date">${htmlEscape(cert.date || '')}</span>
        ${cert.url ? `<a class="cert-card__link" href="${htmlEscape(sanitizeUrl(cert.url))}" target="_blank" rel="noopener noreferrer">View credential &rarr;</a>` : ''}
      </div>
    </article>`).join('');
}

function updateCertificationsSection(content, html) {
  const certList = sortedCertifications(content);
  const shown = certList.slice(0, 6);
  let result = replaceDivContents(html, 'cert-grid', generateCertCardsHTML(shown));
  const footer = certList.length > shown.length
    ? `\n        <div class="section__footer-link"><a class="btn btn--outline" href="./pages/certifications/index.html">All certifications (${certList.length}) &rarr;</a></div>`
    : '';
  result = result.replace(/(<div class="cert-grid">[\s\S]*?<\/div>)(\s*<div class="section__footer-link">[\s\S]*?<\/div>)?(\s*<\/div>\s*<\/section>)/,
    (m, grid, _old, tail) => grid + footer + tail);
  return result;
}

function updateTestimonialsSection(content, html) {
  const testimonialList = content.testimonials || [];
  const testimonialItems = testimonialList.map((test) => {
    const imgSrc = test.image ? sanitizeUrl(test.image) : '';
    const imgHtml = imgSrc
      ? renderPicture(imgSrc, `<img class="testimonial-card__photo" src="${htmlEscape(imgSrc)}" alt="${htmlEscape(test.name || 'Testimonial author')}" width="72" height="72" loading="eager" fetchpriority="low" decoding="async">`)
      : '';
    const profileUrl = test.profile_url ? sanitizeUrl(test.profile_url) : '';
    const websiteUrl = test.website_url ? sanitizeUrl(test.website_url) : '';
    const websiteLabel = websiteUrl ? websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') : '';
    const email = String(test.email || '').trim();
    const nameHtml = `<span class="testimonial-card__name">${htmlEscape(test.name || '')}</span>`;
    const emailHtml = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? `<a class="testimonial-card__email" href="mailto:${htmlEscape(email)}">${htmlEscape(email)}</a>` : '';
    return `
    <article class="testimonial-card">
      <span class="testimonial-card__quote-mark" aria-hidden="true">&rdquo;</span>
      <blockquote class="testimonial-card__quote">
        <p>${htmlEscape(test.quote || '')}</p>
      </blockquote>
      <div class="testimonial-card__footer">
        ${imgHtml}
        <cite class="testimonial-card__cite">
          ${nameHtml}
          <span class="testimonial-card__role">${htmlEscape(test.role || '')}</span>
          ${emailHtml}
        </cite>
      </div>
      ${profileUrl ? `<a class="testimonial-card__profile" href="${htmlEscape(profileUrl)}" target="_blank" rel="noopener noreferrer">View profile <span aria-hidden="true">↗</span></a>` : ''}
      ${websiteUrl ? `<a class="testimonial-card__profile" href="${htmlEscape(websiteUrl)}" target="_blank" rel="noopener">${htmlEscape(websiteLabel)} <span aria-hidden="true">↗</span></a>` : ''}
    </article>`;
  }).join('');

  const secCfg = content.sections?.testimonials || {};
  return replaceSectionContents(html, 'testimonials', `
      <div class="container">
        <header class="section__header reveal">
          <h2 class="section__title">${htmlEscape(secCfg.title || 'Testimonials')}</h2>
          <p class="section__subtitle">${htmlEscape(secCfg.subtitle || 'What people say about me')}</p>
        </header>
        <div class="testi-carousel reveal" role="region" aria-roledescription="carousel" aria-label="Testimonials">
          <button class="testi-nav testi-prev" type="button" aria-label="Previous testimonial">‹</button>
          <div class="testi-viewport"><div class="testi-track">${testimonialItems}</div></div>
          <button class="testi-nav testi-next" type="button" aria-label="Next testimonial">›</button>
        </div>
      </div>
    `);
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
    const gallery = Array.isArray(photo.gallery) ? photo.gallery.map(g => findWebpVariant(sanitizeUrl(g, imgSrc)) || sanitizeUrl(g, imgSrc)) : [];
    const galleryCaptions = Array.isArray(photo.gallery_captions) ? photo.gallery_captions.map(c => String(c || '').replace(/\|/g, '/').trim()) : [];
    const campusImgHtml = renderPicture(
      imgSrc,
      `<img class="campus-card__img" src="${htmlEscape(imgSrc)}" alt="${htmlEscape(photo.title || 'University life photo')}" width="680" height="650" loading="eager" fetchpriority="low" decoding="async" style="object-position: ${htmlEscape(pos)};">`
    );
    return `
          <button class="campus-card${featuredClass}"
            type="button"
            data-category="${htmlEscape(cat)}"
            data-image="${htmlEscape(webpOpt)}"
            data-title="${htmlEscape(photo.title || '')}"
            data-date="${htmlEscape(photo.date || '')}"
            data-location="${htmlEscape(photo.location || '')}"
            data-caption="${htmlEscape(photo.caption || '')}"${gallery.length > 1 ? `
            data-gallery="${htmlEscape(gallery.join('|'))}"${galleryCaptions.length ? `
            data-gallery-captions="${htmlEscape(galleryCaptions.join('|'))}"` : ''}` : ''}>
            <span class="campus-card__media">
              ${campusImgHtml}
            </span>
            <span class="campus-card__badge">${htmlEscape(cat)}</span>
            <span class="campus-card__expand" aria-hidden="true">&#8599;</span>
            <span class="campus-card__body">
              <span class="campus-card__index" aria-hidden="true">${String(idx + 1).padStart(2, '0')}</span>
              <span class="campus-card__text">
                <h3 class="campus-card__title">${htmlEscape(photo.title || '')}</h3>
                <p class="campus-card__caption">${htmlEscape(galleryCaptions[0] || photo.caption || '')}</p>
                <span class="campus-card__meta">${htmlEscape(photo.date || '')}${photo.location ? ` &middot; ${htmlEscape(photo.location)}` : ''}${gallery.length > 1 ? ` &middot; ${gallery.length} photos` : ''}</span>
              </span>
            </span>
          </button>`;
  }).join('');

  return replaceSectionContents(html, 'university-life', `
      <div class="container">
        <div class="campus-head reveal">
          <header class="section__header campus-head__text">
            <p class="campus-eyebrow"><span class="campus-eyebrow__dot" aria-hidden="true"></span>A curated snapshot</p>
            <h2 class="section__title">${htmlEscape(title)}</h2>
            <p class="section__subtitle">${htmlEscape(subtitle)}</p>
          </header>
          <div class="campus-controls">
            <button class="campus-control-btn" type="button" data-campus-prev aria-label="Previous cards">&#8592;</button>
            <button class="campus-control-btn" type="button" data-campus-toggle aria-label="Pause auto-slide" aria-pressed="false"><span data-campus-toggle-icon aria-hidden="true">&#10073;&#10073;</span></button>
            <button class="campus-control-btn" type="button" data-campus-next aria-label="Next cards">&#8594;</button>
          </div>
        </div>
        <div class="campus-filters" role="tablist" aria-label="Filter university photos">${filtersHtml}</div>
        <div class="campus-grid campus-grid--${layout}">${cardsHtml}</div>
        <div class="campus-meta-row">
          <span><span class="campus-eyebrow__dot" aria-hidden="true"></span>Click any card to explore</span>
          <span>${photos.length} selected stories</span>
        </div>
      </div>
    `);
}

function updateContactSection(content, resumeContent, html) {
  let result = html;
  const contactDesc = content.contact?.description || 'I am open to collaboration, internship opportunities, and questions about my work. Fill out the form or reach me directly.';
  const contactEmail = content.contact?.email || content.social?.email || 'abid.hasan.tng@gmail.com';
  const redirectUrl = sanitizeUrl(content.contact?.redirect_url, 'https://abidhasan27.me/#contact');
  const formEndpoint = sanitizeUrl(content.contact?.form_endpoint, 'https://formsubmit.co/abid.hasan.tng@gmail.com');
  const { githubUrl, linkedinUrl, icpcUrl, icpcId } = resolveSocialProfiles(content);
  const resumeFile = `./assets/${String(resumeContent?.filename || 'resume.pdf').replace(/^\/+/, '')}`;

  result = replaceDivContents(result, 'contact-info', `
            <p>${htmlEscape(contactDesc)}</p>
            <p class="contact-info__email"><strong>Email:</strong> <a href="mailto:${htmlEscape(contactEmail)}">${htmlEscape(contactEmail)}</a></p>
            <div class="contact-info__links">
              <a href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer">GitHub (@hasan2733)</a>
              <a href="${htmlEscape(linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn (Abid Hasan)</a>
              ${icpcUrl ? `<a href="${htmlEscape(icpcUrl)}" target="_blank" rel="noopener noreferrer">ICPC ID (${htmlEscape(icpcId || 'Global Profile')})</a>\n              ` : ''}<a href="${htmlEscape(resumeFile)}" target="_blank" rel="noopener noreferrer">Resume PDF</a>
              <a href="./pages/projects/index.html">Project Pages</a>
              <a href="https://learnwithabid.tech/blogs.html">Blog</a>
            </div>
          `);

  result = result.replace(
    /<input type="hidden" name="_next" value="[^"]*">/,
    `<input type="hidden" name="_next" value="${htmlEscape(redirectUrl)}">`
  );

  result = result.replace(
    /<form class="contact-form" id="contact-form" name="contact" method="POST" action="[^"]*" novalidate>/,
    `<form class="contact-form" id="contact-form" name="contact" method="POST" action="${htmlEscape(formEndpoint)}" novalidate>`
  );
  // Spam honeypot (FormSubmit _honey) + error association for assistive tech.
  if (!result.includes('name="_honey"')) {
    result = result.replace(/(<input type="hidden" name="_captcha"[^>]*>)/,
      '$1\n            <input type="text" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none">');
  }
  [['name','error-name'],['email','error-email'],['message','error-message']].forEach(([id, err]) => {
    result = result.replace(new RegExp(`(<(?:input|textarea)[^>]*id="${id}"[^>]*?)(>)`),
      (m, pre, close) => pre.includes('aria-describedby') ? m : `${pre} aria-describedby="${err}" aria-invalid="false"${close}`);
  });

  return result;
}

function updateProjectsOnMainPage(content, projects, html) {
  const secCfg = content.sections?.projects || {};
  const title = secCfg.title || 'Projects';
  const subtitle = secCfg.subtitle || 'Selected AI/ML, web, mobile, and embedded engineering work';
  const featured = [...projects].sort((a, b) =>
    (Number(b.featured) - Number(a.featured)) ||
    ((a.order || 99) - (b.order || 99)) ||
    String(b.date || b.filename).localeCompare(String(a.date || a.filename))
  ).slice(0, 6);
  const projectsGrid = generateProjectsHTML(featured);

  return replaceSectionContents(html, 'projects', `
    <div class="container">
      <header class="section__header reveal">
        <h2 class="section__title">${htmlEscape(title)}</h2>
        <p class="section__subtitle">${htmlEscape(subtitle)}</p>
      </header>
      <div class="projects-grid">${projectsGrid}</div>
      <div class="section__footer-link">
        <a class="btn btn--outline" href="./pages/projects/index.html">All projects (${projects.length}) &rarr;</a>
      </div>
    </div>
  `);
}

function updateOpenSourceSection(content, ghData, html) {
  const secCfg = content.sections?.open_source || {};
  const title = secCfg.title || 'Open Source & GitHub Activity';
  const subtitle = secCfg.subtitle || 'Merged pull requests, contribution heatmap, stars, and live engineering activity across GitHub';
  const list = mergeOpenSourceList(content, ghData);
  const dashboardHtml = generateGitHubDashboardHTML(ghData, content);
  const shown = list.slice(0, 6);
  const cardsHtml = generateOpenSourceHTML(shown);
  const totalMerged = ghData?.stats?.externalMergedPRs ?? list.reduce((n, i) => n + (Number(i.merged_count) || 0), 0);

  return replaceSectionContents(html, 'open-source', `
      <div class="container">
        <header class="section__header reveal">
          <h2 class="section__title">${htmlEscape(title)}</h2>
          <p class="section__subtitle">${htmlEscape(subtitle)}</p>
        </header>
        ${dashboardHtml}
        <h3 class="opensource-subheading">Top Merged Open-Source Repositories</h3>
        <div class="opensource-grid">${cardsHtml}</div>
        <div class="section__footer-link">
          <a class="btn btn--outline" href="./pages/open-source/index.html">All open source contributions (${list.length} repos · ${totalMerged} merged PRs) &rarr;</a>
        </div>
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
    projects: ['Projects', 'Selected AI/ML, web, mobile, and embedded engineering work'],
    open_source: ['Open Source Contributions', 'Merged pull requests across AI tooling, search utilities, and developer tools'],
    university_life: ['University Life', 'Moments, contests, and campus memories at Southeast University'],
    testimonials: ['Testimonials', 'What people say about me'],
    contact: ['Contact', 'Send me a message']
  };
  const idMap = { university_life: 'university-life', open_source: 'open-source' };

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
      category: data.category || 'Software',
      stars: Number(data.stars) || 0,
      forks: Number(data.forks) || 0,
      date: data.date ? String(data.date) : '',
      featured: Boolean(data.featured),
      order: Number(data.order) || 0
    };
  });
  projects.sort((a, b) => a.order - b.order);

  const ghDataPath = path.join(BASE_DIR, 'content/github-data.json');
  let ghData = {};
  if (fs.existsSync(ghDataPath)) {
    try {
      ghData = JSON.parse(fs.readFileSync(ghDataPath, 'utf8'));
    } catch {
      ghData = {};
    }
  }

  // Auto-update project stars/forks from the 6-hourly GitHub sync
  // (content/github-data.json projectRepos); frontmatter is only a fallback.
  if (ghData.projectRepos) {
    projects.forEach(project => {
      const slug = (String(project.github_url || '').match(/github\.com\/([^/]+\/[^/#?]+)/) || [])[1];
      const live = slug && ghData.projectRepos[slug.toLowerCase()];
      if (live) { project.stars = live.stars; project.forks = live.forks; }
    });
  }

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

  const siteUrl = normalizeSiteUrl(siteContent.canonical_url);
  const logoText = siteContent.logo_text || siteContent.hero_title || 'Abid Hasan';
  const footerName = siteContent.footer_name || siteContent.hero_title || 'Abid Hasan';
  const { githubUrl, linkedinUrl, icpcUrl } = resolveSocialProfiles(siteContent);
  const resumeRel = toBlogRelPath(`./assets/${String(resumeContent?.filename || 'resume.pdf').replace(/^\/+/, '')}`, '../../assets/resume.pdf');
  const themeCss = buildThemeCss(siteContent.theme);
  const particlesFlag = siteContent.theme?.enable_particles === false ? 'false' : 'true';
  const spotlightFlag = siteContent.theme?.enable_spotlight === false ? 'false' : 'true';
  const defaultProfileRaw = sanitizeUrl(siteContent.profile_image, './assets/images/profile-placeholder.jpg');
  const defaultProfileAbs = toAbsoluteUrl(defaultProfileRaw.includes('cutout') ? './assets/images/profile-placeholder.jpg' : defaultProfileRaw, siteUrl);
  const personEntity = buildPersonEntity(siteContent, siteUrl);

  const indexPath = path.join(BASE_DIR, 'index.html');
  let finalIndex = fs.readFileSync(indexPath, 'utf8');
  finalIndex = updateHeroSection(siteContent, resumeContent, finalIndex, siteUrl);
  finalIndex = updateAboutSection(siteContent, resumeContent, ghData, finalIndex);
  finalIndex = updateEducationSection(siteContent, finalIndex);
  finalIndex = updateAchievementsSection(siteContent, finalIndex);
  finalIndex = updateSkillsSection(siteContent, finalIndex);
  finalIndex = updateCertificationsSection(siteContent, finalIndex);
  finalIndex = updateProjectsOnMainPage(siteContent, projects, finalIndex);
  finalIndex = updateOpenSourceSection(siteContent, ghData, finalIndex);
  finalIndex = updateUniversityLifeSection(siteContent, finalIndex);
  finalIndex = updateTestimonialsSection(siteContent, finalIndex);
  finalIndex = updateContactSection(siteContent, resumeContent, finalIndex);
  finalIndex = applySectionConfigs(siteContent, finalIndex);
  fs.writeFileSync(indexPath, finalIndex);

  // Dedicated Project Archive & Detail Pages
  const projectsPagesDir = path.join(BASE_DIR, 'pages/projects');
  if (!fs.existsSync(projectsPagesDir)) {
    fs.mkdirSync(projectsPagesDir, { recursive: true });
  }

  function renderSubpageNav(activeKey) {
    return `<header class="site-header" id="top">
    <nav class="nav container" aria-label="Main navigation">
      <a class="nav__logo" href="../../">${htmlEscape(logoText)}</a>
      <button class="theme-toggle" type="button" aria-pressed="false" aria-label="Switch to night mode" title="Night mode"><span class="theme-toggle__icon" aria-hidden="true">🌙</span></button>
      <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-menu" aria-label="Open menu">
        <span class="nav__toggle-bar"></span>
        <span class="nav__toggle-bar"></span>
        <span class="nav__toggle-bar"></span>
      </button>
      <ul class="nav__menu" id="nav-menu">
        <li><a class="nav__link" href="../../#about">About</a></li>
        <li><a class="nav__link" href="../../#education">Education</a></li>
        <li><a class="nav__link" href="../../#skills">Skills</a></li>
        <li><a class="nav__link${activeKey === 'projects' ? ' is-active' : ''}" href="${activeKey === 'projects' ? './index.html' : '../projects/index.html'}">Projects</a></li>
        <li><a class="nav__link${activeKey === 'open-source' ? ' is-active' : ''}" href="${activeKey === 'open-source' ? './index.html' : '../../#open-source'}">Open Source</a></li>
        <li><a class="nav__link" href="../../#university-life">Campus</a></li>
        <li><a class="nav__link${activeKey === 'blog' ? ' is-active' : ''}" href="https://learnwithabid.tech/blogs.html">Blog</a></li>
        <li><a class="nav__link" href="../../#contact">Contact</a></li>
        <li><a class="nav__link nav__link--cta" href="${htmlEscape(resumeRel)}" target="_blank" rel="noopener noreferrer">Resume</a></li>
      </ul>
    </nav>
  </header>`;
  }

  function renderSubpageFooterLinks(homeHref = '../../') {
    return `
        <a href="${homeHref}" class="footer-link">Portfolio Home</a>
        <a href="../projects/index.html" class="footer-link">Projects</a>
        <a href="../../#open-source" class="footer-link">Open Source</a>
        <a href="https://learnwithabid.tech/blogs.html" class="footer-link">Blog</a>
        <a href="${htmlEscape(resumeRel)}" target="_blank" rel="noopener noreferrer" class="footer-link">Resume</a>
        <a href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">GitHub</a>
        <a href="${htmlEscape(linkedinUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">LinkedIn</a>${icpcUrl ? `\n        <a href="${htmlEscape(icpcUrl)}" target="_blank" rel="noopener noreferrer" class="footer-link">ICPC Profile</a>` : ''}
      `;
  }

  function renderSubpageFooter() {
    return `<footer class="site-footer">
    <div class="container site-footer__inner">
      <p>&copy; <span id="year">2026</span> ${htmlEscape(footerName)}. All rights reserved.</p>
      <div class="site-footer__links">${renderSubpageFooterLinks('../../')}</div>
    </div>
  </footer>`;
  }

  function renderSubpageShell({ activeKey, seoMetaHtml, schemaObj, mainHtml, includeBlogCss = false }) {
    const jsonLd = JSON.stringify(schemaObj, null, 2).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <script>(function(){try{var t=localStorage.getItem("abid-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
  ${seoMetaHtml}
  <link rel="icon" href="../../assets/favicon.svg?v=2" type="image/svg+xml">
  <link rel="icon" href="../../assets/favicon-32.png?v=2" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="../../assets/apple-touch-icon.png?v=2">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=Source+Serif+4:ital,opsz,wght@0,8..60,500;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
  <noscript><link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=Source+Serif+4:ital,opsz,wght@0,8..60,500;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet"></noscript>
  <link rel="stylesheet" href="../../css/styles.css?v=32">
  <link rel="stylesheet" href="../../css/gradients.css">
  <link rel="stylesheet" href="../../css/animations.css?v=3">
  <link rel="stylesheet" href="../../css/futuristic.css?v=12">
  <link rel="stylesheet" href="../../css/theme.css?v=13">${includeBlogCss ? '\n  <link rel="stylesheet" href="../../css/blog.css?v=5">' : ''}
  <style id="theme-vars">${themeCss}</style>
  <script type="application/ld+json" id="structured-data">\n${jsonLd}\n  </script>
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
  ${renderSubpageNav(activeKey)}
  <main id="main">
    ${mainHtml}
  </main>
  ${renderSubpageFooter()}
  <script defer src="../../js/theme.js?v=5"></script>
  <script defer src="../../js/main.js?v=1"></script>
  <script defer src="../../js/animations.js?v=14"></script>
  <script defer src="../../js/particles.js?v=8"></script>
</body>
</html>`;
  }

  const projectArchiveCards = projects.map((project, index) => {
    const techList = project.tech ? project.tech.split(',').map(t => t.trim()).filter(Boolean) : [];
    const rawImage = String(project.image || '').replace(/^\.\.\/assets\//, './assets/');
    const relImg = toBlogRelPath(sanitizeUrl(rawImage, './assets/images/projects/project-1.png'), '../../assets/images/projects/project-1.png');
    return `
      <article class="project-card project-card--has-bg reveal reveal-delay-${Math.min(index + 1, 4)}">
        <div class="project-card__media">
          ${renderPicture(relImg, `<img class="project-card__img" src="${htmlEscape(relImg)}" alt="${htmlEscape(String(relImg).endsWith('.svg') ? project.title + ' project illustration' : project.title + ' software project screenshot')}" width="640" height="380" loading="eager" fetchpriority="low" decoding="async">`)}
        </div>
        <div class="project-card__body">
          <h2 class="project-card__title"><a href="./${htmlEscape(project.filename)}.html">${htmlEscape(project.title)}</a></h2>
          <p class="project-card__desc">${htmlEscape(project.description)}</p>
          <ul class="chip-list chip-list--sm">${techList.map(t => `<li class="chip">${htmlEscape(capitalizeFirstLetter(t))}</li>`).join('')}</ul>
          <div class="project-card__links">
            <a href="./${htmlEscape(project.filename)}.html" class="project-link">${htmlEscape(project.title)} details</a>
            ${project.github_url ? `<a href="${htmlEscape(sanitizeUrl(project.github_url))}" class="project-link" target="_blank" rel="noopener noreferrer">GitHub repo</a>` : ''}
            ${project.demo_url ? `<a href="${htmlEscape(sanitizeUrl(project.demo_url))}" class="project-link" target="_blank" rel="noopener noreferrer">Live site</a>` : ''}
          </div>
        </div>
      </article>`;
  }).join('');

  const projectIndexSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      personEntity,
      {
        '@type': 'CollectionPage',
        url: `${siteUrl}/pages/projects/index.html`,
        name: `Projects by ${logoText} | CSE Student at Southeast University`,
        author: { '@id': `${siteUrl}/#person` }
      }
    ]
  };

  fs.writeFileSync(
    path.join(projectsPagesDir, 'index.html'),
    renderSubpageShell({
      activeKey: 'projects',
      seoMetaHtml: buildSeoMetaHtml({
        title: `Projects — ${logoText} | AI/ML & Software Development, Bangladesh`,
        description: `Software, AI/ML, web, mobile, and embedded engineering projects built by ${logoText}, Computer Science student at Southeast University, Bangladesh.`,
        canonicalUrl: `${siteUrl}/pages/projects/index.html`,
        imageUrl: defaultProfileAbs,
        imageAlt: `${logoText} software projects`
      }),
      schemaObj: projectIndexSchema,
      mainHtml: `<section class="section">
      <div class="container">
        <header class="section__header reveal">
          <h1 class="section__title">Projects by ${htmlEscape(logoText)}</h1>
          <p class="section__subtitle">Software engineering, web apps, mobile apps, and embedded systems</p>
        </header>
        <p class="back-row"><a class="btn btn--outline back-btn" href="../../#projects">&larr; Back to Portfolio</a></p>
        <div class="projects-grid">${projectArchiveCards}</div>
      </div>
    </section>`
    })
  );

  // Dedicated All Open Source Contributions page
  const ossListAll = mergeOpenSourceList(siteContent, ghData);
  const ossPagesDir = path.join(BASE_DIR, 'pages/open-source');
  fs.mkdirSync(ossPagesDir, { recursive: true });
  fs.writeFileSync(
    path.join(ossPagesDir, 'index.html'),
    renderSubpageShell({
      activeKey: 'open-source',
      seoMetaHtml: buildSeoMetaHtml({
        title: `Open Source Contributions — ${logoText} | Merged Pull Requests`,
        description: `All merged open-source pull requests by ${logoText} across ${ossListAll.length} repositories, including Ant Design and Home Assistant.`,
        canonicalUrl: `${siteUrl}/pages/open-source/index.html`,
        imageUrl: defaultProfileAbs,
        imageAlt: `${logoText} open source contributions`
      }),
      schemaObj: { '@context': 'https://schema.org', '@graph': [personEntity, { '@type': 'CollectionPage', url: `${siteUrl}/pages/open-source/index.html`, name: `Open Source Contributions by ${logoText}`, author: { '@id': `${siteUrl}/#person` } }] },
      mainHtml: `<section class="section">
      <div class="container">
        <header class="section__header reveal">
          <h1 class="section__title">All Open Source Contributions</h1>
          <p class="section__subtitle">${ghData?.stats?.externalMergedPRs ?? ''} merged pull requests across ${ossListAll.length} repositories — auto-synced from GitHub</p>
        </header>
        ${generateOpenSourceFiltersHTML(ossListAll)}
        <div class="opensource-grid">${generateOpenSourceHTML(ossListAll)}</div>
        <div class="section__footer-link"><a class="btn btn--outline" href="../../#open-source">&larr; Back to GitHub activity</a></div>
      </div>
    </section>
    <script defer src="../../js/github-live.js?v=3"></script>`
    })
  );

  // Dedicated All Certifications page
  const certListAll = sortedCertifications(siteContent);
  const certPagesDir = path.join(BASE_DIR, 'pages/certifications');
  fs.mkdirSync(certPagesDir, { recursive: true });
  fs.writeFileSync(
    path.join(certPagesDir, 'index.html'),
    renderSubpageShell({
      activeKey: 'certifications',
      seoMetaHtml: buildSeoMetaHtml({
        title: `Certifications — ${logoText} | Licenses & Credentials`,
        description: `All licenses and certifications earned by ${logoText}, Computer Science student at Southeast University, Bangladesh.`,
        canonicalUrl: `${siteUrl}/pages/certifications/index.html`,
        imageUrl: defaultProfileAbs,
        imageAlt: `${logoText} certifications`
      }),
      schemaObj: { '@context': 'https://schema.org', '@graph': [personEntity, { '@type': 'CollectionPage', url: `${siteUrl}/pages/certifications/index.html`, name: `Certifications by ${logoText}`, author: { '@id': `${siteUrl}/#person` } }] },
      mainHtml: `<section class="section">
      <div class="container">
        <header class="section__header reveal">
          <h1 class="section__title">All Certifications</h1>
          <p class="section__subtitle">${certListAll.length} licenses &amp; credentials, newest first</p>
        </header>
        <div class="cert-grid">${generateCertCardsHTML(certListAll)}</div>
        <div class="section__footer-link"><a class="btn btn--outline" href="../../#certifications">&larr; Back to portfolio</a></div>
      </div>
    </section>`
    })
  );

  const generatedProjectFiles = new Set(['index.html']);
  projects.forEach(project => {
    const fileName = `${project.filename}.html`;
    generatedProjectFiles.add(fileName);
    const rawImage = String(project.image || '').replace(/^\.\.\/assets\//, './assets/');
    const normImage = sanitizeUrl(rawImage, './assets/images/projects/project-1.png');
    const relImg = toBlogRelPath(normImage, '../../assets/images/projects/project-1.png');
    const absImg = toAbsoluteUrl(normImage, siteUrl);
    const ogImg = /\.svg$/i.test(normImage) ? defaultProfileAbs : absImg;
    const canonicalProjectUrl = `${siteUrl}/pages/projects/${fileName}`;
    const techList = project.tech ? project.tech.split(',').map(t => t.trim()).filter(Boolean) : [];
    const schemaObj = {
      '@context': 'https://schema.org',
      '@graph': [
        personEntity,
        {
          '@type': 'SoftwareSourceCode',
          name: project.title,
          description: project.description,
          url: canonicalProjectUrl,
          codeRepository: project.github_url ? sanitizeUrl(project.github_url) : undefined,
          sameAs: project.demo_url ? sanitizeUrl(project.demo_url) : undefined,
          programmingLanguage: techList,
          author: { '@id': `${siteUrl}/#person` }
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: logoText, item: `${siteUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Projects', item: `${siteUrl}/pages/projects/index.html` },
            { '@type': 'ListItem', position: 3, name: project.title, item: canonicalProjectUrl }
          ]
        }
      ]
    };

    const pageHtml = renderSubpageShell({
      activeKey: 'projects',
      seoMetaHtml: buildSeoMetaHtml({
        title: `${project.title} — Project by ${logoText}`,
        description: project.description || `${project.title} by ${logoText}, CSE student at Southeast University, Bangladesh.`,
        canonicalUrl: canonicalProjectUrl,
        imageUrl: ogImg,
        imageAlt: `${project.title} preview`
      }),
      schemaObj,
      mainHtml: `<section class="section">
      <div class="container">
        <p class="back-row"><a class="btn btn--outline back-btn" href="./index.html" onclick="if(history.length>1){history.back();return false;}">&larr; Back</a></p>
        <article class="project-detail card-surface">
          <nav class="project-detail__breadcrumb" aria-label="Breadcrumb">
            <a href="../../">${htmlEscape(logoText)}</a>
            <span aria-hidden="true">/</span>
            <a href="./index.html">Projects</a>
            <span aria-hidden="true">/</span>
            <span>${htmlEscape(project.title)}</span>
          </nav>
          <h1 class="project-detail__title">${htmlEscape(project.title)}</h1>
          <ul class="chip-list">${techList.map(t => `<li class="chip">${htmlEscape(capitalizeFirstLetter(t))}</li>`).join('')}</ul>
          <div class="project-detail__media">
            ${renderPicture(relImg, `<img src="${htmlEscape(relImg)}" alt="${htmlEscape(project.title)} software preview" width="640" height="380" decoding="async" fetchpriority="high">`)}
          </div>
          <h2>Overview</h2>
          <p class="project-detail__desc">${htmlEscape(project.description)}</p>
          <div class="project-detail__actions">
            ${project.demo_url ? `<a href="${htmlEscape(sanitizeUrl(project.demo_url))}" class="btn btn--primary" target="_blank" rel="noopener noreferrer">Open ${htmlEscape(project.title)} Live Site</a>` : ''}
            ${project.github_url ? `<a href="${htmlEscape(sanitizeUrl(project.github_url))}" class="btn btn--secondary" target="_blank" rel="noopener noreferrer">View Source Code on GitHub</a>` : ''}
            ${project.video_url ? `<a href="${htmlEscape(sanitizeUrl(project.video_url))}" class="btn btn--outline" target="_blank" rel="noopener noreferrer">Watch Demo Video</a>` : ''}
            <a href="./index.html" class="btn btn--outline">&larr; All Projects</a>
          </div>
          <div class="project-detail__author">
            <h2>About the Developer</h2>
            <p>Built by <strong>${htmlEscape(logoText)}</strong>, a Computer Science and Engineering (CSE) student at Southeast University in Bangladesh working across AI/ML, full-stack web apps, mobile apps, and embedded engineering.</p>
            <div class="about__links">
              <a class="about__link-pill" href="../../">Homepage</a>
              <a class="about__link-pill" href="../../#open-source">Open Source Contributions</a>
              <a class="about__link-pill" href="${htmlEscape(resumeRel)}" target="_blank" rel="noopener noreferrer">Resume PDF</a>
              <a class="about__link-pill" href="${htmlEscape(githubUrl)}" target="_blank" rel="noopener noreferrer">GitHub</a>
              <a class="about__link-pill" href="${htmlEscape(linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>${icpcUrl ? `\n              <a class="about__link-pill" href="${htmlEscape(icpcUrl)}" target="_blank" rel="noopener noreferrer">ICPC Profile</a>` : ''}
            </div>
          </div>
        </article>
      </div>
    </section>`
    });

    fs.writeFileSync(path.join(projectsPagesDir, fileName), pageHtml);
  });

  fs.readdirSync(projectsPagesDir)
    .filter(f => f.endsWith('.html') && !generatedProjectFiles.has(f))
    .forEach(stale => fs.unlinkSync(path.join(projectsPagesDir, stale)));

  const blogPostsDir = path.join(BASE_DIR, 'pages/blogs');
  if (!fs.existsSync(blogPostsDir)) {
    fs.mkdirSync(blogPostsDir, { recursive: true });
  }

  const blogIndexPath = path.join(blogPostsDir, 'index.html');
  let blogIndexContent = fs.readFileSync(blogIndexPath, 'utf8');

  blogIndexContent = replaceSeoMetaAndSchema(
    blogIndexContent,
    buildSeoMetaHtml({
      title: `Blog — ${logoText} | AI/ML & Software Engineering Articles`,
      description: `Technical writing and reflections by ${logoText}, Computer Science and Engineering student at Southeast University, Bangladesh.`,
      canonicalUrl: `${siteUrl}/pages/blogs/index.html`,
      imageUrl: defaultProfileAbs,
      imageAlt: `${logoText} technical blog`
    }),
    {
      '@context': 'https://schema.org',
      '@graph': [
        personEntity,
        {
          '@type': 'Blog',
          url: `${siteUrl}/pages/blogs/index.html`,
          name: `${logoText} Blog`,
          author: { '@id': `${siteUrl}/#person` }
        }
      ]
    }
  );

  blogIndexContent = blogIndexContent
    .replace(/<style id="theme-vars">[\s\S]*?<\/style>/, `<style id="theme-vars">${themeCss}</style>`)
    .replace(/<body[^>]*>/, `<body data-particles="${particlesFlag}" data-spotlight="${spotlightFlag}">`)
    .replace(/href="\.\.\/\.\.\/css\/styles\.css\?v=\d+"/, 'href="../../css/styles.css?v=32"')
    .replace(/css\/animations\.css\?v=\d+/, 'css/animations.css?v=3')
    .replace(/css\/futuristic\.css\?v=\d+/, 'css/futuristic.css?v=12')
    .replace(/css\/blog\.css\?v=\d+/, 'css/blog.css?v=5')
    .replace(/js\/animations\.js\?v=\d+/, 'js/animations.js?v=14')
    .replace(/js\/main\.js(\?v=\d+)?/, 'js/main.js?v=1')
    .replace(/css\/theme\.css\?v=\d+/, 'css/theme.css?v=13')
    .replace(/js\/theme\.js\?v=\d+/, 'js/theme.js?v=5')
    .replace(/<a class="nav__logo" href="\.\.\/\.\.\/">[\s\S]*?<\/a>/, `<a class="nav__logo" href="../../">${htmlEscape(logoText)}</a>`)
    .replace(/<a class="nav__link nav__link--cta" href="[^"]*"/, `<a class="nav__link nav__link--cta" href="${htmlEscape(resumeRel)}"`)
    .replace(/<p>&copy; <span id="year">\d*<\/span> .*?\. All rights reserved\.<\/p>/, `<p>&copy; <span id="year">2026</span> ${htmlEscape(footerName)}. All rights reserved.</p>`);

  if (!blogIndexContent.includes('css/theme.css')) {
    blogIndexContent = blogIndexContent.replace(
      /(<link rel="stylesheet" href="\.\.\/\.\.\/css\/futuristic\.css[^>]*>)/,
      '$1\n  <link rel="stylesheet" href="../../css/theme.css?v=12">'
    );
  }
  if (!blogIndexContent.includes('abid-theme')) {
    blogIndexContent = blogIndexContent.replace(/<meta name="viewport"[^>]*>/, '$&\n  <script>(function(){try{var t=localStorage.getItem("abid-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>');
  }
  if (!blogIndexContent.includes('class="theme-toggle"')) {
    blogIndexContent = blogIndexContent.replace('<button class="nav__toggle"', '<button class="theme-toggle" type="button" aria-pressed="false" aria-label="Switch to night mode" title="Night mode"><span class="theme-toggle__icon" aria-hidden="true">🌙</span></button>\n      <button class="nav__toggle"');
  }
  if (!blogIndexContent.includes('js/theme.js')) {
    blogIndexContent = blogIndexContent.replace(
      /(<script defer src="\.\.\/\.\.\/js\/main\.js[^"]*"><\/script>)/,
      '<script defer src="../../js/theme.js?v=5"></script>\n  $1'
    );
  }

  blogIndexContent = replaceDivContents(blogIndexContent, 'site-footer__links', renderSubpageFooterLinks('../../#hero'));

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
    const coverHtml = post.cover ? `<img src="${htmlEscape(toBlogRelPath(post.cover, ''))}" alt="${htmlEscape(post.title)} cover" class="blog-post__cover" width="640" height="380" decoding="async">` : '';
    const canonicalPostUrl = `${siteUrl}/pages/blogs/${fileName}`;
    const postImageAbs = post.cover ? toAbsoluteUrl(post.cover, siteUrl) : defaultProfileAbs;

    const blogPostHTML = renderSubpageShell({
      activeKey: 'blog',
      includeBlogCss: true,
      seoMetaHtml: buildSeoMetaHtml({
        title: `${post.title} — ${logoText} | Portfolio Blog`,
        description: post.excerpt || `Article by ${logoText} on AI/ML and software engineering.`,
        canonicalUrl: canonicalPostUrl,
        ogType: 'article',
        imageUrl: postImageAbs,
        imageAlt: `${post.title} cover`,
        authorName: logoText,
        publishedTime: String(post.date || '')
      }),
      schemaObj: {
        '@context': 'https://schema.org',
        '@graph': [
          personEntity,
          {
            '@type': 'BlogPosting',
            headline: post.title,
            description: post.excerpt || post.title,
            datePublished: String(post.date || ''),
            url: canonicalPostUrl,
            image: postImageAbs,
            author: { '@id': `${siteUrl}/#person` }
          }
        ]
      },
      mainHtml: `<section class="section">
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
            <a href="./index.html" class="blog-post__back">&larr; Back to Blog</a>
          </footer>
        </article>
      </div>
    </section>`
    });

    fs.writeFileSync(postPath, blogPostHTML);
  });

  // Remove orphaned generated blog HTML files when posts are deleted
  fs.readdirSync(blogPostsDir)
    .filter(f => f.endsWith('.html') && !generatedFiles.has(f))
    .forEach(stale => fs.unlinkSync(path.join(blogPostsDir, stale)));

  // Generate sitemap.xml dynamically
  const todayIso = new Date().toISOString().split('T')[0];
  const sitemapEntries = [
    { loc: `${siteUrl}/`, lastmod: todayIso, priority: '1.0' },
    { loc: `${siteUrl}/pages/projects/index.html`, lastmod: todayIso, priority: '0.85' },
    { loc: `${siteUrl}/pages/open-source/index.html`, lastmod: todayIso, priority: '0.85' },
    { loc: `${siteUrl}/pages/certifications/index.html`, lastmod: todayIso, priority: '0.8' },
    ...projects.map(p => ({
      loc: `${siteUrl}/pages/projects/${p.filename}.html`,
      lastmod: /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : todayIso,
      priority: '0.8'
    })),
    { loc: `${siteUrl}/pages/blogs/index.html`, lastmod: todayIso, priority: '0.8' },
    ...blogPosts.map(b => ({
      loc: `${siteUrl}/pages/blogs/${b.filename}.html`,
      lastmod: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : todayIso,
      priority: '0.7'
    }))
  ];
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries
    .map(
      entry =>
        `  <url>\n    <loc>${xmlEscape(entry.loc)}</loc>\n    <lastmod>${xmlEscape(entry.lastmod)}</lastmod>\n    <priority>${entry.priority}</priority>\n  </url>`
    )
    .join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(BASE_DIR, 'sitemap.xml'), sitemapXml);

  const campusCount = Array.isArray(siteContent.university_life?.photos)
    ? siteContent.university_life.photos.length
    : 0;
  const openSourceCount = Array.isArray(siteContent.open_source)
    ? siteContent.open_source.length
    : 0;
  const achievementCount = Array.isArray(siteContent.achievements)
    ? siteContent.achievements.length
    : 0;

  const summary = {
    timestamp: new Date().toISOString(),
    projectCount: projects.length,
    openSourceCount,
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
  console.log(`- Updated index.html (${projects.length} projects, ${openSourceCount} open-source entries, ${campusCount} campus photos, ${achievementCount} achievements)`);
  console.log(`- Generated ${projects.length} project pages, ${blogPosts.length} blog posts, and sitemap.xml`);
  console.log('- Summary: content/build-summary.json');

  return summary;
}

if (require.main === module) {
  buildPortfolio();
}

module.exports = { buildPortfolio, parseCmsFrontmatter };
