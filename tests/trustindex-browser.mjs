import assert from "node:assert/strict";
import { launchBrowser } from "./helpers/browser.mjs";
import { startTestServer } from "./helpers/server.mjs";
const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const width of [320, 390, 768, 1440]) {
        const page = await browser.newPage({
          viewport: { width, height: 950 },
          reducedMotion:
            engine === "chromium" && width === 1440
              ? "no-preference"
              : "reduce",
        });
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        const loads = [];
        page.on("request", (r) => {
          if (r.url().includes("cdn.trustindex.io/loader.js"))
            loads.push(r.url());
        });
        await page.goto(server.base, { waitUntil: "networkidle" });
        await page
          .locator('.trustindex-reviews[data-status="ready"]')
          .waitFor({ timeout: 30000 });
        await page
          .locator('.reviews-badge[data-status="ready"]')
          .waitFor({ timeout: 30000 });
        assert.equal(
          loads.length,
          1,
          "One shared library prepares both widgets without any interaction",
        );
        await page.locator(".google-reviews").scrollIntoViewIfNeeded();
        await page
          .locator('.trustindex-reviews[data-status="ready"]')
          .waitFor({ timeout: 30000 });
        await page
          .locator('.reviews-badge[data-status="ready"]')
          .waitFor({ timeout: 30000 });
        await page.waitForTimeout(600);
        const titleBox = await page.locator("#reviews-title").boundingBox();
        const linkBox = await page.locator(".reviews-all").boundingBox();
        assert.ok(
          Math.abs(
            titleBox.y + titleBox.height / 2 - linkBox.y - linkBox.height / 2,
          ) < 2,
          "Title and Google link share the same header row",
        );
        assert.equal(
          await page
            .locator('.ti-widget[data-pid="fd06dea8631261654856c479ec8"]')
            .count(),
          1,
        );
        assert.ok((await page.locator(".ti-review-item").count()) >= 3);
        assert.equal(await page.locator(".reviews-snapshot").count(), 0);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.locator(".reviews-badge .ti-verified-by").hover();
        const disclaimer = page.locator(".reviews-badge .ti-disclaimer");
        await disclaimer.waitFor({ state: "visible" });
        await page.waitForTimeout(250);
        const bubble = await disclaimer.boundingBox();
        assert.ok(
          bubble.x >= 0 && bubble.x + bubble.width <= width,
          "Trustindex help stays inside the viewport",
        );
        assert.equal(
          await disclaimer.evaluate((e) => getComputedStyle(e).borderTopStyle),
          "dotted",
        );
        if (engine === "chromium")
          await page.screenshot({ path: `audit/trustindex-help-${width}.png` });
        await page.mouse.move(1, 1);
        const googleLogo = page.locator(".reviews-badge .ti-platform-icon");
        const logoBox = await googleLogo.boundingBox();
        assert.ok(
          Math.abs(logoBox.width - 22) < 0.5 &&
            Math.abs(logoBox.height - 22) < 0.5,
          "Google logo keeps its full square size",
        );
        if (width === 1440)
          assert.ok(
            Math.abs(
              logoBox.y + logoBox.height / 2 - titleBox.y - titleBox.height / 2,
            ) < 1,
            "Google logo is centered with the heading and link",
          );
        const widget = page.locator('.ti-widget[data-layout-id="15"]');
        assert.equal(
          await widget.getAttribute("data-pager-autoplay-timeout"),
          "0",
        );
        if (width === 1440)
          assert.ok(
            (
              await widget.locator(".ti-widget-container").getAttribute("class")
            ).includes("ti-col-3"),
          );
        const next = page.locator(".ti-next").first();
        assert.ok(
          await next.isVisible(),
          "Manual arrows remain reachable on every screen",
        );
        const nextBox = await next.boundingBox();
        const authorBox = await page
          .locator(".trustindex-reviews .ti-review-header")
          .first()
          .boundingBox();
        assert.ok(
          nextBox.y >= authorBox.y + authorBox.height,
          "Arrows sit below the review text and authors",
        );
        if (engine === "chromium" && width === 1440) {
          const before = await page
            .locator(".ti-review-item")
            .first()
            .boundingBox();
          await page.waitForTimeout(6500);
          const after = await page
            .locator(".ti-review-item")
            .first()
            .boundingBox();
          assert.ok(
            Math.abs(before.x - after.x) < 1,
            "Reviews stay still while reading",
          );
        }
        const track = widget.locator(".ti-reviews-container-wrapper");
        const firstReview = widget.locator(".ti-review-item").first();
        const trackBox = await track.boundingBox();
        const startX = (await firstReview.boundingBox()).x;
        await page.mouse.move(trackBox.x + trackBox.width / 2, trackBox.y + 50);
        await page.mouse.wheel(160, 0);
        await page.waitForTimeout(650);
        assert.ok(
          Math.abs((await firstReview.boundingBox()).x - startX) > 20,
          "Horizontal mouse wheel moves reviews",
        );
        const wheelX = (await firstReview.boundingBox()).x;
        await page.mouse.down();
        await page.mouse.move(
          trackBox.x + trackBox.width / 2 - 110,
          trackBox.y + 50,
          { steps: 8 },
        );
        await page.mouse.up();
        await page.waitForTimeout(650);
        assert.ok(
          Math.abs((await firstReview.boundingBox()).x - wheelX) > 20,
          "Mouse drag moves reviews",
        );
        assert.equal(await page.evaluate(() => window.scrollX), 0);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        const reviewStyle = await widget
          .locator(".ti-review-text")
          .first()
          .evaluate((e) => ({
            font: getComputedStyle(e).fontFamily,
            size: getComputedStyle(e).fontSize,
          }));
        assert.ok(reviewStyle.font.includes("Poppins"));
        assert.equal(reviewStyle.size, "16px");
        const headerBefore = await page.locator("header").boundingBox();
        await page.mouse.move(linkBox.x + 10, linkBox.y + 5);
        await page.mouse.wheel(240, 0);
        await page.waitForTimeout(200);
        const headerAfter = await page.locator("header").boundingBox();
        assert.equal(
          headerAfter.x,
          headerBefore.x,
          "Horizontal gestures outside the carousel keep the page aligned",
        );
        assert.equal(await page.evaluate(() => window.scrollX), 0);
        assert.equal(
          await page.evaluate(
            () =>
              getComputedStyle(document.documentElement).overscrollBehaviorX,
          ),
          "none",
        );
        await next.focus();
        await page.keyboard.press("Space");
        await page.waitForTimeout(600);
        if (engine === "chromium")
          await page
            .locator(".google-reviews")
            .screenshot({ path: `audit/trustindex-integrated-${width}.png` });
        let fullReview;
        for (let attempt = 0; attempt < 5 && !fullReview; attempt++) {
          for (const control of await page
            .locator(".ti-read-more")
            .filter({ hasText: "Lire la suite" })
            .all()) {
            const rect = await control.boundingBox();
            if (rect && rect.x >= 0 && rect.x + rect.width <= width + 1) {
              fullReview = control;
              break;
            }
          }
          if (!fullReview) {
            await next.click();
            await page.waitForTimeout(600);
          }
        }
        assert.ok(fullReview, "A longer review can be reached");
        await fullReview.locator(".ti-read-more-active").click();
        await page.locator(".ti-widget-lightbox:visible").waitFor();
        await page
          .locator(".ti-widget-lightbox:visible")
          .screenshot({ path: `audit/trustindex-popup-${width}.png` });
        await page
          .locator(
            ".ti-widget-lightbox:visible :is(.ti-widget-lightbox-close, .ti-widget-lightbox-mobile-close-bottom):visible",
          )
          .first()
          .click();
        await page
          .locator(".ti-widget-lightbox:visible")
          .waitFor({ state: "hidden" });
        await page
          .locator('header a[href="/plateaux"]')
          .evaluate((e) => e.click());
        await page.locator(".plateau-page").waitFor();
        assert.equal(
          await page.evaluate(() => window.tiWidgetInstances?.length ?? 0),
          0,
          "Unmount destroys carousel instances",
        );
        await page.locator("header .brand").click();
        await page.locator(".google-reviews").scrollIntoViewIfNeeded();
        await page
          .locator('.trustindex-reviews[data-status="ready"]')
          .waitFor({ timeout: 30000 });
        assert.equal(
          await page
            .locator('.ti-widget[data-pid="fd06dea8631261654856c479ec8"]')
            .count(),
          1,
        );
        await page
          .locator('.reviews-badge[data-status="ready"]')
          .waitFor({ timeout: 30000 });
        assert.equal(
          await page
            .locator('.ti-widget[data-pid="f0a9891861c7616a534676a15a6"]')
            .count(),
          1,
        );
        assert.equal(
          await page.evaluate(() => window.tiWidgetInstances?.length ?? 0),
          2,
          "Returning creates one carousel and one badge",
        );
        assert.deepEqual(errors, []);
        console.log(
          `${engine} ${width}: real reviews, automatic preload, carousel, navigation cleanup and no overflow verified`,
        );
        await page.close();
      }
      const mobile = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      let releaseContent;
      let markContentRequested;
      const contentRequested = new Promise((resolve) => {
        markContentRequested = resolve;
      });
      const contentGate = new Promise((resolve) => {
        releaseContent = resolve;
      });
      await mobile.route(
        "https://cdn.trustindex.io/widgets/**/content.html",
        async (route) => {
          markContentRequested();
          await contentGate;
          await route.continue();
        },
      );
      await mobile.goto(server.base, { waitUntil: "domcontentloaded" });
      await mobile.locator(".google-reviews").scrollIntoViewIfNeeded();
      await mobile.locator(".reviews-loading").waitFor();
      await contentRequested;
      assert.ok(
        await mobile.locator(".reviews-loading").isVisible(),
        "Slow mobile loading shows a placeholder instead of a blank block",
      );
      await mobile.locator(".google-reviews").screenshot({
        path: `.playwright/reviews-mobile-loading-${engine}.png`,
      });
      releaseContent();
      await mobile
        .locator('.trustindex-reviews[data-status="ready"]')
        .waitFor({ timeout: 30000 });
      await mobile
        .locator('.reviews-badge[data-status="ready"]')
        .waitFor({ timeout: 30000 });
      assert.equal(await mobile.locator(".reviews-loading").count(), 0);
      assert.ok(
        await mobile.locator(".ti-review-item").first().isVisible(),
        "Reviews appear without tapping after a delayed mobile response",
      );
      await mobile
        .locator(".google-reviews")
        .screenshot({ path: `.playwright/reviews-mobile-ready-${engine}.png` });
      await mobile.close();
      console.log(`${engine}: slow touch loading completes without a tap`);
      const page = await browser.newPage({
        viewport: { width: 390, height: 950 },
      });
      await page.route("https://cdn.trustindex.io/loader.js*", (r) =>
        r.abort(),
      );
      await page.goto(server.base, { waitUntil: "networkidle" });
      await page.locator(".google-reviews").scrollIntoViewIfNeeded();
      await page.locator('.trustindex-reviews[data-status="error"]').waitFor();
      assert.ok(
        (await page.locator(".reviews-all").getAttribute("href")).includes(
          "google.com/maps",
        ),
      );
      await page.close();
      console.log(`${engine}: blocked-widget fallback verified`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
