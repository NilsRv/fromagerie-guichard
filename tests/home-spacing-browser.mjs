import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const width of [1920, 1440, 1199, 1024, 768, 750, 390, 320]) {
        const page = await browser.newPage({
          viewport: { width, height: 1000 },
          reducedMotion: "reduce",
        });
        await page.goto(server.base, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        const geometry = await page.evaluate(() => {
          const header = document.querySelector(".header");
          const gutter = parseFloat(getComputedStyle(header).paddingLeft);
          const edges = [
            ".selection-panel",
            ".boutique-layout",
            ".google-reviews",
            ".hero-scene-content",
          ].map((selector) => {
            const element = document.querySelector(selector);
            const bounds = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              selector,
              left: bounds.left + parseFloat(style.paddingLeft),
              right: innerWidth - bounds.right + parseFloat(style.paddingRight),
            };
          });
          const photos = [
            ...document.querySelectorAll(".selection-photo-viewport"),
          ]
            .map((element) => element.getBoundingClientRect())
            .map(({ left, right }) => ({ left, right }));
          const mapTop = document
            .querySelector(".boutique-map")
            .getBoundingClientRect().top;
          const hoursTop = document
            .querySelector(".boutique-hours")
            .getBoundingClientRect().top;
          const copyTop = document
            .querySelector(".boutique-copy")
            .getBoundingClientRect().top;
          const map = document
            .querySelector(".boutique-map")
            .getBoundingClientRect();
          return {
            gutter,
            edges,
            photos,
            mapTop,
            hoursTop,
            copyTop,
            mapLeft: map.left,
            mapRight: map.right,
          };
        });
        for (const edge of geometry.edges) {
          assert.ok(
            Math.abs(edge.left - geometry.gutter) < 1,
            `${edge.selector}: left navbar alignment`,
          );
          assert.ok(
            Math.abs(edge.right - geometry.gutter) < 1,
            `${edge.selector}: right navbar alignment`,
          );
        }
        for (const photo of geometry.photos) {
          assert.ok(
            photo.left >= geometry.gutter - 1,
            "Photos stay within the outer grid",
          );
          assert.ok(
            photo.right <= width - geometry.gutter + 1,
            "Photos stay within the outer grid",
          );
        }
        if (width > 750)
          assert.ok(Math.abs(geometry.copyTop - geometry.hoursTop) < 1);
        assert.ok(
          geometry.mapTop > geometry.hoursTop,
          "Map follows the contact/hours row",
        );
        assert.ok(Math.abs(geometry.mapLeft - geometry.gutter) < 1);
        assert.ok(Math.abs(width - geometry.mapRight - geometry.gutter) < 1);
        assert.equal(await page.locator(".selection-panel").count(), 3);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.close();
        console.log(
          `${engine} ${width}px: navbar grid, photo containment and map alignment verified`,
        );
      }
      for (const [width, height] of [
        [1440, 900],
        [390, 640],
      ]) {
        const page = await browser.newPage({ viewport: { width, height } });
        await page.goto(server.base, { waitUntil: "networkidle" });
        for (const panel of await page.locator(".selection-panel").all()) {
          await panel.scrollIntoViewIfNeeded();
          const button = panel.locator(".dotted-cta");
          assert.ok(
            await button.isVisible(),
            "Product CTA stays reachable with motion enabled",
          );
          assert.ok((await button.boundingBox()).height >= 44);
        }
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
