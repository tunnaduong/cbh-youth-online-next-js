import { test, expect, type Page } from "@playwright/test";

/**
 * Every static (no dynamic segment) route in src/app. Kept as one flat list
 * so a new page.js added under src/app shows up here as a reminder to add it.
 */
const STATIC_ROUTES: string[] = [
  "/",
  "/about",
  "/admin",
  "/admin/audit-logs",
  "/admin/comments",
  "/admin/confessions",
  "/admin/deposits",
  "/admin/login",
  "/admin/messages",
  "/admin/moderation",
  "/admin/notifications",
  "/admin/posts",
  "/admin/reports",
  "/admin/shop/categories",
  "/admin/shop/orders",
  "/admin/shop/products",
  "/admin/student-verifications",
  "/admin/study-materials",
  "/admin/users",
  "/admin/violations",
  "/admin/withdrawals",
  "/ads",
  "/auth/complete",
  "/auth/set-token",
  "/chat",
  "/composer",
  "/confession",
  "/contact",
  "/egg",
  "/explore",
  "/explore/games",
  "/explore/lookup",
  "/explore/lookup/grades",
  "/explore/lookup/thpt",
  "/explore/lookup/grade-10",
  "/explore/print-requests",
  "/explore/quiz",
  "/explore/quiz/custom",
  "/explore/ranking",
  "/explore/study-materials",
  "/explore/study-materials/upload",
  "/explore/timetable",
  "/explore/universities",
  "/feed",
  "/guide/points",
  "/help",
  "/jobs",
  "/login",
  "/oauth/authorize",
  "/password/reset",
  "/policy/forum-rules",
  "/policy/privacy",
  "/policy/terms",
  "/register",
  "/saved",
  "/search",
  "/settings",
  "/shop",
  "/unsubscribe",
  "/wallet",
  "/wallet/deposit",
  "/wallet/withdraw",
  "/youth-news",
];

const LEGACY_REDIRECTS: Array<[string, string]> = [
  ["/lookup", "/explore/lookup"],
  ["/lookup/grades", "/explore/lookup/grades"],
  ["/lookup/thpt", "/explore/lookup/thpt"],
  ["/lookup/grade-10", "/explore/lookup/grade-10"],
  ["/users/ranking", "/explore/ranking"],
  ["/cfs", "/confession"],
];

/**
 * Routes with a dynamic segment, exercised with a placeholder value that is
 * expected NOT to exist. These should resolve to a graceful "not found" /
 * error state rather than crashing - we don't assert on the exact copy since
 * that's content, not routing behavior.
 */
const DYNAMIC_ROUTES: string[] = [
  "/nonexistent-user-e2e",
  "/nonexistent-user-e2e/posts",
  "/nonexistent-user-e2e/posts/999999999",
  "/email/verify/invalid-token-e2e",
  "/explore/games/invalid-slug-e2e",
  "/explore/study-materials/999999999",
  "/explore/study-materials/999999999/view",
  "/forum/999999999",
  "/forum/999999999/999999999",
  "/help/invalid-category-e2e/invalid-article-e2e",
  "/invite/invalid-token-e2e",
  "/password/reset/invalid-token-e2e",
];

const CLIENT_CRASH_MARKERS = [
  "Application error: a client-side exception has occurred",
  "Unhandled Runtime Error",
];

async function expectNoCrash(page: Page, path: string) {
  // Not `waitUntil: "networkidle"`: the home page (and the routes that send a
  // guest there, /chat and /auth/set-token) polls the public chat and keeps
  // third-party requests open, so it may never be idle for 500ms and the
  // navigation timed out although the page had rendered fine. Wait for the
  // document, then give client-side rendering a bounded moment to settle.
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});

  expect(response, `no response for ${path}`).not.toBeNull();
  expect(
    response!.status(),
    `${path} responded with a server error`
  ).toBeLessThan(500);

  const bodyText = await page.locator("body").innerText();
  for (const marker of CLIENT_CRASH_MARKERS) {
    expect(bodyText, `${path} rendered a client-side crash`).not.toContain(
      marker
    );
  }
}

test.describe("Every static route renders without crashing", () => {
  for (const path of STATIC_ROUTES) {
    test(`route ${path}`, async ({ page }) => {
      await expectNoCrash(page, path);
    });
  }
});

test.describe("Dynamic routes handle unknown params gracefully", () => {
  for (const path of DYNAMIC_ROUTES) {
    test(`route ${path}`, async ({ page }) => {
      await expectNoCrash(page, path);
    });
  }
});

test.describe("Legacy routes redirect to their new /explore URLs", () => {
  for (const [from, to] of LEGACY_REDIRECTS) {
    test(`redirect ${from} -> ${to}`, async ({ page }) => {
      await expectNoCrash(page, from);
      expect(new URL(page.url()).pathname).toBe(to);
    });
  }
});
