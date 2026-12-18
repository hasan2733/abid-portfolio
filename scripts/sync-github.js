#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE_DIR = path.resolve(__dirname, '..');
const USERNAME = 'hasan2733';

const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'abid-portfolio-sync',
      Accept: 'application/vnd.github+json',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {})
    }
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${url}`);
  return res.json();
}

async function tryGraphQL() {
  // Preferred: GraphQL API with GITHUB_TOKEN (works in GitHub Actions).
  if (TOKEN) {
    try {
      const query = `query {
        user(login: "${USERNAME}") {
          contributionsCollection {
            totalCommitContributions
            totalIssueContributions
            totalPullRequestContributions
            totalPullRequestReviewContributions
            contributionCalendar {
              totalContributions
              weeks { contributionDays { contributionCount date } }
            }
          }
          pullRequests(states: MERGED, first: 1) { totalCount }
          repositoriesContributedTo(contributionTypes: [COMMIT, PULL_REQUEST], first: 50, includeUserRepositories: false) {
            totalCount
          }
        }
      }`;
      const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'abid-portfolio-sync' },
        body: JSON.stringify({ query })
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data?.user) return json.data.user;
      }
    } catch { /* fall through to gh CLI */ }
  }
  try {
    const query = `query {
      user(login: "${USERNAME}") {
        contributionsCollection {
          totalCommitContributions
          totalIssueContributions
          totalPullRequestContributions
          totalPullRequestReviewContributions
          contributionCalendar {
            totalContributions
            weeks { contributionDays { contributionCount date } }
          }
        }
        pullRequests(states: MERGED, first: 1) { totalCount }
        repositoriesContributedTo(contributionTypes: [COMMIT, PULL_REQUEST], first: 50, includeUserRepositories: false) {
          totalCount
        }
      }
    }`;
    const raw = execFileSync('gh', ['api', 'graphql', '-f', `query=${query}`], { encoding: 'utf8' });
    return JSON.parse(raw)?.data?.user || null;
  } catch {
    return null;
  }
}

(async () => {
  const prevPath = path.join(BASE_DIR, 'content/github-data.json');
  const prev = fs.existsSync(prevPath) ? JSON.parse(fs.readFileSync(prevPath, 'utf8')) : {};

  const [user, repos, extPrs, events, openPrs] = await Promise.all([
    fetchJson(`https://api.github.com/users/${USERNAME}`),
    fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&sort=updated`),
    fetchJson(`https://api.github.com/search/issues?q=type:pr+is:merged+author:${USERNAME}+-user:${USERNAME}&sort=updated&order=desc&per_page=100`),
    fetchJson(`https://api.github.com/users/${USERNAME}/events/public?per_page=12`),
    fetchJson(`https://api.github.com/search/issues?q=type:pr+is:open+author:${USERNAME}+-user:${USERNAME}&per_page=1`).catch(() => null)
  ]);

  const owned = repos.filter(r => !r.fork);
  const langCounts = {};
  owned.forEach(r => { if (r.language) langCounts[r.language] = (langCounts[r.language] || 0) + 1; });
  const topLanguages = Object.entries(langCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([name, reposCount]) => ({ name, repos: reposCount }));

  const gqlUser = await tryGraphQL();
  const contribCol = gqlUser?.contributionsCollection;

  const uniqueExtRepos = new Set((extPrs.items || []).map(i => i.repository_url.split('/').slice(-2).join('/')));

  const updated = {
    syncedAt: new Date().toISOString(),
    profile: {
      login: user.login,
      name: user.name || 'Abid Hasan',
      url: user.html_url,
      followers: user.followers,
      following: user.following,
      createdAt: user.created_at
    },
    stats: {
      publicRepos: user.public_repos,
      ownedRepos: owned.length,
      forkedRepos: repos.length - owned.length,
      totalStars: repos.reduce((s, r) => s + (r.stargazers_count || 0), 0),
      totalForks: owned.reduce((s, r) => s + (r.forks_count || 0), 0),
      yearlyContributions: contribCol?.contributionCalendar?.totalContributions ?? prev.stats?.yearlyContributions ?? 0,
      yearlyCommits: contribCol?.totalCommitContributions ?? prev.stats?.yearlyCommits ?? 0,
      yearlyPullRequests: contribCol?.totalPullRequestContributions ?? prev.stats?.yearlyPullRequests ?? 0,
      yearlyIssues: contribCol?.totalIssueContributions ?? prev.stats?.yearlyIssues ?? 0,
      yearlyReviews: contribCol?.totalPullRequestReviewContributions ?? prev.stats?.yearlyReviews ?? 0,
      externalMergedPRs: extPrs.total_count ?? prev.stats?.externalMergedPRs ?? 0,
      externalReposCount: uniqueExtRepos.size || prev.stats?.externalReposCount || 0,
      totalMergedPRsAll: gqlUser?.pullRequests?.totalCount ?? prev.stats?.totalMergedPRsAll ?? extPrs.total_count ?? 0,
      openExternalPRs: openPrs?.total_count ?? prev.stats?.openExternalPRs ?? 0
    },
    topLanguages,
    // Per-repo stars/forks for project cards (build.js overrides frontmatter)
    projectRepos: Object.fromEntries(repos.map(r => [r.full_name.toLowerCase(), { stars: r.stargazers_count || 0, forks: r.forks_count || 0 }])),
    calendarWeeks: contribCol?.contributionCalendar?.weeks
      ? contribCol.contributionCalendar.weeks.map(w =>
          w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount }))
        )
      : prev.calendarWeeks || [],
    recentMergedPRs: [...(extPrs.items || [])]
      .sort((a, b) => String(b.closed_at).localeCompare(String(a.closed_at)))
      .slice(0, 12).map(i => ({
      repo: i.repository_url.split('/').slice(-2).join('/'),
      number: i.number,
      title: i.title,
      url: i.html_url,
      closed_at: i.closed_at
    })),
    ossRepos: await (async () => {
      const byRepo = new Map();
      [...(extPrs.items || [])]
        .sort((a, b) => String(b.closed_at).localeCompare(String(a.closed_at)))
        .forEach(i => {
          const repo = i.repository_url.split('/').slice(-2).join('/');
          const cur = byRepo.get(repo) || { project: repo, merged_count: 0, pr_url: i.html_url, repo_url: 'https://github.com/' + repo, latest_title: i.title, latest_closed_at: i.closed_at };
          cur.merged_count += 1;
          byRepo.set(repo, cur);
        });
      const list = [...byRepo.values()];
      await Promise.all(list.map(async r => {
        try {
          const meta = await fetchJson('https://api.github.com/repos/' + r.project);
          r.repo_stars = meta.stargazers_count || 0;
          r.language = meta.language || '';
        } catch { r.repo_stars = 0; r.language = ''; }
      }));
      return list.sort((a, b) => (b.repo_stars - a.repo_stars) || String(b.latest_closed_at).localeCompare(String(a.latest_closed_at)));
    })(),
    recentEvents: (events || []).slice(0, 8).map(e => ({
      type: e.type,
      repo: e.repo?.name,
      created_at: e.created_at,
      payloadAction: e.payload?.action,
      prTitle: e.payload?.pull_request?.title,
      ref: e.payload?.ref
    }))
  };

  fs.writeFileSync(prevPath, JSON.stringify(updated, null, 2));
  console.log(`Synced GitHub data for @${USERNAME}: ${updated.stats.totalStars} stars, ${updated.stats.externalMergedPRs} merged OSS PRs, ${updated.stats.yearlyContributions} yearly contributions.`);
})();
