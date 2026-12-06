#!/usr/bin/env node
// Collects every app for the store and writes site/data/apps.json.
//
// An app is any public repo owned by `owner` (store.config.json) that either
//   - has the topic set in `topic` (default "xbox360-app"), or
//   - is listed in `includeRepos`.
// Its latest GitHub Release supplies the version and download files.
// An optional `store.json` in the repo root adds a nicer name, icon,
// screenshots, category and requirements.
//
// Run locally:  GITHUB_TOKEN=xxx node scripts/build-apps.mjs
// (works without a token too, but GitHub then allows only 60 requests/hour)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'site', 'data', 'apps.json');
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const TOKEN = process.env.GITHUB_TOKEN || '';
const MAX_NOTES = 8000;

const config = JSON.parse(await readFile(path.join(ROOT, 'store.config.json'), 'utf8'));
const owner = config.owner;
const topic = (config.topic || 'xbox360-app').toLowerCase();
const include = new Set((config.includeRepos || []).map((r) => r.toLowerCase()));
const exclude = new Set((config.excludeRepos || []).map((r) => r.toLowerCase()));

// ---------- GitHub helpers ----------
async function gh(apiPath, { allow404 = false } = {}) {
  const res = await fetch(`${API}/${apiPath}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'freshlabs-store-builder',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    },
  });
  if (allow404 && res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GitHub ${res.status} on ${apiPath}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function ghAll(apiPath) {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const sep = apiPath.includes('?') ? '&' : '?';
    const batch = await gh(`${apiPath}${sep}per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

function rawUrl(repo, branch, p) {
  if (!p) return null;
  if (/^https?:\/\//i.test(p)) return p;
  const clean = p.replace(/^\.?\//, '');
  return `https://raw.githubusercontent.com/${repo.full_name}/${branch}/${clean.split('/').map(encodeURIComponent).join('/')}`;
}

async function fileExists(repo, p) {
  const r = await gh(`repos/${repo.full_name}/contents/${p}?ref=${encodeURIComponent(repo.default_branch)}`, { allow404: true });
  return !!(r && r.type === 'file');
}

async function readStoreJson(repo) {
  const r = await gh(`repos/${repo.full_name}/contents/store.json?ref=${encodeURIComponent(repo.default_branch)}`, { allow404: true });
  if (!r || !r.content) return {};
  try {
    return JSON.parse(Buffer.from(r.content, 'base64').toString('utf8'));
  } catch (e) {
    console.warn(`  ! ${repo.name}/store.json is not valid JSON, ignoring it (${e.message})`);
    return {};
  }
}

const ICON_GUESSES = ['icon.png', 'store/icon.png', '.github/icon.png', 'assets/icon.png', 'icon.jpg'];
const DOWNLOAD_EXT = /\.(zip|7z|rar|xex|tar|gz|iso|god|con|live|bin)$/i;

function pickPrimaryAsset(assets, pattern) {
  if (!assets.length) return -1;
  if (pattern) {
    let test;
    const m = /^\/(.+)\/([a-z]*)$/i.exec(pattern);
    if (m) {
      const re = new RegExp(m[1], m[2]);
      test = (n) => re.test(n);
    } else {
      const needle = pattern.toLowerCase();
      test = (n) => n.toLowerCase().includes(needle);
    }
    const i = assets.findIndex((a) => test(a.name));
    if (i >= 0) return i;
  }
  const i = assets.findIndex((a) => DOWNLOAD_EXT.test(a.name));
  return i >= 0 ? i : 0;
}

// ---------- Build one app ----------
async function buildApp(repo) {
  const meta = await readStoreJson(repo);
  if (meta.hidden) return null;

  const releases = await gh(`repos/${repo.full_name}/releases?per_page=30`);
  const published = releases.filter((r) => !r.draft);
  const usable = meta.includePrereleases ? published : published.filter((r) => !r.prerelease);
  const latest = usable[0] || published[0] || null;

  if (!latest && !config.showAppsWithoutReleases) return null;

  const totalDownloads = published.reduce(
    (sum, r) => sum + r.assets.reduce((s, a) => s + (a.download_count || 0), 0),
    0
  );

  let icon = rawUrl(repo, repo.default_branch, meta.icon);
  if (!icon) {
    for (const guess of ICON_GUESSES) {
      if (await fileExists(repo, guess)) {
        icon = rawUrl(repo, repo.default_branch, guess);
        break;
      }
    }
  }

  const assets = latest
    ? latest.assets.map((a) => ({
        name: a.name,
        size: a.size,
        downloads: a.download_count,
        url: a.browser_download_url,
      }))
    : [];

  const notes = latest?.body || '';
  const prettyName = repo.name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    id: repo.name.toLowerCase(),
    repo: repo.full_name,
    name: meta.name || prettyName,
    tagline: meta.tagline || repo.description || '',
    description: meta.description || repo.description || '',
    category: meta.category || 'App',
    tags: (repo.topics || []).filter((t) => t !== topic),
    icon,
    banner: rawUrl(repo, repo.default_branch, meta.banner),
    screenshots: (meta.screenshots || []).map((s) => rawUrl(repo, repo.default_branch, s)),
    requirements: meta.requirements || [],
    install: meta.install || null,
    featured: !!meta.featured,
    order: Number.isFinite(meta.order) ? meta.order : null,
    repoUrl: repo.html_url,
    releasesUrl: `${repo.html_url}/releases`,
    homepage: repo.homepage || null,
    stars: repo.stargazers_count || 0,
    language: repo.language || null,
    license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : null,
    createdAt: repo.created_at,
    updatedAt: latest?.published_at || repo.pushed_at,
    totalDownloads,
    release: latest
      ? {
          tag: latest.tag_name,
          name: latest.name || latest.tag_name,
          publishedAt: latest.published_at,
          prerelease: latest.prerelease,
          url: latest.html_url,
          notes: notes.length > MAX_NOTES ? notes.slice(0, MAX_NOTES) + '\n\n…' : notes,
          assets,
          primaryAsset: pickPrimaryAsset(assets, meta.download),
        }
      : null,
  };
}

async function pool(items, size, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return results;
}

// ---------- Main ----------
console.log(`Looking for apps owned by ${owner} with topic "${topic}"...`);
const allRepos = await ghAll(`users/${owner}/repos?type=owner&sort=pushed`);
const repos = allRepos.filter((r) => {
  const name = r.name.toLowerCase();
  if (exclude.has(name) || r.private) return false;
  return include.has(name) || (r.topics || []).map((t) => t.toLowerCase()).includes(topic);
});
console.log(`Found ${repos.length} app repo(s) out of ${allRepos.length}.`);

const built = await pool(repos, 4, async (repo) => {
  try {
    const app = await buildApp(repo);
    console.log(app ? `  + ${app.name} ${app.release?.tag || '(no release yet)'}` : `  - ${repo.name} skipped`);
    return app;
  } catch (e) {
    console.warn(`  ! ${repo.name} failed: ${e.message}`);
    return null;
  }
});

let manual = [];
try {
  manual = JSON.parse(await readFile(path.join(ROOT, 'manual-apps.json'), 'utf8'));
  if (manual.length) console.log(`Adding ${manual.length} app(s) from manual-apps.json.`);
} catch (e) {
  if (e.code !== 'ENOENT') throw new Error(`manual-apps.json is not valid JSON: ${e.message}`);
}

const apps = [...built.filter(Boolean), ...manual.map((m) => ({
  id: (m.id || m.name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  category: 'App', tags: [], screenshots: [], requirements: [], totalDownloads: 0,
  ...m,
}))];

apps.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

const out = {
  generatedAt: new Date().toISOString(),
  site: {
    owner,
    title: config.siteTitle || owner,
    subtitle: config.siteSubtitle || '',
    tagline: config.tagline || '',
    links: config.links || [],
    newBadgeDays: config.newBadgeDays ?? 21,
  },
  apps,
};

await mkdir(path.dirname(OUT_FILE), { recursive: true });
await writeFile(OUT_FILE, JSON.stringify(out, null, 2));
console.log(`Wrote ${apps.length} app(s) to ${path.relative(ROOT, OUT_FILE)}`);
