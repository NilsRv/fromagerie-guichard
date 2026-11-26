import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
const server = await startTestServer();
const ink = "rgb(81, 58, 49)",
  muted = "rgb(191, 179, 164)",
  hover = "rgb(164, 150, 135)";
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
        reducedMotion: "no-preference",
      });
      const frames = () =>
        page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
      const check = async (control, color, label) => {
        await frames();
        const state = await control.evaluate((e) => ({
          transition: getComputedStyle(e).transitionProperty,
          duration: getComputedStyle(e).transitionDuration,
          color: getComputedStyle(e).borderTopColor,
          svg: decodeURIComponent(
            e.style.getPropertyValue("--round-self-contour"),
          ),
        }));
        assert.ok(
          state.duration.split(",").every((value) => parseFloat(value) === 0) ||
            (!state.transition.includes("border") &&
              !state.transition.includes("all")),
          `${label}: no delayed SVG ink transition`,
        );
        assert.equal(
          state.color,
          color,
          `${label}: final border colour is immediate`,
        );
        assert.ok(
          state.svg.includes(color),
          `${label}: SVG follows the state within two frames`,
        );
      };
      for (const route of ["/plateaux", "/raclettes", "/fondues"]) {
        await page.goto(server.base + route);
        await page.locator("h1").waitFor();
        await page.evaluate(() => document.fonts.ready);
        let label = page
          .locator(".plateau-format:has(input:not(:checked):not(:disabled))")
          .first();
        if (await label.count()) {
          const name = await label.locator("input").getAttribute("name");
          const value = await label.locator("input").getAttribute("value");
          label = page.locator(
            `.plateau-format:has(input[name="${name}"][value="${value}"])`,
          );
          const span = label.locator(":scope > span");
          await label.hover();
          await check(span, ink, `${route} format hover`);
          await page.mouse.move(5, 5);
          await check(span, muted, `${route} format leave`);
          const previous = page
            .locator(`.plateau-format:has(input[name="${name}"]:checked)`)
            .first();
          const old = await previous.locator("input").getAttribute("value");
          await label.locator("input").check();
          await page.mouse.move(5, 5);
          await check(span, ink, `${route} format selected`);
          const oldSpan = page.locator(
            `.plateau-format:has(input[name="${name}"][value="${old}"]) > span`,
          );
          if (await oldSpan.count())
            await check(oldSpan, muted, `${route} former selection`);
        }
        const help = page.locator(".occasion-help-button").first();
        await help.hover();
        await check(help.locator("span"), ink, `${route} help hover`);
        const editor = page.locator(".meal-comment-editor");
        if (await editor.count()) {
          await editor.hover();
          await check(editor, hover, `${route} notes hover`);
          await editor.locator("textarea").focus();
          await check(editor, ink, `${route} notes focus`);
          const suggestion = page.locator(".meal-suggestions button").first();
          await suggestion.hover();
          await check(suggestion, hover, `${route} suggestion`);
        }
        if (route === "/raclettes") {
          const counter = page.locator(".raclette-counter").first();
          await counter.locator("input").focus();
          await check(counter, ink, "Raclette counter focus");
        }
        console.log(
          `${engine} ${route}: dots follow hover, focus and selection within two frames`,
        );
      }
      await page.close();
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
