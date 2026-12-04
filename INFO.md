# INFO - CBH Youth Online - Web (Next.js)

> **For AI agents.** Project map for agents working in this repo: how it connects to the sibling repos, features, structure, setup, conventions and recent work. Humans: see `README.md`. Keep this file current - add to **Recent work** and update other sections whenever you change the repo.

- **Default branch: `main`** - unless the user names another branch, commit and push straight to `main` (it isn't protected). Cloud Claude sessions never open a PR (see AGENTS.md).
- **Find code via this file first**: check the project structure / features sections below before grepping the repo by hand.

The web app at **https://chuyenbienhoa.com** (also `www.`): the student community/forum for THPT Chuyên Biên Hòa (Hà Nam). It's built with Next.js 14 (App Router) and React 18. The UI text is in Vietnamese. All data comes from the Laravel API.

> Read **How the repos connect** and **Conventions** before changing auth, cookies or anything under `/admin`.

---

## Sibling repos

| Repo (local path) | What it is |
| --- | --- |
| [cbh-youth-online-api](https://github.com/tunnaduong/cbh-youth-online-api) | Laravel API at `https://api.chuyenbienhoa.com`, routes under `/v1.0/...`. Auth is Sanctum bearer tokens. Realtime is Reverb/Pusher. |
| [cbh-youth-online-next-js](https://github.com/tunnaduong/cbh-youth-online-next-js) | **This repo**: the main website, including the `/admin` dashboard. |
| [cbh-youth-online-mobile](https://github.com/tunnaduong/cbh-youth-online-mobile) | Expo / React Native app (iOS + Android). It opens some web pages in its in-app browser or in WebViews. |
| [cbh-youth-online-gift-shop](https://github.com/tunnaduong/cbh-youth-online-gift-shop) | Gift shop at `giftshop.chuyenbienhoa.com` (Next.js 16, TypeScript). It has no login of its own and reads this site's cookie. |

## How the repos connect

- **API base URL:** `NEXT_PUBLIC_API_URL`, the host only, e.g. `https://api.chuyenbienhoa.com`. Call paths include `/v1.0/...`. On the client it's used by `src/services/api/AxiosCustom.js`; on the server by `src/utils/serverFetch.js`, which falls back to the production URL. All client endpoint wrappers live in `src/app/Api.js`.
- **Auth:**
  - **What's stored:** a Sanctum token kept in the `auth_token` cookie, plus localStorage `TOKEN` and `CURRENT_USER`.
  - **Where the cookie is set:** `src/utils/cookies.js` (`setAuthCookie`). On `*.chuyenbienhoa.com` it sets `domain=.chuyenbienhoa.com`, so the gift shop and other subdomains share the login. It lasts 30 days and is `secure` only in production, so it still works on `http://localhost`.
  - **Server reads:** `serverFetch` reads the same cookie for SSR.
  - **Which token wins:** `getTokenFromAnywhere()` prefers the cookie over localStorage.
- **Handoff from the mobile app (`/auth/set-token`)**, `src/app/auth/set-token/page.js`:
  - `?code=<64 chars>` is a single-use code that expires after 60 seconds. The mobile app gets it from `POST /v1.0/web-session/handoff`. This page swaps it for a new web token via `POST /v1.0/web-session/redeem`, using plain `fetch`. It deliberately avoids axios: a bad code returns 401, and the axios 401 handler would sign out the existing web session.
  - `?access=` / `?refresh=` are used by the Google/Facebook OAuth callbacks (`src/app/login/{google,facebook}/callback/route.js`).
  - `?return=` only accepts same-site paths. `//host` and `/\host` are rejected (open-redirect fix).
- **App mode (`?app=true`):** `src/utils/appMode.js` `isInApp()` remembers the flag in sessionStorage (`cbh_app_mode`) for the whole session. The mobile WebView also sets the flag before every page load. In app mode the site hides:
  - the web splash (`LoadingWrapper`)
  - the "open in app" banner (`AppBanner`)
  - in admin: "Về trang chủ" (back to home), the theme toggle, and the avatar dropdown (Trang chủ / Đăng xuất)

  The games and quiz pages (`src/app/explore/...`) still check `?app=true` directly.
- **Theme from the app:** the mobile WebView writes localStorage `theme` (`light`/`dark`) before the page loads. `src/contexts/themeContext.js` reads it.
- **Realtime:** `src/lib/echo.js` (Laravel Echo + pusher-js, configured by the `NEXT_PUBLIC_REVERB_*` variables). Web push uses `public/sw.js` and `src/utils/pushNotifications.js`; see `WEB_PUSH_NOTIFICATIONS.md`.

## Features (from `src/app`)

| Area | Routes / notes |
| --- | --- |
| Home / feed | `/` (home feed, `components/home`), `/feed` |
| Forum | `/forum/[forumId]/[subforumId]`; posts at `/[username]/posts/[id]-[slug]` (related posts under the comments: `components/forum/RelatedPosts.js`) |
| Composer | `/composer`: rich editor (TipTap, mentions, slash commands, image compression) |
| Profiles | `/[username]`, `/[username]/[tab]`. Discord-style profile theme: frames, effects, name styles, points milestones (`src/lib/profileTheme.js`, `src/lib/nameFonts.js`) |
| Chat | `/chat` (private and group chat, realtime), `/invite/[token]` (group invite) |
| Ads | `/admin/ads` (`src/app/admin/ads/page.js`), `src/components/ads/ManagedAd.js` (API-backed with Adsterra fallback), `src/components/ads/AdSlot.js`, `src/components/ads/AdBlockerModal.js` (adblocker notice popup), `src/data/ads.js` |
| Stories | `src/components/stories` (viewer, overlays in `src/lib/storyOverlays.js`) |
| Explore | `/explore`, `/explore/games` (+`[slug]`), `/explore/quiz` (+`custom`), `/explore/study-materials` (+`[id]`, `upload`), `/explore/universities`, `/explore/timetable` (class timetable, `src/lib/timetable.js`), `/explore/lookup` (+`thpt`, `grade-10`, `grades`), `/explore/ranking`. Shared sidebar helper: `getExploreSidebarItems()` in `src/data/exploreFeatures.js` (includes a "Quay lại diễn đàn" back button to `/`) |
| Donate | Floating "Ủng hộ" button bottom-right on every page (`src/components/donate/DonateButton.js`): SePay QR, no points |
| Points & money | `/wallet` (+`deposit`, `withdraw`; SePay QR, see `SEPAY_*.md`), `/guide/points`, `/explore/ranking` (legacy `/users/ranking` redirects permanently in `next.config.mjs`) |
| Print requests | `/explore/print-requests` (user page: submit documents, track status; linked from Explore, `EXPLORE_FEATURES`), `/admin/print-requests` (staff list, `ResourceTable`), `/admin/print-requests/[id]` (preview + print the document, status actions, timeline) |
| Shop | `/shop` (the main gift shop is the separate repo) |
| Search / saved / archives | `/search`, `/saved`, `/my-archives` |
| Lookup | `/explore/lookup` (picker; Explore's "Tra cứu điểm thi" points here), `/explore/lookup/thpt` (Ninh Bình graduation exam, captcha), `/explore/lookup/grade-10` (Ninh Bình grade 10 entrance), `/explore/lookup/grades` (Chuyên Biên Hòa semester grades). Legacy `/lookup` and `/lookup/*` redirect permanently to `/explore/lookup` and `/explore/lookup/*` in `next.config.mjs`. Shared shell: `components/lookup/LookupShell.js` |
| Content pages | `/youth-news`, `/jobs`, `/ads`, `/about`, `/contact`, `/help` (+`[categorySlug]`), `/policy/{forum-rules,privacy,terms}`, `/feedback`, `/confession` (`/cfs` & `/confessions` redirect permanently to `/confession`; anonymous submission to CBH Youth Online Facebook page, linked from left sidebar & Explore) |
| Account | `/login` (+ Google/Facebook OAuth, two-factor code step), `/register`, `/password/reset`, `/email/verify`, `/settings` (+`appearance`; the Account tab holds two-factor settings and logged-in devices, `src/components/settings`), `/unsubscribe`, `/auth/{set-token,complete}` |
| Links | `/link/[token]` (outbound-link warning page; the token is the URL in base64url, shared format with the app), `/open/[type]/[value]` (app deep-link opener), `/api/link-preview` (OG preview cards) |
| Share cards (OG image) | `/api/og/post/[id]`, `/api/og/profile/[username]`, `/api/og/page?title=&description=&label=`: 1200x630 images made with `next/og` (`src/app/api/og`, helpers in `src/lib/og`), set as `openGraph.images` / `twitter.images` in each page's `generateMetadata` through `getOgImageURL()` (`src/utils/seo.js`) |
| MCP server (LLMs) | `/api/mcp` (`src/app/api/mcp/route.js`, `src/lib/mcp/{client,tools,server}.js`, docs in `MCP.md`): Streamable HTTP JSON-RPC 2.0 MCP server so Claude Code and other LLMs can browse, search, publish Markdown posts, comment/reply, edit, delete, and vote using a Sanctum bearer token |
| Easter egg | `/egg` (rewritten to `public/egg.html` in `next.config.mjs`) |
| Admin | `/admin/*`: dashboard, posts, comments, moderation, confessions (`/admin/confessions`), reports, student/class violation reports (`/admin/violations`), users (incl. creating an account by hand), student verifications, deposits, withdrawals, feedback, messages, notifications, study materials, shop (categories, products, orders) |

### How admin sign-in works
- `src/app/admin/AdminShell.js` checks the sessionStorage flag `cbh_admin_session`. Without it, it redirects to `/admin/login?next=<path>`.
- `/admin/login` (`src/app/admin/login/page.js`) has two paths:
  - **If an `auth_token` cookie already exists:** it sets the flag and goes to `next`, which must be an `/admin…` path. This doesn't check the role; the API's admin endpoints are what enforce it.
  - **The login form:** it signs in and requires an admin or a teacher (`isStaffRole`, `src/utils/roles.js`) - teachers have the same rights as admins, as in the API.

## Project structure

```
src/
├── app/                  # App Router routes (see Features). Api.js = all client API calls
│   ├── admin/            # Admin dashboard (antd). AdminShell.js = layout/nav/auth gate, _components/ = ResourceTable, ModerationActions (warn / remove content), charts
│   ├── auth/set-token/   # Login handoff (OAuth callbacks + mobile ?code=)
│   └── api/              # Route handlers: link-preview (OG cards), og/* (share cards), mcp (Streamable HTTP MCP server for LLMs)
├── components/           # UI by area: chat, forum, home, profile, stories, wallet, shop, settings, modals, ui (shadcn-style), maintenance
│   ├── AppBanner.js      # "Open in app" banner (hidden in app mode)
│   └── LoadingWrapper.js # Initial web splash (hidden in app mode)
├── contexts/             # Auth, Chat, ForumData, Notification, TopUsers, theme; provider/ holds the providers
├── hooks/                # Composer, mention/slash input, view tracking, service worker, useIsDarkMode
├── layouts/              # DefaultLayout, HomeLayout, HelpCenterLayout
├── lib/                  # echo.js (realtime), deepLink.js, profileTheme, nameFonts, storyOverlays, mentionMarkdown
├── services/api/         # AxiosCustom.js (instance + interceptors), ApiByAxios.js (get/post/put/patch/delete)
├── utils/                # cookies.js (auth cookie), appMode.js, serverFetch.js, savedAccounts.js (account switcher), clientInfo.js (device headers), twoFactorDevice.js (remembered-device cookie), externalLink, linkPreview, seo, pushNotifications…
└── data/                 # Static content: help articles, explore features, onPageSeo.js (PDF meta/HTML overrides for key routes)
public/                   # sw.js (push), egg.html, images, robots.txt, ads.txt
e2e/                      # Playwright: smoke.spec.ts, routes.spec.ts (every static route must render)
.well-known/              # apple-app-site-association (iOS universal links; served as JSON via vercel.json/netlify.toml)
.cursor/rules/            # api-routes.mdc = snapshot of the API route list (handy reference)
```

## Setup

The repo uses **npm**: there's a `package-lock.json`, CI runs `npm ci`, and `.npmrc` sets `legacy-peer-deps=true`. CI uses Node 22. `postinstall` runs `patch-package`, though there's currently no `patches/` folder.

```bash
npm install
cp .env.example .env.local
npm run dev          # http://localhost:3000
npm run build && npm start
npm run lint         # next lint (also enforced during build: ignoreDuringBuilds=false)
npm run test:e2e     # Playwright; builds and starts the app on 127.0.0.1:3000 itself
```

The first time, run `npx playwright install chromium` before `test:e2e`.

### Environment variables (`.env.example`)
| Var | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | API host, e.g. `https://api.chuyenbienhoa.com` (no `/v1.0`) |
| `NEXT_PUBLIC_HIDE_LOADING` | `true` turns off the initial splash |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI` | Google OAuth |
| `NEXT_PUBLIC_FACEBOOK_CLIENT_ID/SECRET/REDIRECT_URI` | Facebook OAuth |
| `NEXT_PUBLIC_REVERB_APP_KEY/HOST/PORT/SCHEME` | Realtime (Reverb) |

`next.config.mjs` lists the image hosts allowed by `next/image` (`api.chuyenbienhoa.com`, `cbh-youth-online-api.test`) and the `/egg` rewrite.

## Deploy and branch rules
- It deploys on **Vercel** (several projects: `cbh-youth-online-next-js`, `cbhonline`, `cbhtest`) and on a **Netlify** preview (`chuyenbienhoa`).
- **`main` is not protected** (branch protection was removed, 2026-11). Commit and push straight to `main`; no pull request, no required review. Cloud Claude sessions must never open a PR (rule at the top of AGENTS.md).
- Each push to `main` still runs the **Playwright E2E** workflow (`.github/workflows/e2e.yml`) and deploys on Vercel - nothing blocks the push, so run `npm run lint` (and `npm run build` when you can) before pushing, and check the run afterwards.

## Conventions
- **Commits:** conventional style, with the message body in **Vietnamese**, e.g. `feat(auth): …`, `fix(admin): …`.
- **Styling:** Tailwind (`dark:` variants; dark mode comes from a `dark` class on `<body>` set by `themeContext`). The admin uses **antd 5** with `ConfigProvider` + `vi_VN`. Also used: Radix/shadcn-style `components/ui`, lucide/antd icons.
- **API calls:** go through `src/app/Api.js` → `ApiByAxios` → `AxiosCustom`.
  - **Request interceptor:** adds `Authorization: Bearer <cookie or localStorage token>`, plus `X-Socket-Id` for Echo `toOthers()`.
  - **On a 401:** removes the dead token from `SAVED_ACCOUNTS`. If that token is still the active one, it clears `TOKEN`, `CURRENT_USER` and the cookie, then redirects to `/login`. So never send a request whose expected failure is a 401 (like redeeming a code) through axios.
  - **When the API is unreachable:** it shows the maintenance screen (`components/maintenance`). A request whose 5xx means a slow third party rather than our API passes `skipApiDown: true` in its axios config (e.g. `aiImportTimetable`).
- **Admin rights:** `admin` and `teacher` are equal - check with `isStaffRole(role)` (`src/utils/roles.js`), never `role === "admin"`.
- **SSR data:** use `src/utils/serverFetch.js`. It forwards the cookie token.
- **New static routes:** add them to `e2e/routes.spec.ts`.
- **Client-only checks** (`window`, sessionStorage, app mode) belong in a `useEffect` so hydration matches the server render.

## Design system

**Mandatory for every new or changed page or component.** This is how the site looks today; build from it instead of inventing a look. The class strings below are copied from the code - when in doubt, open the reference file and copy from there.

The site carries two generations of styling. **New work follows the current one**: the navbar (`components/include/navbar.js`, `navStyles.js`), the sidebar (`components/layout/SidebarNav.js`), the home page (`components/home/*`, start with `HomeCard.js`) and the account-security blocks (`components/settings/DeviceSessions.js`, `PasskeySettings.js`, `TwoFactorSettings.js`). Older pages (the post page's `post-container shadow-lg rounded-xl`, `long-shadow`, the `components/ui/PrimaryButton.js` family from the Laravel starter, Bootstrap-like classes in `globals.css` such as `.modal`, `.row`, `.col-md-*`) still work but are **not** a model: don't copy them into new code, and when you rework one of those areas move it to the current look.

### Foundations

- **Stack**: Tailwind 3 (`tailwind.config.js`, `darkMode: "class"`) for layout and almost all styling; **antd 5** for controls and overlays; **lucide-react** for icons; a few Radix/shadcn-style pieces in `components/ui`. Global CSS lives in `src/app/globals.css`.
- **Font**: Inter everywhere (`* { font-family: "Inter" }`, antd `fontFamily` token). Name styles (`StyledName`) are the only other fonts.
- **Brand green**: `#319527` = Tailwind `primary-500` (scale `primary-50 #f3fbf2`, `100 #e3f8e0`, `200 #c7f0c2`, `300 #9ae392`, `400 #65cd5b`, `500 #319527`, `600 #287421`, `700 #245c1f`) = antd `colorPrimary`. Write `primary-500`, not `[#319527]` and not `green-600`.
- **Custom greys**: `gray-600` is `#585858` and `gray-700` is `#3C3C3C` (overridden in the Tailwind config), so `dark:bg-gray-700` equals the dark card colour. Prefer the `neutral-*` names for dark mode in new code.

### Colours (light → dark pairs)

| Role | Classes |
| --- | --- |
| Page background | set on `<body>`: `#F8F8F8` light, `#2c2f2e` dark (`.dark` rule in `globals.css`). Don't paint page-sized wrappers. |
| Card / panel | `bg-white dark:!bg-[var(--main-white)]` (`--main-white` is `#3c3c3c` in dark) - or `dark:bg-neutral-700` for a card inside a settings panel |
| Inset box inside a card | `bg-gray-50 dark:bg-neutral-800` |
| Neutral fill (icon holder, chip, thumbnail placeholder, skeleton bar) | `bg-gray-100 dark:bg-neutral-600` (`dark:bg-neutral-700` when it sits on the page rather than on a card); skeleton bars `bg-gray-200 dark:bg-neutral-600` |
| Border | cards `border-gray-200 dark:border-neutral-600` (home cards use `border-[#EBEFEA]`); dividers `divide-gray-100`/`divide-gray-200` + `dark:divide-neutral-600`; form controls `border-gray-300 dark:border-neutral-500` |
| Text - primary | `text-gray-900 dark:text-white` (or `dark:text-neutral-100`) |
| Text - body | `text-gray-700 dark:text-gray-300` |
| Text - secondary / hint | `text-gray-500 dark:text-gray-400` (or `dark:text-neutral-400`) |
| Text - icon, muted | `text-gray-400 dark:text-neutral-400` |
| Green text / link | `text-primary-500 hover:text-primary-600 dark:text-[#6bcf60] dark:hover:text-[#86dc7c]` - `primary-500` is too dark on the dark surfaces, always add the lighter green |
| Green fill | `bg-primary-500 hover:bg-primary-600` with `text-white` (the code writes `!text-white` on a `<Link>` so global link rules can't override it) |
| Green tint (hover of an outline button, soft badge) | `bg-primary-50 dark:bg-[#2b3a2a]`, text `text-primary-600 dark:text-[#86dc7c]` |
| Success badge | `bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300` |
| Error text | `text-red-500` (`dark:text-red-400` on large blocks); destructive buttons are antd `danger` |
| Warning text | `text-amber-600 dark:text-amber-400` |
| Hover on a row / ghost button | `hover:bg-gray-100 dark:hover:bg-neutral-700` |

**Dark mode rule**: every colour class needs its `dark:` partner - a background, border or text colour without one is a bug. The `dark` class is on `<body>` (set by `src/contexts/themeContext.js`; settings are light / dark / auto), so `dark:` utilities can't style `<body>` itself. antd follows the same theme through `AntdProvider` (`resolvedTheme` → `darkAlgorithm`); when JS needs to know, use `useTheme().resolvedTheme` or `useIsDarkMode()` (`src/hooks/useIsDarkMode.js`), never `theme === "dark"` (it can be `"auto"`).

### Layout and responsive rules

- Shell: `HomeLayout` = fixed navbar (`h-[69px]`, `bg-white/90 backdrop-blur-xl`, `dark:bg-[#2c2f2e]/90`, bottom border) + left sidebar (only from `xl`) + content (`mt-[4.3rem]` below the navbar) + right sidebar + footer; `DefaultLayout` = the navbar and the content only. Sticky side content sits at `lg:top-[88px]`.
- Content widths: home `mx-auto w-full max-w-[1240px]`; feed and post column `md:max-w-[775px] mx-auto w-full`; settings-style pages `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8`; a form column inside a section `max-w-sm`.
- Page gutters: `px-3 sm:px-4`; vertical rhythm between cards `space-y-4 sm:space-y-5` / `gap-4 sm:gap-5`.
- Breakpoints (mobile first): `xs` 475px (custom), `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536. What changes where: `sm` loosens padding and shows button labels; `md` switches the post layout to a row; `lg` shows the navbar search field and the two-column home grid (`lg:grid-cols-[minmax(0,1fr)_320px]`); `xl` shows the left sidebar and hides the mobile menu / "create" button.
- Every page must work at 360px wide: stack with `flex-col` first, add `min-w-0` + `truncate` / `break-words` to text beside fixed-size items, wrap action rows with `flex-wrap gap-2`, never give a fixed width without a `max-w-full`. Wide tables scroll inside their own box.
- Pages opened by the mobile app (`isInApp()`, `src/utils/appMode.js`) hide site chrome that makes no sense there - keep that working when you add header or account UI.

### Shapes, spacing, shadows

- **Radii**: cards and large panels `rounded-2xl`; buttons, inputs, nav items, list rows, thumbnails and inset boxes `rounded-xl`; small controls and menu items `rounded-lg`; chips, badges, avatars and icon buttons `rounded-full`. (antd controls keep their own radius; add `shape="round"` for a pill button.)
- **Spacing**: card padding `p-4 sm:p-5`; expandable-card header `p-4`; rows `py-2.5`-`py-4` with `gap-3`; icon + text `gap-2`/`gap-3`; chips `px-2.5 py-0.5`; section blocks inside a settings tab are separated by `mt-8 pt-8 border-t border-gray-200 dark:border-gray-700`.
- **Shadows**: cards are flat - border plus at most `shadow-[0_1px_3px_rgba(16,24,40,0.04)]`. `shadow-sm` for a raised button, `shadow-lg` only for popovers and dropdown menus. No `long-shadow` on new work.

### Typography

| Use | Classes |
| --- | --- |
| Page title | `text-3xl font-bold text-gray-900 dark:text-white` (subtitle `mt-2 text-gray-600 dark:text-gray-400`) |
| Settings tab title | `text-lg font-semibold` |
| Section / block title | `text-base font-semibold text-gray-900 dark:text-white` |
| Card header (home) | `text-[15px] font-semibold text-gray-900 dark:text-neutral-100`, with an 18px lucide icon in `text-primary-500` (`SectionHeader` in `HomeCard.js`) |
| Row / item title | `text-sm font-medium` (`text-[15px] font-semibold leading-snug` for a post title in a list) |
| Body, hints | `text-sm text-gray-500 dark:text-gray-400` |
| Meta, timestamps, chips | `text-xs` or `text-[12px]`/`text-[13px]`; chips `text-xs font-medium` |
| Form label | `block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2` |
| Long-form content (posts, help) | `prose dark:prose-invert` via `components/ui/MarkdownRenderer.js` |

Weights: `font-medium` (default emphasis), `font-semibold` (titles, buttons), `font-bold` (page titles, counters). Truncate single lines with `truncate`, multi-line with `line-clamp-2`.

### Components

- **Card**: use `HomeCard` (`components/home/HomeCard.js`): `rounded-2xl border border-[#EBEFEA] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-neutral-600 dark:!bg-[var(--main-white)]` + `p-4 sm:p-5`. With a header use `SectionHeader` (icon, title, optional "Xem tất cả" link).
- **List inside a card**: `divide-y divide-gray-100 dark:divide-neutral-600`, rows `flex items-center gap-3 py-3`.
- **Expandable item card** (`DeviceSessions.js`): `<li className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-neutral-600 dark:bg-neutral-700">`, header is a real `<button type="button" aria-expanded aria-controls>` with `flex w-full items-center gap-3 p-4 text-left`; icon holder `h-12 w-12 rounded-full bg-gray-100 dark:bg-neutral-600` with a `h-6 w-6 text-primary-500 dark:text-[#6bcf60]` icon; body `px-4 pb-4` with an inset box `rounded-xl border border-gray-200 bg-gray-50 px-3.5 dark:border-neutral-600 dark:bg-neutral-800`.
- **Chips / badges**: `rounded-full px-2.5 py-0.5 text-xs font-medium` + neutral `bg-gray-100 text-gray-700 dark:bg-neutral-600 dark:text-neutral-200` or success `bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300`. Counter badge on an icon: `NAV_BADGE_CLASS`.
- **Buttons - when to use which**:
  - Inside forms, settings, dialogs and admin: **antd `Button`** - `type="primary"` for the one main action, default for secondary, `danger` for destructive, `type="link"` for an inline text action, `loading={busy}` while it runs, `block` / `shape="round"` as needed. Pair buttons in `flex flex-wrap gap-2`.
  - Navigation and page chrome (navbar, sidebar, home cards): plain `<Link>` / `<button>` with Tailwind - filled `flex h-10 items-center gap-1.5 rounded-xl bg-primary-500 px-4 text-sm font-semibold !text-white shadow-sm transition-colors hover:bg-primary-600`; outline / "load more" `rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-primary-500 transition hover:bg-primary-50 disabled:opacity-60 dark:border-neutral-600 dark:text-[#6bcf60] dark:hover:bg-[#2b3a2a]`; ghost `h-10 rounded-xl px-3.5 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-neutral-200 dark:hover:bg-neutral-700`; round icon button `NAV_ICON_BUTTON_CLASS`.
  - Not the `components/ui/PrimaryButton.js` / `SecondaryButton.js` / `DangerButton.js` set (grey, uppercase - legacy).
- **Nav item** (`SidebarNav.js`): `flex items-center gap-3 rounded-xl px-4 py-2.5 text-[15px] font-medium transition-colors`; active `bg-primary-500 !text-white shadow-[0_4px_12px_rgba(49,149,39,0.28)]`; idle `text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-white`; set `aria-current="page"`.
- **Forms**: antd `Input`, `Input.Password`, `Select`, `Switch`, `Checkbox`, `DatePicker` (40px high, transparent background, themed border - configured once in `AntdProvider`, don't restyle per use). Label above (class in the table), help text below as `mt-1 text-xs text-gray-500 dark:text-gray-400`, error below as `mt-1 text-xs text-red-500` (or `components/ui/InputError.js`). Keep a form column to `max-w-sm`. A setting with a switch: `flex items-center justify-between py-3`, text block `min-w-0`, `<Switch className="ml-4 flex-shrink-0" />`.
- **Search field** (navbar): `h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-16 text-sm placeholder:text-gray-400 focus:border-primary-400 focus:ring-2 focus:ring-primary-100` + dark pair.
- **Modals / drawers**: antd `Modal` (`className="custom-modal"` for the compact padding and top offset defined in `globals.css`) and `Drawer`; their dark colours come from `AntdProvider`. Don't build overlays by hand.
- **Avatars**: `UserAvatar` (`HomeCard.js`) - round, `border border-gray-100 bg-gray-200 dark:border-neutral-600`, wrapped in the user's avatar frame when a `theme` is passed (`components/profile/UserAvatar.js`, or `AvatarFrameWrap` around an existing avatar). The frame overflows the avatar a little, so its parent must not be `overflow-hidden`.
- **User names - one line, always**: wherever a user's name is shown and the API sends their theme (`profile_theme`, or `theme` on the profile itself), draw it with **`UserName`** (`components/profile/UserName.js`): `<UserName name theme verified>{trailing}</UserName>`. It renders the name in the user's name style (`StyledName`: font + effect, **always visible, never hover-only**), then the Pro name icon (`NameIcon`, glyph from the API's `name_icon_emoji`), the verified tick (`ui/Badges`, `primary-500`) and any trailing children (tier badge, role chip).
  - The row is `inline-flex min-w-0 items-center`: **only the name truncates** (`truncate`, ellipsis); the icon, the tick, the trailing children and neighbouring metadata (date, counters) are `flex-shrink-0` siblings, so nothing wraps under the name or gets cut off - on mobile too. The parent must let it shrink: give it `flex min-w-0 items-center` (and `min-w-0` up the chain). Never put `line-clamp-*`, `break-words` or a block wrapper on a name beside a tick.
  - `@username` goes through **`StyledUsername`** (plain unless the theme says `username_style: "name"`).
  - The signed-in user's own theme comes from `useOwnProfileTheme(currentUser)` (`src/hooks`), which the appearance editor updates on save - use it for anything drawn from `currentUser` (navbar, composer, optimistic items).
  - The name icon is decoration (`aria-hidden`, no background, never green) and must never look like the verified tick. Don't put it inside `StyledName` (gradient effects make its content transparent).
  - A list whose API response has no theme stays plain - don't guess one.

### Feedback

- **Result of an action**: antd `message.success(...)` / `message.error(...)` (`message.warning` / `message.info` when that's what it is). Error text: `error.response?.data?.message || "Có lỗi xảy ra."` - the API answers in Vietnamese, the site's language.
- **Confirm before destructive actions**: antd `Popconfirm` on the button (`title`, optional `description`, `okText`, `cancelText="Hủy"`), or `Modal.confirm` when there is more to explain. Both get the theme through `AntdProvider`'s `holderRender`.
- **Inline errors** under the field while the user is still in the form; a `message` for the outcome.

### Loading, empty and error states

- **Lists and cards**: skeletons shaped like the content - `animate-pulse` wrappers with `rounded bg-gray-200 dark:bg-neutral-600` bars (`LatestPosts.js`, `RankingCard.js`, `components/home/skeletonPost.js`), or antd `Skeleton`.
- **Media** (images, videos, embeds): put the `media-loading` class on the `<img>` / `<video>` or on a wrapper behind it (shimmer defined in `globals.css`; `MediaLoadingWatcher` removes it once loaded). `.iframe-wrapper` shimmers by itself. Give media a fixed box (`aspect-video`, explicit height) so nothing jumps.
- **A small block that is loading**: a hint line `Đang tải...` in the secondary text style; **a button**: antd `loading`; **a refresh icon**: `animate-spin`. antd `Spin` only for a full panel with no meaningful skeleton.
- **Empty**: one centred line `py-10 text-center text-sm text-gray-500 dark:text-neutral-400` (antd `Empty` in admin tables).
- **Error**: the same line saying what failed and what to do ("Hãy tải lại trang."), `text-red-500` only for an error the user caused.

### Icons

**lucide-react** for all new icons: `h-4 w-4` inside buttons and chips, `h-[18px] w-[18px]` in card headers and detail rows, `h-5 w-5` in lists, `h-6 w-6` in a 48px holder, `h-[21px]`-`h-[22px]` in the navbar; colour by text class (`text-gray-400`, `text-primary-500 dark:text-[#6bcf60]`), `flex-shrink-0` beside text. `@ant-design/icons` only inside antd-heavy admin screens. `react-ionicons` and `react-icons` exist in older components - don't add new uses.

### Motion

`transition-colors` (or `transition`) on anything with a hover state; `animate-pulse` for skeletons; `animate-spin` for a running refresh. Nothing else moves by default - no entrance animations on new content. The shimmer respects `prefers-reduced-motion`.

### Language and accessibility

- **All UI text is Vietnamese**, written in the code (there is no i18n layer). Match the existing voice: short, sentence case, "bạn". Dates: `dayjs(...).format("HH:mm DD/MM/YYYY")`.
- Use real elements: `<button type="button">` for actions, `<Link>` for navigation, headings in order (`h1` page, `h2` card, `h3` block). Icon-only buttons need `aria-label` (Vietnamese) or an `sr-only` label; toggles and expanders need `aria-expanded` / `aria-controls`; images need `alt` (empty for decoration).
- Client-only values (`window`, storage, theme, app mode) are read in `useEffect` so the server render matches.

### Keeping this section true

Every new or changed page or component must follow this section. If the part you touch is in the older style, bring it in line. When a deliberate, large redesign changes these rules (new card style, new palette, new navigation), **update this section in the same commit** - it must always describe the site as it is, not as it was.

## Recent work (newest first, as of 2026-12)

- **CBH Forum MCP server + OAuth 2.1 login & consent (`/api/mcp`, `/oauth/authorize`)** (`src/app/api/mcp/route.js`, `src/lib/mcp/{client,tools,server,oauth}.js`, `src/app/.well-known/{oauth-protected-resource,oauth-authorization-server}/route.js`, `src/app/api/oauth/{register,approve,token}/route.js`, `src/app/oauth/authorize/{page,AuthorizeClient}.js`, `e2e/routes.spec.ts`, `MCP.md`): added a stateless Streamable HTTP JSON-RPC 2.0 MCP server (16 tools incl. `cbh_create_account`, `cbh_create_post`, `cbh_create_comment`) with full MCP OAuth 2.1 + PKCE (`S256`) + RFC 7591 Dynamic Client Registration + RFC 9728/8414 discovery and a Vietnamese consent UI at `/oauth/authorize` (auto-redirecting guests through `/login?continue=...`). Unauthenticated `POST /api/mcp` returns `401` with `WWW-Authenticate: Bearer resource_metadata=...` so Claude Code and other MCP clients automatically open the CBH login/consent flow on Authenticate; direct `Authorization: Bearer <sanctum_token>` headers remain supported.
- **Settings: fix transparent submit buttons** (`src/app/settings/SettingsClient.js`; eslint verified): antd `Button` components for "Cập nhật tài khoản", "Cập nhật hồ sơ", "Cập nhật thông báo", "Xóa vĩnh viễn tài khoản", and "Gửi lại thư xác minh" were passing invalid HTML `type="submit"` / `type="button"` props instead of antd `type="primary"` (+ `danger` for account deletion) and `htmlType="submit"` / `"button"`, causing antd 5 to render `.ant-btn` with `background: transparent` and white text on a white background. Switched them to proper antd primary/danger solid buttons (`colorPrimary: #319527`).
- **Silent web telemetry, audit-log device inspection & original confession preservation** (`src/utils/clientTelemetry.js`, `src/utils/clientInfo.js`, `src/app/confession/ConfessionClient.js`, `src/app/feedback/FeedbackClient.js`, `src/app/admin/audit-logs/page.js`, `src/app/admin/confessions/page.js`): `clientTelemetry.js` silently collects persistent `cbh_cid` (localStorage + shared cookie), `cbh_sid` / visit count, synchronous hardware/WebGL/canvas fingerprint, AudioContext hash, high-entropy UA-CH, screen/network/battery/storage hints, and non-secret `account_hints`; `clientInfo.js` attaches compact `X-Client-Id`, `X-Device-Fingerprint`, `X-Client-Timezone`, `X-Client-Locale`, `X-Client-Screen` headers on every axios request; `ConfessionClient` and `FeedbackClient` send full `client_meta` & `device_info`. `/admin/audit-logs` adds a `Thiết bị / IP` column, `platform` filter, search by IP/UA/fingerprint, and a `Thiết bị & Log` modal panel (with logged-in account details); `/admin/confessions` displays `FP`/`CID`/`Có TK lưu` tags, logged-in sender info, and an admin-only **"Nội dung gốc người dùng gửi"** panel (with copy/restore, never published to Facebook).
- **Confession Device info logging & admin table column** (`src/app/confession/ConfessionClient.js`, `src/app/admin/confessions/page.js`): `ConfessionClient` now sends `device_info` and full `client_meta` (user-agent, OS/browser, screen/viewport/DPR, hardware/network hints, timezone, language, referrer/URL, UA-CH) when submitting to `POST /v1.0/confessions`; `/admin/confessions` adds a `Device info` column (platform, logged-in user link or guest, IP, device summary, UA) and a full `Device info & Log người gửi` inspection block with copyable JSON inside the review modal.
- **[AI] badge for Yoyo AI** (`StaffBadge.js` kind `ai`, `getStaffBadge`, `NameIcon.js`; not run in a browser): a violet "AI" pill after the name of any author whose `profile_theme` has `is_ai: true` (API `forAuthor`), everywhere `NameIcon` is drawn; it wins over a `role` prop since the AI account's role is `user`. The profile page maps the API's `profile.is_ai` to `role: "ai"` (`staffBadgeForRole` accepts it). Its verified tick comes from the API (`profile.verified`). Yoyo AI now also answers comments that reply to it or tag `@yoyo.ai` (API `GenerateCommentAiReply`); it shows up in the comment @-suggestions.
- **[QTV] / [GV] badges after admins' and teachers' names everywhere** (`src/components/ui/StaffBadge.js`, `NameIcon.js`, `UserName.js`, `getStaffBadge` / `staffBadgeForRole` in `src/lib/profileTheme.js`, `ProfileClient.js`; eslint only, not run in a browser): `NameIcon` draws a small pill after the name icon - red "QTV" when the user's `profile_theme` has `is_admin: true`, blue "GV" for `is_teacher: true` (sent by the API's `forAuthor`) - so every place drawing `UserName` / `NameIcon` (feed, posts, comments, chat, notifications, stories, ranking, search…) shows it. `UserName` / `NameIcon` take a `role` prop that overrides the flags - the profile page passes `profile.role` (its `theme` comes from `forDisplay`, which has no flags).
- **Donate button in the bottom-right corner** (`src/components/donate/DonateButton.js`, mounted in `ClientProviders.js`; eslint only, checked on prod): a small round heart button (label "Ủng hộ" slides out on hover) opens an antd `Modal` with amount presets (20k-200k or any amount), a SePay QR to the same account as `/wallet/deposit` (`NEXT_PUBLIC_SEPAY_ACCOUNT_NO` / `_BANK_NAME`), and copyable account number + transfer content `UNG HO CBH YOUTH ONLINE`. That content has no `MW` code or 6+ digit number, so the API's SePay webhook ignores it - donations never become points. The small X hides the button for 7 days (localStorage `cbh_donate_hidden_until`). Hidden in app mode and on `/admin`, `/chat`, `/explore/games/*`, `/wallet`, `/auth`, `/egg` (`HIDDEN_PREFIXES`). It hides while the chat widget (same corner) is open. For guests the "Tham gia cộng đồng" bar (`BottomCTA.js`) publishes its height as `--bottom-cta-offset` on `<html>` and the button sits above it.
- **Auth: prevent `Turnstile` from destroying active interactive widget & surface widget error codes** (`src/components/auth/Turnstile.js`; Node-verified): separated `interactiveOpen` from `forceAlways` so `before-interactive-callback` opens the Cloudflare checkbox without triggering `useEffect` cleanup (`window.turnstile.remove`), surfaced Cloudflare error codes + reload button when visible mode errors (`error-callback`/`timeout-callback`/`unsupported-callback`), and auto-reset expired widgets in `take()`. (Note: production also requires `NEXT_PUBLIC_TURNSTILE_SITE_KEY` configured & redeployed in Vercel.)

- **App WebView: a dead token no longer bounces through the login form and the maintenance screen** (`AxiosCustom.js`, `utils/appMode.js` `tellAppSignedOut()`, `components/maintenance/MaintenanceGuard.js`): on a 401 inside the app's own WebView (`window.ReactNativeWebView`) the token is still cleared, but instead of `location.href = "/login"` the page posts `cbh:signed-out` and the app hands a fresh session over (one reload). Elsewhere the `/login` redirect is unchanged. `MaintenanceGuard` ignores "API down" while the page is being left (`pagehide`/`beforeunload` - cut-off requests look like a dead network) and on `/auth/*`. Not run in the app; checked on prod in headless Chrome with a stubbed bridge.
- **Admin: fix Android WebView rightmost-edge horizontal swipe lockout & touch-scroll edge bugs** (`src/app/admin/_components/useAdminWebViewTouchScroll.js`, `src/app/globals.css`; Node unit & simulation-tested):
  - Replaced the 12px native-probe fallback in `useAdminWebViewTouchScroll` with an anchor-based Android touch-scroll controller (`LOCK_THRESHOLD = 5` below Android's 8px touch slop, `computeAnchoredScroll` float tracking with instant edge re-anchoring at `0` and `maxScroll`, coalesced-frame velocity clamping `<= 3.5 px/ms`, `STALE_MOVE_MS = 90` pause check, float `rAF` momentum, and capture-phase trailing `click` suppression after `> 6px` drags). Fixes horizontal table swipe lock when reaching `maxScroll`, 120Hz subpixel rounding stalls, and mid-drag edge reversals while keeping iOS/desktop native.
  - Scoped `.admin-webview-touch-scroll` rules in `globals.css` (`touch-action: pan-y !important` on table wrappers/cells so vertical page scroll stays native while Android WebView cannot steal horizontal swipes; `touch-action: none !important` on `.admin-sidebar-scroll`).

- **Games play ad-free through game.chuyenbienhoa.com** (`explore/games/[slug]/GamePlayClient.js`, `getGamePlayTicket` in `Api.js`): "Bắt đầu chơi" asks `POST /v1.0/games/{slug}/play-ticket` (signed in) for the frame address, else uses the game's `proxy_url` (guest), else the old `iframe_url`. Proxied frames are sandboxed **without** `allow-same-origin` (the game must never see the `.chuyenbienhoa.com` `auth_token`); signed-in saves sync through the API, a guest's save is kept here under `localStorage["cyo_game_save:<slug>"]` from `cyo-game-save` messages and passed back as `#cyo=`.

- **Auth: Cloudflare Turnstile visible-challenge fallback & `/register` protection** (`src/components/auth/Turnstile.js`, `src/app/login/LoginClient.js`, `src/app/admin/login/page.js`, `src/app/register/RegisterClient.js`; syntax-checked locally, lint/build via PR CI):
  - **Visible fallback (`Turnstile.js`)**: keeps `appearance: "interaction-only"` by default, and automatically switches to the visible Cloudflare human-verify checkbox (`appearance: "always"`) on `error-callback`, `timeout-callback`, `unsupported-callback`, 10s wait timeout, script load failure (with a Vietnamese reload button), or `showChallenge()`. Fixes the 10-second `take()` hang when the widget already errored.
  - **Login, Admin Login & Register**: `/login` and `/register` (`RegisterClient.js`, sends `turnstile_token` to `POST /v1.0/register`) and `/admin/login` (split `checkingSession` vs `submitting` so `<Turnstile>` stays mounted while logging in) force `showChallenge()` when no token is ready or the API returns a captcha/bot error, and clear the captcha message once verified via `onVerified`.
  - **Config note**: Cloudflare Dashboard must use **Managed** widget mode with all active hostnames (`chuyenbienhoa.com`, `www.chuyenbienhoa.com`, preview domains, `localhost`), `NEXT_PUBLIC_TURNSTILE_SITE_KEY` set on Vercel/web, matching `TURNSTILE_SECRET_KEY` on `cbh-youth-online-api` (and `POST /v1.0/register` in the API should also verify `turnstile_token`).

- **Admin: fix Android WebView horizontal table scroll & vertical navigation pane scroll** (`src/app/admin/AdminShell.js`, `src/app/admin/_components/useAdminWebViewTouchScroll.js`, `src/app/admin/messages/page.js`, `src/app/admin/reports/page.js`, `src/app/admin/ads/page.js`, `src/app/admin/shop/products/VariantEditor.js`, `src/app/globals.css`; syntax & helper unit-tested with Node, full `next lint` / `next build` / Playwright via PR CI):
  - **Navigation pane (`AdminShell.js`, `messages/page.js`, `globals.css`)**: constrained root `<Layout>` (`minWidth: 0, maxWidth: "100%", width: "100%"`, `admin-shell`), switched `<Drawer>` (`admin-nav-drawer`) and `<Sider>` (`admin-nav-sider`, `100dvh`) to single-scroll flex columns (`overflow: hidden` + `min-h-0` on wrappers) with one `.admin-sidebar-scroll` container (`overflow-y: auto`, `-webkit-overflow-scrolling: touch`, `touch-action: pan-y`, `overscroll-behavior-y: contain`) instead of triple nested `overflow: auto` wrappers. Applied the same `Drawer` flex layout to `ConversationDrawer` in `/admin/messages`.
  - **Standalone tables & CSS (`reports/page.js`, `VariantEditor.js`, `ads/page.js`, `globals.css`)**: switched `reports` and `VariantEditor` wrappers from `overflow-hidden` to `overflow-clip`; constrained `/admin/ads` `<Card>` and table wrapper with `tableLayout="auto" scroll={{ x: "max-content" }}`; extended `touch-action: pan-x pan-y` to `.ant-table-content *`, `.ant-table-body *`, and `.overflow-x-auto *` so nested cell elements never swallow horizontal swipes.
  - **Self-detecting Android touch-scroll fallback (`useAdminWebViewTouchScroll.js`)**: mounted in `AdminShell`; lets native WebView scrolling go first and only activates direct `scrollLeft`/`scrollTop` + `requestAnimationFrame` momentum glide when a drag past `12px` leaves native scroll stuck (`<= 1px`) on Android / `isInApp()`.

- **Video calls hardening** (`CallProvider.js`, `ActiveCallModal.js`, `Api.js`; `next build` only, not run in two browsers): the video stage shows only when the peer really sends video (else the avatar); camera denied keeps the call a video call (we still receive video, peer is told `video_state:false`); screen share stops cleanly (browser Stop button, track released), hidden where `getDisplayMedia` is missing; front/back camera switch (`switchCamera`, `canSwitchCamera`); AV1 excluded from the offer; polls use `since_seq`; fresh TURN logins taken from the initiate/answer response; `dvh` layout. No Playwright call test: a call needs a live API + two accounts.

- **Video calls: camera-off sync** (`CallProvider.js`, `ActiveCallModal.js`): toggling the camera sends a `video_state` signal and the peer hides the frozen frame (`remoteVideoOff`). Not run in a browser.
- **Forum visit statistics in `ForumStatsCard`** (`src/components/home/ForumStatsCard.js`; `next lint` & `next build` clean): added **Tổng lượt truy cập** (`stats.totalVisits`, backed by `cyo_online_users.id` / `cyo_online_record.total_visits`) and **Truy cập hôm nay** (`stats.todayVisits`, daily counter reset at 00:00 `Asia/Ho_Chi_Minh`) to the homepage "Thống kê diễn đàn" card in a 2×3 grid with `lucide-react` icons (`Eye`, `TrendingUp`) and Vietnamese thousands formatting.

- **Performance optimization for slow initial load & Cốc Cốc profiling fixes** (`vercel.json`, `next.config.mjs`, `src/app/{layout,globals.css,page,ClientProviders}.js`, `src/utils/serverFetch.js`, `src/components/LoadingWrapper.js`, `src/components/home/{homeUtils,HomeClient,FeaturedPosts,LatestPosts,HomeCard,TrendingTopics,CategoryGrid,NewsCard,RankingCard,FacebookGroupBanner}.js`, `src/layouts/HomeLayout.js`, `src/components/include/navbar.js`, `src/components/layout/{SidebarNav,Footer}.js`, `src/components/stories/StoriesSection.js`, `src/components/chat/{PublicChat,ParticipantsList,MessageInput}.js`, `src/components/forum/CommentInput.js`, `src/components/ui/LinkPreviewCard.js`, `src/components/ads/{GlobalAds,AdBlockerModal}.js`, `public/images/footer{,_dark}.jpg`; `next lint` & `next build` clean):
  - **Removed 2.5s artificial splash screen**: `LoadingWrapper` is now a pass-through instead of hiding SSR HTML behind a 2.5s `setTimeout` + `lottie-react` overlay (eliminating ~300 KB Lottie chunk from every page and unblocking LCP).
  - **Server region & SSR caching**: pinned Vercel functions to `sin1` in `vercel.json` (previously running in `iad1` US East), added public-only `revalidate` option in `serverFetch.js`, and cached `/v1.0/home` (60s) and feed page 2 (30s) for guests while keeping page 1 live (`no-store`).
  - **90% smaller homepage RSC payload**: added `slimHomePost`/`slimMainCategory` in `homeUtils.js` so full 80+ KB post HTML bodies aren't serialized twice into homepage HTML (HTML dropped ~909 KB → ~214 KB; inline `__next_f` scripts dropped ~417 KB → ~43 KB).
  - **Eliminated 1.94 MB `react-ionicons` barrel chunk & lazy-loaded heavy modals/widgets**: added `modularizeImports` for `react-ionicons` and `optimizePackageImports` (`lucide-react`, `antd`, `react-icons`) in `next.config.mjs`; dynamically imported `CreatePostModal`, `RightSidebar`, `AppDownloadAdSlider`, `CreateStoryModal`, `StoryViewer`, `PublicChat` (deferred via `IntersectionObserver` + paused polling when tab hidden), chat modals, `@emoji-mart/react`, `AdBlockerModal`, `UpdateNotification`, and `LoginApprovalPrompt`.
  - **Fonts, images, prefetches & ads**: replaced render-blocking Google Fonts `@import` in `globals.css` with `next/font/google` `Inter` + API `preconnect`, compressed `footer.jpg` (1.2 MB → 155 KB) & `footer_dark.jpg` (585 KB → 137 KB), added `loading="lazy" decoding="async"`, deferred `LinkPreviewCard` fetches until near viewport, moved third-party ad scripts in `GlobalAds` to `lazyOnload` and `AdBlockerModal` check to 3.5s, prevented `FacebookGroupBanner` CLS via synchronous head class, and added `prefetch={false}` on high-cardinality list/nav links.

- **CBH Confession page (`/confession`) & admin moderation (`/admin/confessions`)** (`src/app/confession/{page,ConfessionClient}.js`, `src/app/admin/confessions/page.js`, `src/data/confessions.js`, `src/app/Api.js`, `src/components/layout/SidebarNav.js`, `src/data/exploreFeatures.js`, `src/app/admin/{AdminShell,page}.js`, `src/app/admin/_components/ResourceTable.js`, `next.config.mjs`, `src/app/sitemap.js`, `e2e/routes.spec.ts`; `next lint` & `next build` clean):
  - **Public form (`/confession`, aliases `/cfs` & `/confessions` → 308 redirect)**: rules box + mandatory "Đồng ý / Không đồng ý" gate before unlocking the form; topic selector (`Tâm sự`, `Crush / Tỏ tình`, `Học tập`, `Hỏi đáp`, `Kỷ niệm CBH`, `Khác`), confession text with live link warning reminder, up to 4 optional client-compressed & drag-reorderable images (`SortableImageGrid`), and optional pen name/contact (empty = 100% anonymous, no `user_id` stored on backend). Added to main left sidebar (`MAIN_NAV_ITEMS`) and Explore hub (`EXPLORE_FEATURES`).
  - **Admin dashboard (`/admin/confessions`)**: stats row (incl. `Đã lên lịch` and next `#CBHCFS` number), Facebook Page API connection banner, filterable table with row selection (`ResourceTable` now accepts optional `rowSelection`), approve & schedule modal (`Duyệt & đăng ngay lên Facebook`, `Lên lịch đăng tự động` with quick presets like `+1 giờ` / `Tối nay 20:00` / `Chủ nhật 20:00`, or `Chỉ duyệt`), single & batch Facebook Graph API publish + clipboard copy, review/edit modal with `scheduled_at` picker, `publish_error` alert, image download links, and Facebook post URL tracking. Wired into `AdminShell.js` sidebar and `/admin` overview (`pending_confessions`).

- **AdBlocker detection popup** (`src/components/ads/AdBlockerModal.js`, `src/app/ClientProviders.js`): added a global Antd `Modal` ("Bạn đang dùng trình chặn quảng cáo" — "Quảng cáo góp phần duy trì website...") with "Tôi đã tắt" (reloads the page after clearing dismissal state) and "Không, cảm ơn" (dismisses for 24h via `localStorage` `cbh_adblock_dismissed_at`). Detects both cosmetic filters (hidden bait element) and network/DNS blockers (probes `adsbygoogle.js` and cross-checks `gstatic.com/generate_204` to avoid offline false positives). Suppressed in app WebView (`isInApp()`/`isChatLite()`), `/admin`, `/shop`, auth routes, `/egg`, and active game pages.

- **Merged lookup sidebar into Explore, moved `/lookup/*` and `/users/ranking` under `/explore/*`, and added "Quay lại diễn đàn" in Explore sidebar** (`src/data/exploreFeatures.js`, `next.config.mjs`, `src/app/explore/lookup/**`, `src/app/explore/ranking/**`, `src/components/lookup/LookupShell.js`, all Explore client pages, `e2e/routes.spec.ts`): unified every Explore and lookup page onto `getExploreSidebarItems()` (which starts with a "Quay lại diễn đàn" back-arrow link to `/`), moved `/lookup`, `/lookup/grades`, `/lookup/thpt`, `/lookup/grade-10` to `/explore/lookup/*` and `/users/ranking` to `/explore/ranking` with permanent 308 redirects in `next.config.mjs`, updated all internal links, and updated the print card copy from "đồ án" to "đề thi".

- **Unsaved-changes reload & leave confirmation modal in post composer/edit** (`src/hooks/useUnsavedChangesGuard.js`, `src/hooks/usePostComposer.js`, `src/app/composer/ComposerClient.js`, `src/components/modals/CreatePostModal.js`; eslint clean): tracks dirty state against a baseline snapshot (text, settings, and attachment order/list) for both create and edit flows. Intercepts `F5` / `Ctrl+R` / `Cmd+R`, in-app link clicks on `/composer`, and closing `CreatePostModal` with an Antd confirmation modal ("Tải lại trang?" / "Rời khỏi trang?" / "Hủy thay đổi chưa lưu?"), and registers `beforeunload` for the browser reload button / tab close. Submitting or handing off via "Nâng cao" bypasses the guard.

- **Drag-to-reorder attached images** (`src/components/ui/SortableImageGrid.js`, `src/hooks/usePostComposer.js`, `src/components/forum/ComposerForm.js`, `src/app/composer/ComposerClient.js`, `src/components/modals/CreatePostModal.js`, `src/app/admin/_components/MultiImageUploadInput.js`, `src/components/forum/CommentInput.js`, `src/app/feedback/FeedbackClient.js`; `next lint` clean): added pointer-based drag-to-reorder (mouse, touch, and arrow-key support, rendered via portal so it never conflicts with external file-drop handlers or modals). Post composers unify existing and newly selected images into a single ordered list and send `image_order` (`existing:<id>,new:<idx>`) on edit so interleaved order persists via the API.

- **Ad carousel slider & HTML/script + mobile ad slot management** (`src/components/ads/ManagedAd.js`, `src/app/admin/ads/page.js`, `public/images/ads/seeli-home-banner.jpg`): `ManagedAd` renders multiple active creatives as an auto-sliding carousel and supports `html_code` creatives. `/admin/ads` adds `mobile-feed-inline` and `mobile-post-comments` placements, a placement filter bar, and a toggle between image banners and HTML/script (Adsterra) creatives.

- **Managed ads on home sidebar & all feed inline slots** (`src/components/home/HomeClient.js`, `src/app/feed/FeedClient.js`): `HomeClient` previously rendered `<Ad300x250 />` directly (bypassing `/v1.0/ads?placement=sidebar`), so ads configured in `/admin/ads` for `sidebar` never appeared on `/`. It now wraps `<Ad300x250 />` in `<ManagedAd placement="sidebar" />`. `FeedClient` also wraps both alternating inline ad slots (including even slots that previously rendered `<NativeBanner />` directly) in `<ManagedAd placement="feed-inline" />`.

- **Game start screen scrolls** (`src/app/explore/games/[slug]/GamePlayClient.js`, branch `fix/game-scroll-mobile`): the "Bắt đầu chơi" screen is `fixed inset-0` and could not scroll, so on a phone held sideways in the app's WebView (~360px high) the play button was below the fold and could not be pressed. It now scrolls up/down (`overflow-y-auto`), the game picture is capped at 40vh, and the back / "Mở trong app" buttons are `fixed` so they stay put. While the game runs (iframe) scrolling stays off. Not built or run in a browser (no node_modules on the dev machine) - syntax-checked only.

- **Timetable AI: "Lớp của tôi"** (`explore/timetable/AiImportModal.js`, `lib/timetable.js` `readTimetableClass`/`writeTimetableClass`, localStorage `cbh_timetable_class`; port of the app's field): a class like `11C5` is remembered and sent as `class_name` so a photo with many classes is read for that one only. Needs the API's `class_name` support deployed; headless-parse checked only.

- **Class timetable, like vaolop.app** (`src/app/explore/timetable/`, `src/lib/timetable.js` = port of the app's `utils/timetable.js`, keep the two in step; lint + headless Chrome against a local API, guest flow only - the signed-in path was not run): live clock, current period with progress, time elapsed / next period / time left, the week's schedule, and an editor (lessons + breaks per day, `<input type="time">`, JSON import/export compatible with vaolop.app). Signed in: one schedule on the account via `GET|PUT|DELETE /v1.0/timetable` (shared with the app; needs the API migration). Guests: `localStorage` `cbh_timetable_v1`, starting from `GET /v1.0/timetable/demo`. Linked from Explore (`EXPLORE_FEATURES` key `timetable`) and the old "Tra cứu thời khóa biểu" placeholder in `/lookup/grades`. "Nhập bằng AI" (`explore/timetable/AiImportModal.js`, signed-in only; guests get a login link): text and/or a photo → `POST /v1.0/timetable/ai-import` → fills the editor, user saves; the sample schedule is never sent as `current`. Only the guest side of the modal was run in a browser.

- **Exam score lookup: THPT graduation + grade 10 (Ninh Bình)** (`src/app/lookup/{page,LookupClient}.js`, `lookup/thpt`, `lookup/grade-10`, `components/lookup/LookupShell.js`; lint + `next dev` against a local API in headless Chrome - wrong-captcha and not-found paths seen, no real SBD tried): `/lookup` is now a picker (was a redirect to `/lookup/grades`). Data comes from the API's `/v1.0/exam-scores/*` proxy (`getExamScoreConfig`, `getExamScoreCaptcha`, `searchExamScore`, `searchGrade10Score` in `Api.js`); the THPT page shows the Sở's SVG captcha as a data-URI `<img>` and the visitor types it (one lookup per captcha). The API answers 424 (not 5xx) when the Sở's site is down, so the maintenance screen stays away. Same feature as the mobile app's `ScoreLookupScreen`.

- **Chat: quick-react/options button no longer sits under every bubble** (`src/components/chat/ChatConversation.js`, `src/components/chat/MessageReactions.js`; lint only - run through `node --check`-style review, no build here): in `ChatConversation.js` (used both on the web and in the mobile app's `?chat_lite=true` full-screen WebView) the small smiley button was always visible on every message. It now follows `showQuickButton` (`MessageReactions.js`): visible only on the hovered/touched message (`hoveredMessageId`, same state the reply/forward row already used) or on the conversation's last real message (`lastRealMessageId`), like Messenger/Zalo - hidden elsewhere (`opacity-0 pointer-events-none`, kept mounted so long-press, which opens the same popover directly, still has an anchor). `PublicChat.js`'s reaction row (`inline` mode) is unchanged.

- **Calls: the other person's voice no longer lags or doubles** (`src/contexts/provider/CallProvider.js`, `src/components/call/ActiveCallModal.js`; lint only - a real two-device call was not made):
  - **One audio output.** The remote voice was played at once by the provider's `<audio>`, its hidden `<video>`, a WebAudio graph (gain 1.15) and the call window's own `<audio>`. Each has its own delay, so the voice came out doubled / echoing. Now only the provider's `<audio>` plays it (an audio-only stream, set once); the call window's remote `<video>` stays muted. **Rule: never attach the remote stream to a second unmuted element or to WebAudio.**
  - **The HTTP relay is a last resort.** The 8 kHz `audio_chunk` relay used to run from the first second of every call and after any short network blip, on top of the real audio. It now starts only when the peer connection has been down for 3 seconds in a row (`transportDownSecondsRef`), and the microphone tap (`ScriptProcessor`) runs only then.
  - **Relay playback.** A chunk arrives up to three times (user channel, conversation channel, HTTP poll) and was played each time; it is played once now (`aseq` from the API, else a content key), queued with a 0.18 s cushion after a gap, and dropped when more than 1.2 s is already queued instead of restarting on top of the queue. The 48 -> 8 kHz conversion averages samples instead of skipping them.
  - **Less competing traffic.** The call poll (`getActiveCall`) drops from every 1.2 s to every 5 s once the direct connection is up; camera video is capped at 900 kbps; the receiver asks for the smallest playout buffer (`jitterBufferTarget`).
  - Still needed for clear calls across mobile networks: a TURN server in the API's `.env` (`WEBRTC_TURN_SERVER`...). Without one, calls that cannot connect directly stay on the relay.

- **`main` is no longer protected; agents push directly, never open PRs** (docs only: `AGENTS.md`, `INFO.md`, `README.md`): the branch-protection rules (PR, review, required checks) were removed. Every agent session commits and pushes straight to `main`; cloud Claude sessions must not create pull requests.

- **Admin print requests: preview and print screen** (`src/app/admin/print-requests/page.js`, `[id]/page.js`, `_shared.js`, `src/app/Api.js`; checked in headless Chrome with a mocked API): the list is now a `ResourceTable` (padding, search + status filters, document column with type / pages / size, "Xem & in" button). The old list re-fetched forever because it wrote the total back into the `pagination` object its effect depended on. `/admin/print-requests/[id]`: large preview + "In tài liệu". PDFs and pictures come from `adminGetPrintRequestFile` (`GET /v1.0/admin/print-requests/{id}/file`, new in the API) as a Blob, so the preview frame is same-origin and `contentWindow.print()` works; Word / Excel / PowerPoint preview in the Office Online viewer from the public `/storage` URL, and "In" opens that viewer in a new tab (no direct print). After printing an approved request it offers to move it to "Đang in". Side panel: status actions from the API's state machine (reject asks for a reason the user sees), details, user notes highlighted, timeline. The old staff-assign picker is gone - approving assigns the approver (API). Printing from inside the app's WebView is not supported; teachers print from a computer.

- **Print requests moved under Explore** (`src/app/explore/print-requests/page.js`): the user page is now `/explore/print-requests` with the Explore sidebar (`HomeLayout`, like `/explore/universities`); the Explore card and sidebar link point to it (`src/data/exploreFeatures.js`). The mobile app opens it in its WebView (`PrintRequestsScreen`, `WebAppScreen` site `print`).
- **Document Printing Request System UI** (`src/app/explore/print-requests/page.js`, `src/app/admin/print-requests/page.js`, `src/components/print/PrintRequestForm.js`, `src/components/print/PrintRequestList.js`, `src/app/Api.js`, `src/app/admin/AdminShell.js`):
  - **User page** (now `/explore/print-requests`): form to submit documents with file, title, page count, delivery method (class / office), destination, optional notes. List displays own requests with status tags (pending, approved, printing, ready, delivered, picked_up, cancelled, rejected), delivery info, timestamps. Cancel button for pending/approved requests. Pagination with load-more.
  - **Form component** (`PrintRequestForm`): file upload (accept PDF, images, Office docs, 50MB max), title input, optional description/notes, pages counter, delivery method radio, class/location text, all with validation.
  - **List component** (`PrintRequestList`): displays request grid with status tags (color-coded), pages, method, recipient info, assigned staff, and rejection reason if any. Per-request details modal with timestamps for each status transition.
  - **Admin page** (`/admin/print-requests`): table (ID, requester, title, status, pages, date) with search (username/title), status filter multi-select, per-row actions (view details, delete). Modal shows request details and **status transition buttons** (validated state machine: pending→approved/rejected/cancelled, approved→printing/cancelled, etc.). Assign staff picker on view. Links in admin sidebar via `PrinterOutlined` icon.
  - **API wrappers** in `Api.js`: user endpoints `getPrintRequests`, `getPrintRequest`, `createPrintRequest`, `updatePrintRequest`, `cancelPrintRequest`; admin endpoints `adminGetPrintRequests`, `adminGetPrintRequest`, `adminUpdatePrintRequestStatus`, `adminAssignPrintRequest`, `adminDeletePrintRequest`.

- **Post Translation by Yoyo AI with Translation Status Toasts, Settings Target Language & Disable WebView Auto-Reload on Recover** (`src/components/forum/PostItem.js`, `src/app/settings/SettingsClient.js`, `src/utils/aiTranslation.js`, `src/app/Api.js`, `src/components/maintenance/MaintenanceGuard.js`):
  - Added "Dịch bằng Yoyo AI" / "Xem bài viết gốc" option in `PostItem.js` dropdown menu (applied to Home feed, Explore, Profile screen timeline & liked posts, and individual post views).
  - Displays full translation lifecycle toasts via Ant Design `message` (loading state, translation success, original restored, error notices). When translated, displays an emerald sparkle badge indicating translation target language with one-click toggle back to original. Caches translated data locally on component mount so switching is instant.
  - Added Yoyo AI Translation setting in `SettingsClient.js` under Account settings allowing users to choose their preferred target language (Auto, Vietnamese, English, Russian, Simplified Chinese), stored in `localStorage` (`cbh_ai_translate_lang`). Normalizes language codes including `zh-cn` to `zh` in `getLanguageLabel()`.
  - Added `translateTopic(id, targetLang)` in `src/app/Api.js`.
  - In `MaintenanceGuard.js`, guarded `window.location.reload()` with `!isInApp()` so webviews in mobile apps (games, admin, gift shop) never auto-refresh and wipe out in-progress games or form inputs when connection recovers.
  - `src/app/Api.js`: Updated `getActiveCall(callId)` to accept optional `?call_id=` query parameter.
  - `src/contexts/provider/CallProvider.js`: Added `sdp_chunk` reassembly (`sdpChunksRef`) for chunked SDP offers/answers broadcasted by the API (bypassing Reverb's 10KB frame limit), explicit plain-object serialization (`serializeSdp` / `serializeCandidate`) before `signalCallApi`, and a 1.2s HTTP polling sync loop (`getActiveCall(cur.id)`) that replays cached `signals` (`ringing`, `offer`, `answer`, `candidate`) and syncs call `accepted`/`ended` transitions with full deduplication (`processedSignalKeysRef`).

- **Fix WebRTC Two-Way Audio, Incoming vs Outgoing Modal Collision & Offer/Answer Race (`src/components/call/ActiveCallModal.js`, `src/components/call/IncomingCallModal.js`, `src/contexts/provider/CallProvider.js`)**:
  - `ActiveCallModal.js`: Mounted `<audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />` in both minimized PiP and full-screen modal views so remote voice/video audio always plays in the DOM. Guarded `ActiveCallModal` from rendering when `callStatus === "ringing" && !isCaller` so incoming calls always display `IncomingCallModal` (with Answer/Decline buttons) instead of being covered by the outgoing call screen.
  - `CallProvider.js`: Uses `ringingOutward` for outgoing ringing state; creates `RTCPeerConnection` and attaches local tracks *before* calling `answerCallApi` (and queues any early offers in `pendingOfferRef`); listens for call events on both `App.Models.User.{id}` and `chat.{conversationId}` with deduplication; retries `ringing` acknowledgment at 1.5s/3.5s; includes OpenRelay TURN servers and receive-only fallback when microphone/camera access fails.

- **Thêm tính năng chuyển đổi Ảnh và Video (Photos & Videos toggle) trên trang thông tin cá nhân** (`src/components/profile/ProfilePhotoGallery.js`, `src/app/Api.js`):
  - **API**: Bổ sung hàm `getUserVideos(username, page, perPage)` gọi endpoint `/v1.0/users/{username}/videos`.
  - **Media Gallery trên Profile**: Nâng cấp thẻ thư viện phương tiện trên trang cá nhân của người dùng (cả trên desktop sidebar và mobile card) với nút chuyển đổi tab Ảnh và Video (`activeMedia`), hiển thị số lượng tương ứng, hỗ trợ lưới video với biểu tượng phát (play overlay), cuộn tải thêm trang (`loadMoreVideos`) và liên kết xem bài viết gốc.


- **Thêm lịch sử tìm kiếm gần đây (Recent Searches), căn chỉnh nút xóa (cross button), tối ưu dark theme cho tìm kiếm và tin nhắn cuộc gọi/hệ thống trong chat** (`src/utils/recentSearches.js`, `src/app/search/SearchClient.js`, `src/components/include/navbar.js`, `src/components/call/CallMessageCard.js`, `src/components/chat/ChatConversation.js`, `src/components/chat/PublicChat.js`):
  - **Lịch sử tìm kiếm gần đây (Recent Searches)**: Tạo `src/utils/recentSearches.js` lưu trữ tối đa 8 từ khóa gần nhất trên `localStorage` (`cbh_recent_searches_v1`). Tích hợp giao diện hiển thị tìm kiếm gần đây ở trang tìm kiếm (`SearchClient.js`) và menu gợi ý trên thanh điều hướng (`navbar.js`) với biểu tượng đồng hồ, thao tác xóa từng mục và "Xóa lịch sử", tương tự ứng dụng di động.
  - **Căn chỉnh nút xóa (cross button) thanh tìm kiếm**: Ẩn nút hủy mặc định của trình duyệt (`[&::-webkit-search-cancel-button]:hidden`), sử dụng nút xóa tùy biến với kích thước `w-7 h-7` căn giữa tuyệt đối (`absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center`) và biểu tượng `X` từ Lucide, đảm bảo căn lề hoàn hảo theo cả chiều ngang và chiều dọc.
  - **Tối ưu tùy chọn tìm kiếm (search options) trong dark mode**: Nâng cấp các tab lọc ("Tất cả", "Người dùng", "Bài viết"), thẻ gợi ý chủ đề và nền trang tìm kiếm với tông màu tương phản cao, viền thẻ sắc nét (`dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-200`), loại bỏ tình trạng chìm màu và khó đọc trên nền tối.
  - **Cải thiện hiển thị tin nhắn hệ thống và thẻ cuộc gọi trong Dark Theme**: Tinh chỉnh `CallMessageCard.js` với màu nền và viền độ tương phản cao, badge cuộc gọi nhỡ / thành công rõ ràng (`#1c351c` / `#252825`, `#4ade80`), nút gọi lại nổi bật. Cập nhật tin nhắn hệ thống trong `ChatConversation.js` và `PublicChat.js` với nhãn `text-xs font-medium text-gray-600 dark:text-neutral-200 bg-gray-100/90 dark:bg-neutral-800/90 border border-gray-200/60 dark:border-neutral-700` dễ đọc trong cả hai chế độ.

- **Sửa triệt để lỗi không thể cuộn ngang bảng dữ liệu trên điện thoại và WebView** (`src/app/lookup/grades/GradesClient.js`, `src/app/globals.css`, `src/layouts/HomeLayout.js`, `src/layouts/DefaultLayout.js`, `src/app/admin/reports/page.js`, `src/app/admin/shop/products/VariantEditor.js`, `src/app/forum/[forumId]/[subforumId]/SubforumClient.js`, `src/app/forum/[forumId]/[subforumId]/skeletonLoader.js`, `src/components/ui/MarkdownRenderer.js`):
  - **Khắc phục lỗi phình khung nhìn (Flexbox overflow blowout)**:
    - `HomeLayout.js` và `DefaultLayout.js`: Thêm `min-w-0 max-w-full w-full` vào các phần tử flex cha và `flex-1` con chứa nội dung trang. Trước đây `flex-1` có `min-width: auto`, khi bảng dữ liệu (như bảng tra cứu điểm) hiển thị với độ rộng lớn (650px+), flex item bị kéo phình ngang vượt ngoài viewport màn hình, khiến vùng cuộn bảng hiểu nhầm là đã đủ chỗ và không kích hoạt cuộn ngang, làm bảng bị cắt đứt cạnh phải và chặn cuộn trên WebView.
  - **Sửa bảng tra cứu điểm thi & thông tin học sinh (`GradesClient.js`)**:
    - Chuyển `scroll={{ x: 600 }}` (bảng điểm) và `scroll={{ x: true }}` (bảng thông tin) sang `scroll={{ x: "max-content" }}` và `tableLayout="auto"`.
    - Gỡ bỏ `fixed: "left"` và `fixed: "right"` trên màn hình nhỏ/di động (`!screens.md`), tránh các cột ghim cố định chiếm hết 90% diện tích màn hình điện thoại và chặn cử chỉ vuốt ngang.
    - Bổ sung độ rộng cụ thể và class `whitespace-nowrap` cho các cột và ô dữ liệu, giữ cho bảng hiển thị rõ ràng không bị bóp nát chữ thành các cột dọc hẹp.
    - Bao bọc bảng bằng container `w-full min-w-0 max-w-full overflow-hidden` bên trong Card.
  - **Tối ưu CSS cuộn chạm WebView (`globals.css`)**:
    - Mở rộng phạm vi hỗ trợ sang cả `.ant-spin-nested-loading`, `.ant-spin-container`, `.ant-table`, `.ant-table-body`.
    - Thêm thuộc tính `touch-action: pan-x pan-y !important;` trực tiếp vào `table`, `tr`, `th`, `td` (do `touch-action` không tự kế thừa theo chuẩn CSS), bảo đảm WebView (WebKit/Chromium) luôn nhận diện thao tác quẹt ngang của người dùng là cử chỉ cuộn bảng thay vì chặn cử chỉ hoặc kích hoạt vuốt trang.
    - Bổ sung quy tắc cuộn mượt chạm cho `.overflow-x-auto` và bảng HTML / Markdown.
  - **Đồng bộ bảng chuyên mục diễn đàn (`SubforumClient.js`)**:
    - Thay thế `overflow-hidden` bằng `overflow-x-auto max-w-full w-full` cho bảng danh sách bài viết trong chuyên mục diễn đàn.

- **Hỗ trợ biểu tượng NewYear2027 (Đinh Mùi) & phạm vi phiên bản cập nhật OTA bắt buộc**:
  - `src/app/admin/app-icon/page.js`: Bổ sung preset `NewYear2027` (Năm mới 2027 - Đinh Mùi) vào danh sách lựa chọn biểu tượng ứng dụng và cập nhật hướng dẫn lịch Tết Âm lịch.
  - `src/app/admin/app-ota/page.js`: Thêm trường cấu hình `min_version` (phiên bản cũ nhất bị ảnh hưởng), `max_version` (phiên bản cao nhất bị ép cập nhật) và lựa chọn kênh `all` (áp dụng cho tất cả các nhánh cập nhật bản mới nhất).


- **Gỡ quảng cáo trong trang quản trị / cửa hàng, khắc phục nhấp nháy (flicker) trên WebView và sửa lỗi cuộn ngang bảng admin trên thiết bị nhỏ** (`src/app/admin/AdminShell.js`, `src/app/admin/_components/ResourceTable.js`, `src/app/admin/reports/page.js`, `src/app/admin/shop/products/VariantEditor.js`, `src/app/globals.css`, `src/components/ads/GlobalAds.js`, `src/app/layout.js`, `src/utils/appMode.js`, `src/components/ads/*`, `src/components/AppBanner.js`, `src/components/LoadingWrapper.js`, `src/contexts/themeContext.js`, `src/components/chat/MessageInput.js`, `src/components/forum/CommentInput.js`):
  - **Sửa lỗi không thể cuộn ngang (scroll left/right) bảng trong Admin trên màn hình nhỏ / điện thoại**:
    - `AdminShell.js`: Thêm `minWidth: 0, maxWidth: "100%", width: "100%"` vào cả `Layout` và `Content`. Mặc định flex item có `min-width: auto`, khiến `Content` bị bảng nhiều cột kéo giãn vượt quá chiều rộng màn hình thiết bị, triệt tiêu vùng tràn (overflow) của bảng.
    - `ResourceTable.js`, `reports/page.js`, `VariantEditor.js`: Thêm `min-w-0 max-w-full w-full overflow-hidden` cho các container bao ngoài bảng, đảm bảo khung bảng luôn giới hạn chuẩn trong viewport màn hình điện thoại.
    - `globals.css`:
      - Thiết lập `.ant-table-content` có `overflow-x: auto !important`, `-webkit-overflow-scrolling: touch !important`, `touch-action: pan-x pan-y !important` và `overscroll-behavior-x: contain !important` cho phép thao tác vuốt cuộn ngang mượt mà bằng ngón tay.
      - Trên màn hình nhỏ (`@media (max-width: 768px)`), tự động gỡ `position: sticky` (`position: static !important`) khỏi các cột cố định (`.ant-table-cell-fix-left`, `.ant-table-cell-fix-right` - như cột thao tác chứa hàng loạt nút bấm), tránh việc cột cố định chiếm hết chiều ngang màn hình và chặn thao tác vuốt cuộn của người dùng.
  - **Gỡ quảng cáo trên Admin & Shop & WebView**:
    - Tạo `GlobalAds.js` quản lý tải mã quảng cáo tập trung. Chặn tuyệt đối AdSense, SocialBar (`bicea.org`), và Ezoic khi ở trang `/admin`, `/shop`, hoặc khi đang chạy trong WebView di động (`isInApp()`). Đồng thời tự động dọn dẹp các overlay/phần tử chèn động nếu người dùng chuyển trang.
    - Cập nhật `AdSlot.js`, `Ad300x250.js`, `NativeBanner.js` sử dụng trạng thái client-mounted trước khi hiển thị, loại bỏ việc render tạm thời khung quảng cáo trên SSR gây giật/nhảy layout khi mở trong WebView.
  - **Khắc phục nhấp nháy (flickering) khi gõ phím và lướt web trên WebView**:
    - Thêm `THEME_INIT_SCRIPT` chạy trực tiếp trong `<head>` trước khi vẽ trang (pre-paint) đọc theme từ `localStorage` và `prefers-color-scheme`, đồng bộ class `dark` lên `<html>` và `<body>`, chấm dứt hoàn toàn hiện tượng chớp nháy giao diện sáng/tối khi tải trang hoặc điều hướng.
    - `LoadingWrapper.js`: khởi tạo `isInitialLoading = false` đồng bộ ngay từ client khi phát hiện `isInApp()`, tránh chớp màn hình trắng/overlay splash 1 frame trong ứng dụng di động.
    - `AppBanner.js`: dùng `requestAnimationFrame` và chỉ cập nhật biến CSS `--app-banner-offset` khi giá trị thực sự thay đổi, ngăn chặn style recalculation liên tục trên toàn bộ cây DOM trong quá trình cuộn lướt (surfing).
    - `globals.css`:
      - Cách ly phần cứng GPU cho thanh điều hướng cố định (`nav.fixed`) và trình soạn thảo TipTap (`.ProseMirror`) bằng `transform: translateZ(0); backface-visibility: hidden;`.
      - Bỏ `-webkit-overflow-scrolling: touch;` trên `.ce-input` tránh xung đột engine cuộn gây nhảy con trỏ khi gõ trên iOS/WebKit.
      - Thêm font-size 16px và `-webkit-tap-highlight-color: transparent` cho `.ce-input`, `.ProseMirror`, `[contenteditable="true"]` trên màn hình cảm ứng để ngăn WebView tự động phóng to (auto-zoom) và giật nhấp nháy khung nhìn khi focus gõ phím.
      - Bổ sung GPU layer isolation cho `CommentInput.js` và `MessageInput.js`.
      - `overscroll-behavior-y: none;` chặn hiện tượng nảy giật mép trang (bounce jitter) trong WebView.

- **Fix: Web Chat Older Messages Pagination & Mobile WebView Input Flicker** (`src/contexts/provider/ChatProvider.js`, `src/components/chat/ChatConversation.js`, `src/utils/richInput.js`, `src/app/globals.css`, `src/components/chat/ChatMessageInput.js`):
  - **Fix Chat History Pagination**: Fixed bug where scrolling up failed to load older messages past page 1/2. `ChatProvider.js` and `ChatConversation.js` now correctly derive `has_more_pages` from `current_page < last_page` or `next_page_url` (and API now returns `has_more_pages`), and properly preserve scroll height on all prepended pages, allowing full historical chat messages to be loaded seamlessly without stopping.
  - **Mobile WebView Input Flicker Elimination**:
    - `applyHighlights` in `richInput.js` now skips highlights processing entirely when text has neither `@` nor `/` commands, preventing continuous paint invalidations caused by `CSS.highlights.delete()` on every single normal keystroke in Chromium/WebKit WebViews.
    - `globals.css`: `.ce-input:empty::before` placeholder is positioned `absolute` (`left: 12px; top: 5px;`) instead of inline flow, preventing `:empty` pseudo-element toggling from shifting line heights or jumping the input box height during composition.
    - GPU layer acceleration applied (`transform: translateZ(0); backface-visibility: hidden;`) to isolate the input box and its wrapper from layout repaints.
  - Added dedicated full-screen chat mode triggered via `?chat_lite=true`: takes full viewport (`100vw x 100vh`), no website navbar/sidebar/footer, and suppresses splash screens by automatically enabling `isInApp()`.
  - Reuses the exact same robust `ChatConversation` codebase to preserve 100% feature parity (Echo realtime messages, reactions, replies, attachments, lightboxes, backgrounds, and message recall).
  - Bidirectional React Native WebView bridge:
    - Automatically emits `CONVERSATION_UPDATE` postMessage with active thread info so the mobile native top bar stays synchronized in real time.
    - Global link interceptor: posts `OPEN_PROFILE` for user profiles, `OPEN_URL` for links, and `START_CALL` for voice/video calls, safely keeping the webview restricted to chat while letting the native app handle profile transitions, in-app browser links, and native calling.

- **WebRTC Voice & Video Call on Web** (`src/utils/callSounds.js`, `src/contexts/CallContext.js`, `src/contexts/provider/CallProvider.js`, `src/components/call/*`, `src/components/chat/ChatHeader.js`, `src/components/chat/ChatConversation.js`, `src/app/ClientProviders.js`, `src/app/Api.js`):
  - **Realtime Web Audio Synthesizer (`callSounds.js`)**: Plays outgoing dual-tone ringing, pleasant melodic incoming call chimes, connected tone, and call-end tone directly via browser `AudioContext` without relying on external `.mp3` assets.
  - **Global WebRTC Call Provider (`CallProvider.js`)**: Manages RTCPeerConnection lifecycle, local/remote MediaStream handling, camera/mic toggle, screen sharing, STUN/TURN ICE negotiation, and duration timers. Listens for `.call.initiated` on the user's private channel `App.Models.User.{id}` and `.call.answered`/`.rejected`/`.ended`/`.signaled` on `chat.{conversationId}`.
  - **Incoming Call Modal (`IncomingCallModal.js`)**: Floating incoming call dialog with caller avatar, pulsing wave effect, verified badges, call type indicator (voice vs video), Answer and Decline buttons.
  - **Active Call Modal (`ActiveCallModal.js`)**: Full-featured call interface with remote video / audio avatar view, PiP local camera preview, and controls bar (mute mic, toggle camera, screen share, fullscreen, minimize to PiP capsule, and end call).
  - **Chat Integration**: Voice Call (`Phone`) and Video Call (`Video`) action buttons in `ChatHeader.js` (1-1 threads), plus interactive call summary message cards in `ChatConversation.js` (`CallMessageCard.js`) with call duration, status, and callback buttons.

- **WebRTC Audio Call Reliability: Off-screen Media Elements, Triple Audio Output & 8kHz G.711 μ-law Fallback Relay**:
  - `src/contexts/provider/CallProvider.js` & `src/components/call/ActiveCallModal.js`: Replaced `className="hidden"` (`display: none`) on `<audio>` elements with `1x1` off-screen positioning so Safari/WebKit and Chromium do not suspend media playback.
  - Mounted persistent off-screen `<audio>` and `<video playsInline>` elements in `CallProvider.js` alongside a WebAudio `AudioContext` `createMediaStreamSource` pipeline so incoming voice streams play immediately even before modal transitions.
  - Added automatic 8kHz G.711 μ-law WebAudio fallback capture and playback (`audio_chunk`) monitored via `pc.getStats()` (`bytesReceived`), plus candidate deduplication and dead `openrelay.metered.ca` filtering.

- **On-page SEO (Mobrilz PDF, pages only):** `src/data/onPageSeo.js` holds verbatim meta title/description, H1, FAQ and internal-link HTML for `/` and seven forum URLs from the SEO audit. Wired through `generateMetadata` on home/forum pages, `SEOContent`, and forum header H1s. Logo/post thumbnail alt text on home chrome. No API or sitemap changes; PageSpeed out of scope.

- **Admin: create a user by hand, with avatar (branch `claude/sharp-cerf-l3nye3`; lint only, not built or run in a browser):** `/admin/users` has a "Tạo người dùng" button (`ResourceTable` `extra`) opening a modal: avatar (picture upload, max 10 MB, cropped by the API), username (same rules as sign-up; the modal shows the resulting `<username>@tunnaduong.com`), display name, and an optional password. Leave the password empty and the API makes one; it is shown once in a dialog, like a password reset. Calls `adminCreateUser` (`Api.js`, multipart `POST /v1.0/admin/users`). Server errors on a field appear under that field. Meant for seeding member accounts that post to the forum.

- **Composer toolbar sticks to the bottom of the screen while scrolling (branch `claude/peaceful-franklin-jut3vv`; lint only):** in `src/components/forum/ComposerForm.js` the toolbar block (H1-H4, B, I, link, code, quote, lists, plus the attach row) is `sticky bottom-0 z-10` with a solid card background, so a long post keeps its formatting buttons in view. Only the `/composer` page uses this; the quick create modal (`CreatePostModal.js`, `MarkdownToolbar.js`) is unchanged.

- **"Bài viết liên quan" under a post's comments (branch `claude/admiring-babbage-atfp53`; lint + `next build` only, not run in a browser):** `src/components/forum/RelatedPosts.js`, rendered in `PostClient.js` as a card below the comments card. It calls `getRelatedPosts(id)` (`GET /v1.0/topics/{id}/related`, `Api.js`) and hides itself when the list is empty. Each row: thumbnail (first photo or `cover_url`), title (2 lines), author with `UserName`, subforum chip, time, comments, views. Ranking is done by the API (same subforum first, then shared title words and hashtags, at most 6 posts). Rule: a new related-list block goes through this component, not a copy.

- **Points milestones modal: numbers on one line, scrollbar at the edge (branch `claude/sharp-mccarthy-9m0tsw`, after PR #64; syntax-checked only):** the points column was `w-12`, so 4-digit milestones (1000, 2250) wrapped - now `min-w-[3.5rem] whitespace-nowrap tabular-nums`. The list cancels the Modal body's 24px side padding (`-mx-6 px-6`) so its scrollbar sits at the modal's right edge.

- **Facebook group banner at the top of the home page (branch `claude/magical-babbage-svj4fp`; lint only):** `src/components/home/FacebookGroupBanner.js`, first item in `HomeClient.js`: Facebook logo + "Cùng tham gia nhóm của CBH Youth Online trên Facebook" with a link to `https://www.facebook.com/groups/cbhonline` (new tab). The X button hides it for good in that browser (localStorage `cbh_fb_group_banner_dismissed`); it renders only after mount, so a dismissed banner never flashes. To change the group, edit `GROUP_URL`.

- **Profile pages answered 500 to logged-out visitors; public chat names show the user's name style (branch `claude/vibrant-fermat-bfiwlx`; lint + `next dev` against the live API, not built):** `PostItem`'s `truncateHtml` used `document.createElement`, which throws in the server render, so every profile with posts (`/[username]`) failed for guests and bots - and the link preview card (`/api/link-preview`) drops non-2xx pages, so links to profiles never got a card in chat (public chat already draws `LinkPreviewCard`). It is now plain string code (strip tags, decode / escape entities), same output on server and client. Public chat messages and the participants list already draw `UserName` / `AvatarFrame` from `profile_theme`; the API now sends it there (same branch in the API). Rule: no `document` / `window` in code that runs during render.

- **Teachers = admins; home shows members' posts only (branch `claude/inspiring-galileo-eqs38a`; not linted or built - no `node_modules` here):** new `src/utils/roles.js` (`STAFF_ROLES`, `isStaffRole`) replaces the `role === "admin"` checks in the admin login, `/admin/users` (tag colour, protected actions), `PostItem` (edit/delete menu), `GiftPointsModal`, `ProfileCard` / `RankingCard` (no rank for staff) and the subforum author badge. The home feed filtering is done by the API (same branch there: `Topic::fromMembers()` on `/topics/feed` and `/home`), so posts by the youth union account and admins / teachers no longer appear in "Bài viết mới nhất" / "Bài viết nổi bật"; they stay in "Tin tức Đoàn", forums and profiles.

- **`/guide/points` and `/policy/forum-rules` link straight to posts 262122456 and 173336279 (branch `claude/funny-cori-mk2cc3`; not linted or built - no `node_modules` here):** the page looked the guide up by title (`getPostUrl`) and showed "Không thể tải hướng dẫn điểm số" when that lookup failed. It is now a server `redirect()` to `/Admin/posts/262122456-<slug>`; the post page fixes the URL itself if the author or title changes. `/policy/forum-rules` had the same lookup and is now the same redirect. To point either at another post, change `POINTS_GUIDE_POST_ID` (`src/app/guide/points/page.js`) or `FORUM_RULES_POST_ID` (`src/app/policy/forum-rules/page.js`).

- **Profile: the points milestones open in a real modal (branch `claude/sharp-mccarthy-9m0tsw`; syntax-checked only, not built or run):** clicking "Điểm" on a profile drew the milestones panel inline at the bottom of the page with no overlay, so it landed on top of the sidebar. `ProfileClient.js` now renders it in an antd `Modal` (centred, close button, dark mode from `AntdProvider`), with design-system colours.

- **Dynamic share images, like GitHub's (branch `claude/jolly-volta-2p5f2n`; see the build note below):** new route handlers under `src/app/api/og` (Node runtime, `next/og`): `post/[id]` (title, a preview of the post's markdown - headings, lists, quotes, code blocks, via `src/lib/og/markdown.js` -, first photo, author, subforum, votes / comments / views), `profile/[username]` (cover, avatar, name + verified tick, bio, tier, posts / followers / points) and `page` (generic card from `title`, `description`, `label` query, text capped). Data comes from the public API without cookies, so private / followers-only / missing posts get the plain brand card. Images are fetched and sniffed (satori decodes only PNG / JPEG / GIF; anything else falls back to an initial-letter avatar). Inter (Regular / Bold / ExtraBold, full Vietnamese coverage) is bundled in `src/assets/fonts` and traced into the serverless bundle by `experimental.outputFileTracingIncludes` in `next.config.mjs`. Cache: 1 h browser, 1 day CDN, stale-while-revalidate. Wired into post, profile (+ tabs), `/forum/[forumId]` and `/forum/[forumId]/[subforumId]` metadata. Other pages still use `/images/cyo_thumbnail.png`; to give one a card, call `getOgImageURL("/page", {title, description, label})`.

- **Cover picture for posts without a photo (branch `claude/eloquent-turing-56wgc0`; not linted or built):** `FeaturedPosts.js`, `LatestPosts.js` and `pickFeaturedPosts` use the API's new `cover_url` (first video frame, or the post's markdown drawn as a page) when `image_urls` is empty. The post itself and its kind label ("Thảo luận" / "Video") are unchanged. Needs the API's migration and `php artisan topics:generate-covers` for old posts.

- **Fix ESLint Unescaped Entities in Search Dropdown (branch `fix/unescaped-entities-and-build`)**:
  - `src/components/include/navbar.js` & `src/app/search/SearchClient.js`: Escaped raw double-quote characters in search autocomplete prompt labels using `&ldquo;...&rdquo;`, resolving Next.js build and Playwright test failure `react/no-unescaped-entities`.

- **Search Suggestions Popover & Admin Access Fix (branch `fix/search-suggestions-autocomplete`)**:
  - `src/app/admin/AdminShell.js`: Fixed crash where `import Api from "@/app/Api"` imported `undefined`, causing `Api.getCurrentUser()` to fail synchronously and block admin entry indefinitely on the spinner. Fixed authentication check to support `getTokenFromAnywhere()` with `migrateTokenToCookies()`, and allowed immediate optimistic access for known staff while verifying role asynchronously.
  - `src/utils/roles.js`: Made `isStaffRole()` case-insensitive and resilient to whitespace.
  - `src/components/include/navbar.js`: Added live search suggestions popover dropdown to the top global navbar. Displays trending/suggested topics fetched from server on focus and click-outside dismissal. As the user types, presents a quick direct-search action along with matching hashtag topic pills.
  - `src/app/search/SearchClient.js`: Integrated live autocomplete dropdown on search input. Added persistent horizontal trending suggestions chips row below filter tabs for instant one-click hashtag filtering across all views. Fixed premature zero-result flash by guarding with `hasSearched` state.
  - `src/components/home/HomeHero.js`: Added quick trending suggestion chips below the hero search bar on the homepage, allowing one-click discovery.

- **Server-driven Search Suggestions & Admin Button in Left Sidebar (branch `feat/search-suggestions`)**:
  - `src/app/Api.js`: Added `getSearchSuggestions` calling `GET /v1.0/search/suggestions`.
  - `src/app/search/SearchClient.js`: Integrated server-driven suggestions displaying real trending tags and topics above empty search prompt. Clicking a suggestion automatically runs a hashtag search.
  - `src/components/layout/SidebarNav.js`: For logged-in users with staff/admin role (`isStaffRole(currentUser?.role)`), dynamically renders an admin navigation button ("Quản trị viên" with `ShieldAlert` icon and "Admin" badge) in the desktop left sidebar and mobile drawer leading directly to `/admin`. Non-admin users do not see this button.

- **Admin 403 Forbidden Access Restriction & Outward Call Ringing Status**:
  - `src/app/admin/AdminShell.js`: Restricted non-staff/non-admin users from accessing `/admin/*` routes. Validates local user role and verifies via `Api.getCurrentUser()`. If user is not staff (`!isStaffRole(role)`), displays Ant Design 403 `Result` ("Truy cập bị từ chối...").
  - `src/components/call/ActiveCallModal.js` & `src/contexts/provider/CallProvider.js`: When initiating outgoing call, status starts as "Đang kết nối...". Once `initiateCallApi` connects and returns call data, switches status to `ringing` ("Đang đổ chuông...") and plays outgoing ring sound.

- **Quiz result score percentage ring & WebView hydration / admin login loop fix**:
  - In `src/app/explore/quiz/QuizClient.js`, added an SVG segmented circular progress ring displaying exact correct (green `#319527`) vs wrong (red `#ef4444`) percentages with centered breakdown tallies (`✓` correct and `✗` wrong) when quizzes are completed.
  - In `src/components/LoadingWrapper.js`, resolved fatal SSR/client hydration mismatch by aligning initial state between SSR and client, and bypassed duplicate loading overlay on `/admin` and `/explore/games`.
  - In `src/app/admin/AdminShell.js`, added cookie auth verification check to prevent infinite redirect loops on mobile WebView entry.
  - Resolved merge conflicts with `origin/main` for PR #83.
- **Admin UI for Forced OTA Upgrade Management (`/admin/app-ota`)**:
  - Added new admin page `src/app/admin/app-ota/page.js` linked in `AdminShell.js` sidebar under "HỆ THỐNG & APP".
  - Allows administrators to remotely enforce OTA auto-updates across mobile clients regardless of client in-app settings.
  - Supports setting minimum version/build (`min_version` - oldest version affected) and maximum version/build (`max_version` - highest version forced to upgrade), target channel including "All branches" (`all`), and custom notice/reason messages.
  - Added API method `adminUpdateAppOta` in `src/app/Api.js` and audit log label `ADMIN_FORCE_OTA_UPDATE` in `src/app/admin/audit-logs/page.js`.
- **Admin UI for Mobile App Icon Management (`/admin/app-icon`)**:
  - Added new admin page `src/app/admin/app-icon/page.js` linked in `AdminShell.js` sidebar under "HỆ THỐNG & APP".
  - Allows administrators to inspect current active/seasonal icon status, select any available preset (TeachersDay, Christmas, NewYear2026, Dark, Clear, Tinted, Classic, SchoolCrest), toggle `Force Override` (for all users vs default only), supply an optional reason, or reset back to automated seasonal calendar (with New Year season spanning from Tết Dương Lịch to hết Tết Âm Lịch).
  - Added API endpoints `getAppConfig` and `adminUpdateAppIcon` in `src/app/Api.js`.

- **Student verification submit button uses the theme colours (branch `claude/gracious-dirac-cranie`; not linted or built):** in `SettingsClient.js` the "Gửi yêu cầu xác minh" button had `!bg-green-600 ...` overrides, which forced a bright green fill under antd's dark disabled text. The overrides are gone: it is a plain antd `type="primary"` button (`colorPrimary` green when enabled, antd's grey when disabled). Don't force `!bg-*` on antd buttons - it breaks the disabled state.

- **Profile cover without an uploaded photo is blurred (branch `claude/loving-faraday-c5ji6k`; not linted or built - no `node_modules` here):** when a profile has no `cover_photo_url` and no theme banner, `ProfileClient.js` still uses the avatar as the cover, now with `blur-[100px] opacity-30` over a `bg-gray-300 dark:bg-neutral-600` box. An uploaded cover is shown as is, with no blur.

- **Admin dashboard rebuilt around the sidebar (branch `claude/optimistic-knuth-ujrmdb`; lint + `next build` only, not run in a browser):** `src/app/admin/page.js` now reads `NAV_GROUPS` from `AdminShell.js` and draws one panel per sidebar group (Nội dung / Người dùng & ví / Cửa hàng) with a card per item: icon, label, a figure from `GET /v1.0/admin/overview` (`ITEM_META` maps route → overview key + caption) and an amber "Cần xử lý" badge when something is waiting. A "Cần xử lý" panel on top gathers every waiting item across groups; the hero counts them and has a "Làm mới" button. The 14-day trend chart and the report breakdown stay below. A new sidebar item appears on the dashboard by itself - add an `ITEM_META` row to give it a number. Needs the API's overview change from the same branch (`pending_moderation`, `pending_violations`, `new_feedback`, `pending_student_verifications`, `conversations`, `messages_today`, `broadcasts`, `shop_products`, `shop_categories`, `audit_logs_today`); missing keys just show "Mở trang".

- **Pro Plus tier (2250 points): your own image as avatar frame and profile frame (branch `feat/custom-frames`; syntax-checked only, not built or run - needs the API's PR 57 deployed and migrated):**
  - **Tier** `pro_plus` ("Thành viên Pro Plus"): `MemberTierBadge` (crown with a plus, amber), the perk text in `ProfileClient.js`, the row in `PointsInfoSidebar`. `pro` (2000) is no longer described as the highest tier.
  - **Drawing.** `avatar_frame` / `profile_frame` may be `custom`; the image's address comes from the API as `avatar_frame_url` / `profile_frame_url` (kept by `normalizeTheme`, only `http(s)` addresses). Avatar: `getAvatarFrame` returns `{type: "image", src, scale: 1.25}`, which `AvatarFrame` already drew - so it shows everywhere an avatar frame does. Profile: `ProfileFrame` draws it as a nine-slice border with CSS `border-image` (slice 25%, the middle never drawn); class `.profile-frame-custom` in `globals.css` sets the thickness from the box's smaller side (`clamp(6px, 14cqmin, 40px)`, 24px where `cqmin` is unknown). No address = no frame.
  - **Editor** (`ProfileCustomizer`): a "Khung tự tải lên" row under each frame slot - upload / replace / delete, the rules read from `theme_editor.custom_frames.rules`, a lock with the points needed below the tier. An upload is stored at once and puts `custom` in the draft; others see it after Save. The addresses are added to the preview theme only (`themed`, `previewTheme`) and never sent back. `custom` also appears in the frame pickers and the milestones list by itself (they read the API's option lists). Api: `uploadCustomFrame`, `deleteCustomFrame`.
  - **Admin** `/admin/users`: "Gỡ khung" on accounts with 2250+ points (`adminRemoveCustomFrames`, removes both images).

- **Passkeys on the Play Store build: its real signing certificate is in `assetlinks.json` (branch `fix/assetlinks-play-cert`; JSON checked, not built):** `public/.well-known/assetlinks.json` lists a third fingerprint for `com.fatties.youth`, `AB:F8:D1:0A...17:51:EF` - the certificate an app installed from Google Play is actually signed with (read off an installed build). Android refused passkeys there because the file only had the GitHub build key and another certificate that had been taken for the Play key. The API's `WEBAUTHN_ANDROID_ORIGINS` got the same certificate. Google caches the file, so phones can take a while to see the change.

- **Game sandbox allows pop-ups again (branch `fix/game-sandbox-popups`; not built, not run in a browser):** after the sandbox below went live, some Famobi games did nothing when "Play" was pressed. Not reproduced (no browser on the dev machine); the step after "Play" is Famobi's opening ad (Google IMA), and Google's ad code expects pop-ups in a sandboxed frame, so `allow-popups allow-popups-to-escape-sandbox` are back in `GamePlayClient.js`. `allow-top-navigation` stays off - a game still cannot replace the page. On the website a game's ad / "More Games" click opens a new tab again; in the mobile app the game WebView now refuses to leave chuyenbienhoa.com itself (`GamePlayScreen`, branch `dhphuc`, needs no new native build). If a game still stalls, the next thing to try is removing the `sandbox` attribute for that test.

- **Game embeds are sandboxed (branch `feat/game-iframe-sandbox`; not built, not run in a browser):** the game `<iframe>` in `src/app/explore/games/[slug]/GamePlayClient.js` has `sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock allow-forms allow-modals allow-downloads"`. Left out on purpose: `allow-popups` and `allow-top-navigation`, so a game's ads and "More games" buttons can't open another tab or navigate the page away (in the app's WebView that sent the user out to the browser). Checked by reading each game's scripts, not by playing: nothing they use is outside these permissions except `window.open` (Radius Raid, Minecraft 1.5.2, Famobi links - now does nothing). **Merge the API's game seeder change first** (Om Nom Run / Tower Crash 3D moved off Famobi affiliate `A1000-1`): with the old URLs those two only show a "Play" button that needs a new tab, and would be stuck. A new game that needs a permission (e.g. payment, popups for login) gets it added here, not by removing the sandbox.

- **Admin tables that could not be scrolled sideways on phones (branch `fix/admin-table-scroll`; not built or run locally):** three tables fitted every column into the screen width instead of scrolling. `/admin/reports` and the product variant table (`VariantEditor.js`) used `scroll={{ x: true }}` (the table shrinks to its box) - now `"max-content"` like `ResourceTable`. `/admin/reports` ("Lý do") and `/admin/shop/categories` ("Mô tả") had a column with `ellipsis`, which makes antd use `table-layout: fixed`; they now truncate inside `render`, and `ResourceTable` sets `tableLayout="auto"`. Rule for admin tables: `scroll={{ x: "max-content" }}`, no column `ellipsis`.

- **Stories in the moderation queue (branch `feat/story-moderation`; not built locally):** the API now holds a story with a photo or video until an admin approves it. `/admin/moderation` lists them (type filter "Tin"): the row shows the photo / video itself (`StoryCell`, from the row's `story`) with the text on it; Duyệt / Từ chối work as for posts. `CreateStoryModal` tells the author when the new story is waiting (`response.data.moderation.status === "pending"`), `StoryViewer` labels the author's own held story ("Đang chờ kiểm duyệt - chỉ bạn nhìn thấy"), and the pending / approved / rejected notifications say "Tin" when `data.content_type === "story"` (`reviewedLabel` in `NotificationItem.js`). Admins' own posts, comments and stories are never held.

- **Admin: warn / remove content with a notification to the author, student & class violation reports (branch `feat/admin-moderation`; lint only, not built or run):** `src/app/admin/_components/ModerationActions.js` - `WarnButton` / `RemoveButton` open a dialog (optional note, max 500; remove has "Thông báo cho người đăng", on by default) and call `POST /v1.0/admin/moderation-actions/{warn,remove}` (`adminWarnContent` / `adminRemoveContent`; `report_id` closes the report as resolved). Used on `/admin/reports` (per report, unless the target is a user or already gone), `/admin/posts` and `/admin/comments` (their delete now goes through `remove`, so the author is told), and per message in the `/admin/messages` viewer (members' live messages; guests and deleted messages keep the old delete / purge). Reports: "Nội dung liên quan" follows the API's `target` (post, comment `#comment-id` + excerpt, message → `/admin/messages?conversation=&message=`, which the messages page reads to open the conversation at that message, story, user; "đã bị xóa" tag), and a "Loại nội dung" filter (`type`, incl. `comment`). New `/admin/violations` ("Vi phạm HS & lớp"): the app's student / class violation reports in two tabs, status filter + search, "Xử lý" (status + admin notes) and delete (`adminGetViolationReports`, `adminReviewViolationReport`, `adminDeleteViolationReport`). Notifications: `content_warning` ("Cảnh cáo: bài viết/bình luận/tin nhắn/tin gần đây của bạn...") opens the post / comment or the chat at the message; `content_deleted` names the content type when the API sends it and opens nothing; both show the moderator's note and the excerpt (`NotificationItem.js`).

- **iOS 15, second fix + version 4.1.2 (branch `fix/ios15-echo`; not built locally):** after PR #50 the site still stayed on its splash screen on iOS 15. The live chunks showed laravel-echo's class `static {}` block still there - `transpilePackages: ["laravel-echo"]` did not lower it (the chunk came out byte-identical), so that line is removed. laravel-echo added the block in 2.4.0 (both its ESM and CommonJS builds; 2.3.0 and older have none), so it is now pinned to exactly `2.3.0` - do not bump it past 2.3.x without checking `dist/echo.js` for `static{`. Package version bumped to 4.1.2.

- **The site runs on iOS 15 again (branch `fix/ios15-safari`; not built locally - the Vercel preview builds it):** Safari 15 (and the app's WebView there) stops a whole JS chunk at the first syntax it doesn't know, so games, the admin panel and the site itself stayed on the splash screen. Found by scanning the live chunks: (1) `laravel-echo` 2.5 ships a class `static {}` block (Safari 16.4+) - `transpilePackages` did not fix it, see the entry above (pinned to 2.3.0); (2) `mdast-util-gfm-autolink-literal` 2.0.1 (from `remark-gfm`) has a regex **literal** with lookbehind `(?<=...)` (Safari 16.4+) - pinned to 2.0.0 (no lookbehind) with npm `overrides`; (3) `MarkdownRenderer`'s hashtag / mention regexes used lookbehind - rewritten to capture the preceding character instead (same output). Rule: no `(?<=` / `(?<!` in our code, and check new dependencies against Safari 15.6 (antd's URL form rule still builds a lookbehind at runtime - only hit by URL validation in forms).

- **Ezoic integration, off by default (branch `feat/ad-slots`; lint only):** set `NEXT_PUBLIC_EZOIC_ENABLED=true` to load Ezoic's privacy (CMP) + `sa.min.js` + analytics scripts in `layout.js` and turn the AdSense scripts off (other ad tags interfere with Ezoic). `src/lib/ezoic.js` (`runEzoic` command queue), `src/components/ads/EzoicAd.js` (`<EzoicAd id={placeholderId} />`, id from the Ezoic dashboard, never 900-999), `EzoicRouteHandler.js` (re-requests ads on route change). **Still to do outside the code:** Ezoic account + site, placeholder ids, ads.txt: with the flag on, `next.config.mjs` 301s `/ads.txt` to Ezoic's manager (`srv.adstxtmanager.com/19390/chuyenbienhoa.com`, id 19390 is the one Ezoic's docs give; check it against your dashboard) and `public/ads.txt` is the fallback while it's off - add the AdSense line to the manager file in the dashboard first, Google MCM.

- **AdSense loader script added in `layout.js` (client `ca-pub-9033651898132595`, matches `ads.txt`) next to the self-hosted slots below.**

- **Self-hosted ad slots (branch `feat/ad-slots`; lint only, not run in a browser):** no ad network (no AdSense). `src/data/ads.js` lists the creatives per slot (`feed-inline`, `sidebar`; add a paying advertiser with `sponsor: true`, optional `startsAt`/`endsAt`); `src/components/ads/AdSlot.js` shows one at random, labelled "Quảng cáo" / "Tài trợ", and hides in app mode. Placed after every 5th post in `/feed` and under the ranking card in `RightSidebar.js`. Ships with house ads (gift shop, "Đặt quảng cáo" → `/ads`).

## More docs in this repo
`WEB_PUSH_NOTIFICATIONS.md`, `BACKGROUND_PUSH_ANALYSIS.md`, `CHAT_NOTIFICATION_SUMMARY.md` (push/chat notifications); `SEPAY_LARAVEL_DOCS.md`, `SEPAY_QR_CODE_DOCS.md`, `SEPAY_WEBHOOK_DOCS.md` (wallet deposits via SePay).
