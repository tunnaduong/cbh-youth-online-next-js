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
| Forum | `/forum/[forumId]/[subforumId]`; posts at `/[username]/posts/[id]-[slug]` (related posts under the comments: `components/forum/RelatedPosts.js`); comment composer supports image/GIF attachments and GIPHY search (`components/forum/CommentInput.js`, `GifPicker.js`) |
| Composer | `/composer`: rich editor (TipTap, mentions, slash commands, image compression) |
| Profiles | `/[username]`, `/[username]/[tab]`. Discord-style profile theme: frames, effects, name styles, points milestones (`src/lib/profileTheme.js`, `src/lib/nameFonts.js`) |
| Chat | `/chat` (private and group chat, realtime), `/invite/[token]` (group invite) |
| Ads | `/admin/ads` (`src/app/admin/ads/page.js`), `src/components/ads/ManagedAd.js` (API-backed with Adsterra fallback), `src/components/ads/ManagedNativeSlot.js` (native-ad boxes "Nội dung được tài trợ" = `post-sponsored`, "Gợi ý dành cho bạn" = `related-posts-native`), `src/components/ads/AdSlot.js`, `src/components/ads/AdBlockerModal.js` (adblocker notice popup), `src/data/ads.js` |
| Stories | `src/components/stories` (viewer, overlays in `src/lib/storyOverlays.js`) |
| Explore | `/explore`, `/explore/games` (+`[slug]`), `/explore/quiz` (+`custom`), `/explore/study-materials` (+`[id]`, `upload`), `/explore/universities`, `/explore/timetable` (class timetable, `src/lib/timetable.js`), `/explore/lookup` (+`thpt`, `grade-10`, `grades`), `/explore/ranking`. Shared sidebar helper: `getExploreSidebarItems()` in `src/data/exploreFeatures.js` (includes a "Quay lại diễn đàn" back button to `/`) |
| Donate | Floating "Ủng hộ" button bottom-right on every page (`src/components/donate/DonateButton.js`): SePay QR, no points |
| Points & money | `/wallet` (+`deposit`, `withdraw`; SePay QR, see `SEPAY_*.md`), `/guide/points`, `/explore/ranking` (legacy `/users/ranking` redirects permanently in `next.config.mjs`) |
| Print requests | `/explore/print-requests` (user page: submit documents, track status; linked from Explore, `EXPLORE_FEATURES`), `/admin/print-requests` (staff list, `ResourceTable`), `/admin/print-requests/[id]` (preview + print the document, status actions, timeline) |
| Shop | `/shop` (the main gift shop is the separate repo) |
| Search / saved / archives | `/search`, `/saved`, `/my-archives` |
| Lookup | `/explore/lookup` (picker; Explore's "Tra cứu điểm thi" points here), `/explore/lookup/thpt` (Ninh Bình graduation exam, captcha), `/explore/lookup/grade-10` (Ninh Bình grade 10 entrance), `/explore/lookup/grades` (Chuyên Biên Hòa semester grades). Legacy `/lookup` and `/lookup/*` redirect permanently to `/explore/lookup` and `/explore/lookup/*` in `next.config.mjs`. Shared shell: `components/lookup/LookupShell.js` |
| Content pages | `/youth-news`, `/jobs`, `/ads`, `/about`, `/contact`, `/help` (+`[categorySlug]`), `/policy/{forum-rules,privacy,terms}`, `/feedback`, `/confession` (`/cfs` & `/confessions` redirect permanently to `/confession`; anonymous submission to CBH Youth Online Facebook page, linked from left sidebar & Explore), `/wrapped` (CBH Wrapped 2026 interactive 1:1 story cards + 1080×1080 PNG export/share) |
| Account | `/login` (+ Google/Facebook OAuth, two-factor code step), `/register`, `/password/reset`, `/email/verify`, `/settings` (+`appearance`; the Account tab holds two-factor settings and logged-in devices, `src/components/settings`), `/unsubscribe`, `/auth/{set-token,complete}` |
| Links | `/link/[token]` (outbound-link warning page; the token is the URL in base64url, shared format with the app), `/open/[type]/[value]` (app deep-link opener), `/api/link-preview` (OG preview cards) |
| Share cards (OG image) | Drawn by the API: `getOgImageURL()` (`src/utils/seo.js`) gives `${NEXT_PUBLIC_API_URL}/v1.0/og/{post/[id],profile/[username],page?title=&description=&label=}` (1200x630 JPEG, API `OgImageService`), set as `openGraph.images` / `twitter.images` in each page's `generateMetadata`. The old `/api/og/*` routes here only 308 to those (`src/app/api/og/redirect.js`) because crawlers keep old og:image URLs |
| MCP server (LLMs) | `/api/mcp` (`src/app/api/mcp/route.js`, `src/lib/mcp/{client,tools,server}.js`, docs in `MCP.md`): Streamable HTTP JSON-RPC 2.0 MCP server so Claude Code and other LLMs can browse, search, publish Markdown posts, comment/reply, edit, delete, and vote using a Sanctum bearer token |
| Easter egg | `/egg` (rewritten to `public/egg.html` in `next.config.mjs`) |
| Admin | `/admin/*`: dashboard, posts, comments, moderation, confessions (`/admin/confessions`, footer settings at `/admin/confessions/settings`), reports, student/class violation reports (`/admin/violations`), users (incl. creating an account by hand), student verifications, deposits, withdrawals, feedback, messages, notifications, study materials, shop (categories, products, orders) |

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
- Production runs on **Cloudflare Workers** via `vinext` (`vite.config.ts`, `cloudflare.config.ts`): Workers Builds rebuilds on every push to `main` (`npm run build:vinext`, then `cf deploy --prebuilt`). Old Vercel / Netlify projects may still exist but no longer serve the domain.
- **Worker limits (1102 errors):** keep server work small - no image rendering or other heavy CPU in route handlers, no barrel imports of big icon libraries (`react-ionicons`: import `react-ionicons/lib/<Icon>`; vinext ignores `modularizeImports`), never import `@/app/Api` (axios) from a server component (use `serverFetch`), wrap data shared by `generateMetadata` and the page in React `cache`, and don't `console.log` whole API responses.
- **`main` is not protected** (branch protection was removed, 2026-11). Commit and push straight to `main`; no pull request, no required review. Cloud Claude sessions must never open a PR (rule at the top of AGENTS.md).
- Each push to `main` also runs the **Playwright E2E** workflow (`.github/workflows/e2e.yml`) - nothing blocks the push, so run `npm run lint` (and `npm run build:vinext` when you can) before pushing, and check the run afterwards.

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

- **Security hardening across OAuth, MCP OAuth, XSS sanitization, redirects, headers, and secrets** (`src/utils/{htmlSanitizer.js,externalLink.js,oauthServer.js,savedAccounts.js,cookies.js}`, `src/components/{ui/MarkdownRenderer.js,forum/PostItem.js,forum/Comment.js,study-materials/PreviewModal.js,marketing/SEOContent.js}`, `src/app/{login,register,auth}/*`, `src/lib/mcp/oauth.js`, `src/app/oauth/authorize/AuthorizeClient.js`, `next.config.mjs`, `vercel.json`, `.env.example`; not run locally — no Node/npm CLI): added `htmlSanitizer.js` + strict iframe rebuilds across Markdown preview and rendered UGC; added `safeRedirectPath()` on login/register/OAuth/saved-account redirects; added `oauth_state` CSRF cookie checks and moved OAuth callback tokens out of URL query strings into cookies; renamed `NEXT_PUBLIC_{GOOGLE,FACEBOOK}_CLIENT_SECRET` -> `GOOGLE_CLIENT_SECRET`/`FACEBOOK_CLIENT_SECRET`; removed fallback secrets in `mcp/oauth.js` (requires `MCP_OAUTH_SECRET`), enforced single-use code `jti` tracking, and displayed `redirect_uri` on consent screen; added security headers in `next.config.mjs` & `vercel.json`; deleted `test-push.sh` containing VAPID private key.

- **Nhãn kiểm duyệt cạnh tên và cuộn tới bình luận từ thông báo** (`src/components/forum/{PostItem,Comment}.js`, `PostClient.js`): nội dung pending có nhãn; đường dẫn thông báo tới comment cuộn tới anchor sau khi nội dung tải.

- **Bỏ nút tạo thảo luận khỏi thanh bên phải** (`src/components/layout/RightSidebar.js`): thẻ xếp hạng thành viên bắt đầu ngay đầu thanh bên.

- **GIPHY picker in post comments** (`src/components/forum/{CommentInput,GifPicker}.js`, `src/app/Api.js`): trending/search GIF tray matches mobile; selected GIFs join the regular comment image upload flow. Reset Tailwind Forms' default input border and padding on the search field.

- **Tối ưu hiệu năng và hỗ trợ tiếp cận trang chủ theo PageSpeed mobile** (`src/components/home/*`, `src/components/stories/StoriesSection.js`, `src/components/ads/AppDownloadAdSlider.js`, `src/layouts/HomeLayout.js`; `npm run lint`, `npm run build:vinext`): ảnh nổi bật được tải eager với fetch priority cao; banner dành sẵn chỗ trước khi kiểm tra thiết bị để giảm CLS; homepage yêu cầu WebP đúng kích thước cho ảnh bài viết, story, thumbnail và avatar; giữ key `v` cuối URL avatar để cache mới khi cập nhật ảnh; tăng vùng chạm carousel, sửa cấu trúc danh sách định nghĩa và thêm landmark `<main>`. Biến thể ảnh được tạo và cache ở API.

- **Admin: show confession editing-behavior fingerprint** (`src/app/admin/confessions/page.js`, `ConfessionDeviceSummary`, `ReviewModal`; syntax-checked only, not run): the mobile app now sends `client_meta.client.edit_behavior` (edit duration, active typing ms, paste/backspace/idle counts, category/agreement/image-edit counts, app-background events) with every confession submission - `ConfessionDeviceSummary` shows a quick "⏱Ns" / "Dán xN" tag per row, and the detail modal's device-info card shows the full breakdown. No API change needed (`client_meta` is already free-form JSON); raw data is still visible in "Xem toàn bộ metadata chi tiết".
- **Calls: video both ways, renegotiation, voice->video upgrade** (`src/contexts/provider/CallProvider.js`, `components/call/ActiveCallModal.js`, `CallMessageCard.js`; syntax-checked only, needs device/browser testing): offers/answers are de-duplicated by SDP (the app's ICE-restart and camera-on offers used to be ignored), the offerer always adds a receive-only m-line for a kind it can't send (camera denied no longer means "no incoming video"), codec prefs only on the offerer from send∩receive caps. Camera button on voice calls upgrades via the API's `call_type` signal; screen share works without a camera (renegotiates) and keeps `video_state` right; `video_state` applied by `seq`. Debug: `?debugCall=1` logs `[CallStats]` (m-lines, frames in/out, route).

- **The two native-ad boxes are managed in `/admin/ads`** (`src/components/ads/ManagedNativeSlot.js`, `NativeBanner.js`, `forum/RelatedPosts.js`, `admin/ads/page.js`; lint only, checked on prod after deploy): "Nội dung được tài trợ" (under a post / in the feed, placement `post-sponsored`) and "Gợi ý dành cho bạn" (bottom of "Bài viết liên quan", placement `related-posts-native`) no longer hard-code the Adsterra Native Banner. They read `/v1.0/ads?placement=...`, keep their title row, and stack every live creative (HTML/script in an auto-height iframe, or a linked image). The API seeds each placement with the old script; while a placement has no rows at all the old script is the fallback, and with rows but all switched off (`X-Placement-Managed: 1`) the box is hidden.

- **Worker 1102 (exceeded resources) reduced: smaller server bundle, fewer Worker invocations** (`cloudflare.config.ts`, 20 files importing `react-ionicons`, `src/components/ui/Lottie.js`, `src/app/explore/{games/[slug],study-materials/[id]/view}/page.js`, `src/app/[username]/{page,[tab]/page,posts/[postId]/page}.js`, `src/utils/serverFetch.js`, `src/app/sitemap.js`, `src/app/layout.js`, `public/favicon.ico`; lint + `npm run build:vinext`, checked on prod after deploy): Cloudflare analytics showed ~1,200 `exceededResources` (1102) a day across every route, even `/favicon.ico` - the whole isolate dies, so all its in-flight requests fail. Fixes: (1) **vinext ignores `modularizeImports`**, so `import { X } from "react-ionicons"` bundled all 1,300 icons (2 MB) into the SSR and client chunks of most pages - every import is now `import X from "react-ionicons/lib/X"`; (2) two server pages imported the axios client `@/app/Api` (axios + every endpoint in the RSC bundle) - now `serverFetch`; (3) `Lottie` loads `lottie-react` in the browser only; (4) post/profile pages fetched the same API data twice (`generateMetadata` + page) - wrapped in React `cache`; the post page no longer `console.log`s the whole post on each request, and `serverFetch` no longer logs 404s or full bodies; (5) `@vercel/analytics` removed (its `/_vercel/insights/*` requests rendered the 404 page on the Worker); `public/favicon.ico` added (was a 404 render too); (6) `runWorkerFirst` skips `/images/*`, `/assets/*`, `/sounds/*`, `/sw.js`, `/favicon.ico`, `/robots.txt` (served from the asset store without the Worker); (7) sitemap cached 1 h; (8) Workers Logs on (30% sampled, query strings redacted) to see `exceededCpu` vs `exceededMemory` per URL. Worker JS went from 11.1 MB to 8.9 MB.

- **Share cards moved to the API: `/api/og/*` sent empty images** (`src/utils/seo.js` `getOgImageURL`, `src/app/api/og/{redirect.js,post,profile,page}`; removed `src/lib/og`, `src/assets/fonts`, `public/og-fonts` and the `outputFileTracingIncludes` entry; eslint only, checked on prod after deploy): on Cloudflare Workers `next/og` (satori + resvg) took 0.8-2 s of CPU per card and the Worker was killed (`exceededCpu` in `wrangler tail`) after the `200 image/png` headers had gone out, so post and profile cards came back with 0 bytes (`/api/og/page` sometimes squeezed through). The API now draws them (`GET /v1.0/og/*`, GD); the old addresses answer 308 to the new ones. Rule: no image rendering (or other heavy CPU work) in a route handler on Workers.

- **Fix: story images did not load in the web viewer** (`src/components/stories/StoryViewer.js`): the image `src` was guarded on `typeof process !== "undefined"`, which is false in the browser, so it fell back to a relative `/storage/...` path on the web domain (404) and the viewer stayed black. It now always prefixes the inlined `NEXT_PUBLIC_API_URL`. Rule: never guard `process.env.NEXT_PUBLIC_*` on `typeof process`.

- **Chat follows Yoyo AI's streamed reply** (`src/components/chat/ChatConversation.js`): while a reply streams (`is_streaming` bubble from `ChatProvider.handleAiStream`) the list keeps its newest words in view. `stickToBottomRef` records on scroll whether the list was at the bottom (within 120px) - the old check measured after each render, so a big streamed chunk pushed the bottom past its 100px threshold and the list stopped following. A new answer always brings the list down; scrolling up mid-answer stops the follow until the user is back at the bottom.

- **Fix: `ads.txt` not found on `chuyenbienhoa.com`** (`next.config.mjs`): the bare-domain catch-all redirect sent `/ads.txt` to `www.../ads.txt/` (trailing slash added, then a second redirect back), so AdSense's crawler on the root domain never got a 200. `ads.txt` is now excluded from that redirect, so the bare domain serves `public/ads.txt` directly.

- **Yoyo AI token streaming (`ChatProvider`)**: listens to `ai.stream`, shows the live Yoyo AI bubble starting with “Đang tạo...” and appends deltas until the authoritative persisted message arrives.

- **Admin: sắp xếp theo thời gian mới nhất cho Kiểm duyệt AI (`/admin/moderation`) và Quản lý bài viết (`/admin/posts`)** (`src/app/admin/_components/ResourceTable.js`, `src/app/admin/moderation/page.js`, `src/app/admin/posts/page.js`; `npm run lint` & `npm run build:vinext` verified): bổ sung bộ lọc `sort` (`Thời gian: Mới nhất` / `Thời gian: Cũ nhất`, mặc định `newest`) và đồng bộ `sorter` trên cột thời gian (`Gửi lúc` / `Ngày tạo`) trong `ResourceTable` (truyền `(reload, values)` cho `columns`, hỗ trợ `allowClear: false` và `maxWidth: "100%"` trên bộ lọc, xử lý `extra.action === "sort"` ở `Table.onChange`).

- **Fix lỗi không xác minh được Turnstile khi đăng nhập admin/web trên Cloudflare Workers (`vinext`)** (`next.config.mjs`, `INFO.md`, Cloudflare Turnstile widget `CYO`): sau khi chuyển deploy từ Vercel sang Cloudflare Workers qua `vinext`, biến `NEXT_PUBLIC_TURNSTILE_SITE_KEY` không có trong `.env`/`.env.local` khiến `vinext` inline giá trị rỗng vào client & SSR bundle (`turnstileEnabled = false`) và không gửi `turnstile_token` lên `api.chuyenbienhoa.com`. Đã thêm fallback `NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "0x4AAAAAAFOT3XX1ItDa2qD9"` trong `next.config.mjs` (và bổ sung vào `.env`/`.env.local` local), đồng thời cập nhật danh sách domain của widget `CYO` trên Cloudflare để hỗ trợ cả `cbh-youth-online-next-js.fatties.workers.dev`, `localhost` và `127.0.0.1`.

- **Cài đặt footer Confession Facebook (`/admin/confessions/settings`)** (`src/utils/confessionFormatter.js`, `src/data/confessions.js`, `src/app/Api.js`, `src/app/admin/confessions/settings/page.js`, `src/app/admin/confessions/page.js`, `src/app/admin/AdminShell.js`, `src/app/admin/audit-logs/page.js`; Node formatter parity check, `npm run lint`, and `npm run build:vinext` verified): tách logic format bài đăng Facebook sang `src/utils/confessionFormatter.js` đồng bộ 1:1 với backend `FacebookPageService`, thêm trang cài đặt riêng `/admin/confessions/settings` (gắn trong sidebar `HỆ THỐNG & APP` và nút `Cài đặt footer` ở `/admin/confessions`) cho phép admin chỉnh bật/tắt footer, chữ caption (hỗ trợ `{{link}}`), link gửi confession, nội dung bổ sung, hashtag mặc định, tự động thêm hashtag chủ đề, đường kẻ footer và đường ngăn cách bài gộp kèm xem trước trực tiếp (bài đơn theo chủ đề / bài tổng hợp) và khôi phục mặc định. Các modal xem/copy/đăng gộp tại `/admin/confessions` tự động áp dụng `stats.facebook_footer_settings`.

## More docs in this repo
`WEB_PUSH_NOTIFICATIONS.md`, `BACKGROUND_PUSH_ANALYSIS.md`, `CHAT_NOTIFICATION_SUMMARY.md` (push/chat notifications); `SEPAY_LARAVEL_DOCS.md`, `SEPAY_QR_CODE_DOCS.md`, `SEPAY_WEBHOOK_DOCS.md` (wallet deposits via SePay).
