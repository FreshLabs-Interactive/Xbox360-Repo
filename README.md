# FreshLabs Interactive: Xbox 360 App Store

A download site for FreshLabs Xbox 360 homebrew, hosted free on GitHub Pages.

**You never edit this site to add an app.** It checks your GitHub account every 6 hours and lists every
repo tagged `xbox360-app`, with the download button pointing at that repo's latest Release.

---

## One-time setup (about 5 minutes)

1. **Create the repo.** On GitHub, create a new **public** repository under `FreshLabs-Interactive` named
   **`FreshLabs-Interactive.github.io`**. With that exact name the site lives at
   `https://freshlabs-interactive.github.io/`. (Any other name also works; the address becomes
   `https://freshlabs-interactive.github.io/<repo-name>/`.)
2. **Upload these files.** Upload everything in this folder, including the hidden `.github` folder, to the
   `main` branch. You can drag and drop on the repo's *Add file → Upload files* page. If the `.github`
   folder doesn't upload, create the file `.github/workflows/deploy.yml` by hand and paste its contents in.
3. **Turn on Pages.** Go to the repo's **Settings → Pages**. Under *Build and deployment → Source*, pick
   **GitHub Actions**.
4. **Run it once.** Go to the **Actions** tab → *Build and publish store* → **Run workflow**. After about a
   minute your site is live.

---

## Adding a new app (every time)

1. In the app's repo, click the ⚙️ next to **About** (top right of the repo page) and add the topic
   **`xbox360-app`**. Fill in the description while you're there, because it becomes the app's tagline.
2. Publish a **Release** (*Releases → Draft a new release*) and attach your build, for example
   `MyApp-v1.0.zip`. The first `.zip/.7z/.rar` file becomes the big Download button.
3. That's it. The site picks it up within 6 hours. To see it right away, open the store repo's
   **Actions** tab → *Build and publish store* → **Run workflow**.

Updating an app works the same way: publish a new release and the site switches to it.

### Make it look great (optional): `store.json`

Put a `store.json` file in the root of the **app's** repo to give it an icon, screenshots and more.
Every field is optional. See [`examples/store.json`](examples/store.json):

```json
{
  "name": "Fresh Launcher",
  "tagline": "A fast, clean launcher for your homebrew apps.",
  "category": "Utility",
  "icon": "store/icon.png",
  "banner": "store/banner.jpg",
  "screenshots": ["store/shot1.png", "store/shot2.png"],
  "requirements": ["RGH / JTAG or BadUpdate", "Aurora or FreeStyle Dash"],
  "featured": true
}
```

| Field | What it does |
|---|---|
| `name` | Display name (default: repo name, tidied up) |
| `tagline` | One-line description on the card (default: repo description) |
| `description` | Longer "About" text in the app's page. Markdown is allowed |
| `category` | Groups apps into filter tabs, e.g. `Game`, `Utility`, `Tool`, `Media` |
| `icon` | Path in the repo or full URL. Square PNG, 256×256 works well |
| `banner` | Wide image behind the app's header (1280×400 or so) |
| `screenshots` | List of image paths/URLs (16:9 looks best) |
| `requirements` | Shown as badges, e.g. `"RGH / JTAG"`, `"Aurora"` |
| `install` | Custom install steps (Markdown) if this app differs from the usual |
| `featured` | `true` puts it in the big spotlight at the top |
| `order` | Number to pin it near the front of the list (1 = first) |
| `download` | Which release file is the main download: text it contains (`"-full.zip"`) or a regex (`"/xex$/i"`) |
| `includePrereleases` | `true` lets beta releases be the main download (marked "Beta") |
| `hidden` | `true` hides the app without removing the topic |

**No icon?** If the repo has `icon.png` in the root (or `store/icon.png`, `.github/icon.png`, `assets/icon.png`),
it's used automatically. Otherwise the site makes a colored tile with the app's initials.

---

## Site settings: `store.config.json`

| Field | Meaning |
|---|---|
| `owner` | GitHub account to scan |
| `topic` | Topic that marks a repo as an app (`xbox360-app`) |
| `siteTitle`, `siteSubtitle`, `tagline` | Text at the top of the site |
| `links` | Extra buttons in the top bar, such as Discord, YouTube or Ko-fi |
| `includeRepos` | Repo names to list even without the topic |
| `excludeRepos` | Repo names to never list |
| `showAppsWithoutReleases` | `true` shows apps with no release yet as "Coming soon" |
| `newBadgeDays` | How long a release keeps its green **NEW** badge |

Apps hosted somewhere other than GitHub can go in `manual-apps.json`:

```json
[
  {
    "name": "Old Classic",
    "tagline": "An older app hosted elsewhere.",
    "category": "Game",
    "icon": "https://example.com/icon.png",
    "downloadUrl": "https://example.com/oldclassic.zip",
    "updatedAt": "2024-05-01T00:00:00Z"
  }
]
```

---

## Instant updates when you publish a release (optional)

The 6-hour refresh is usually enough. To make the store update the moment an app gets a release:

1. Create a fine-grained personal access token (GitHub → Settings → Developer settings) with access to the
   store repo only and the permission **Contents: Read and write**.
2. In each app repo, add it as an Actions secret named `STORE_DISPATCH_TOKEN`.
3. Copy [`examples/notify-store.yml`](examples/notify-store.yml) into the app repo at `.github/workflows/notify-store.yml`.

---

## Preview locally

```bash
GITHUB_TOKEN=<optional token> node scripts/build-apps.mjs   # writes site/data/apps.json
npx serve site                                               # or: python -m http.server -d site
```

## Files

```
.github/workflows/deploy.yml   builds the app list and publishes the site
scripts/build-apps.mjs         scans GitHub and writes site/data/apps.json
store.config.json              site settings
manual-apps.json               apps not hosted on GitHub (optional)
site/                          the website (index.html, styles.css, app.js)
examples/                      store.json and notify workflow to copy into app repos
```
