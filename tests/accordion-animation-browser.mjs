import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      const page = await browser.newPage({ reducedMotion: "no-preference" });
      for (const route of ["/plateaux", "/raclettes", "/fondues"]) {
        await page.goto(server.base + route);
        await page.locator("h1").waitFor();
        await page.evaluate(() => document.fonts.ready);
        const accordion = page.locator(".plateau-composition").first();
        await accordion.locator("summary").click();
        await page.waitForTimeout(520);
        const samples = await accordion.evaluate(async (element) => {
          element.querySelector("summary").click();
          const samples = [];
          const start = performance.now();
          while (performance.now() - start < 520) {
            await new Promise(requestAnimationFrame);
            samples.push({
              height: element.getBoundingClientRect().height,
              opacity: parseFloat(
                getComputedStyle(element.querySelector("div")).opacity,
              ),
              open: element.open,
            });
          }
          return samples;
        });
        for (let i = 1; i < samples.length; i++) {
          assert.ok(
            samples[i].height <= samples[i - 1].height + 1,
            `${route}: no height rebound`,
          );
          if (samples[i].open && samples[i - 1].open)
            assert.ok(
              samples[i].opacity <= samples[i - 1].opacity + 0.02,
              `${route}: no text flash during collapse`,
            );
        }
        assert.equal(samples.at(-1).open, false);
        await accordion.evaluate(async (element) => {
          for (let i = 0; i < 3; i++) {
            element.querySelector("summary").click();
            await new Promise((resolve) => setTimeout(resolve, 70));
          }
        });
        await page.waitForTimeout(520);
        assert.equal(await accordion.evaluate((element) => element.open), true);
        assert.equal(
          await accordion.evaluate(
            (element) => element.getAnimations({ subtree: true }).length,
          ),
          0,
        );
        console.log(
          `${engine} ${route}: smooth collapse, no text flash and rapid toggles verified`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
