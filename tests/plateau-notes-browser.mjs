import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const mobile of [false, true]) {
        const page = await browser.newPage({
          viewport: { width: mobile ? 390 : 1440, height: 1000 },
          hasTouch: mobile,
          isMobile: mobile,
        });
        await page.goto(`${server.base}/plateaux`);
        const notes = page.locator(".meal-comment textarea");
        const comment = page.locator(".meal-comment");
        const focused = () =>
          notes.evaluate((e) => e === document.activeElement);
        await page.locator(".meal-comment-heading label").click();
        assert.equal(
          await focused(),
          false,
          "Label does not activate the textarea",
        );
        await notes.focus();
        await page.locator(".meal-comment-heading label").click();
        assert.equal(await focused(), false);
        await notes.scrollIntoViewIfNeeded();
        const box = await notes.boundingBox();
        await page.mouse.click(box.x - 3, box.y + box.height / 2);
        assert.equal(
          await focused(),
          false,
          "Proximity clicks do not activate the textarea",
        );
        const summaries = page.locator(".plateau-composition summary");
        const summary = summaries.first();
        await summary.scrollIntoViewIfNeeded();
        await notes.evaluate((e) => e.focus({ preventScroll: true }));
        await page.waitForTimeout(220);
        await summary.scrollIntoViewIfNeeded();
        if (mobile) {
          await summary.locator("svg").tap();
        } else {
          const target = await summary.locator("svg").boundingBox();
          await page.mouse.move(
            target.x + target.width / 2,
            target.y + target.height / 2,
          );
          await page.mouse.down();
          await page.waitForTimeout(100);
          assert.equal(
            await comment.getAttribute("data-expanded"),
            "true",
            "Empty editor stays in place until click is delivered",
          );
          await page.mouse.up();
        }
        assert.equal(
          await summary.getAttribute("aria-expanded"),
          "true",
          "Accordion opens on the first click/tap",
        );
        await page.waitForFunction(
          () =>
            !document
              .querySelector(".meal-comment")
              .hasAttribute("data-expanded"),
        );
        assert.equal(await focused(), false);
        await notes.focus();
        const format = page.getByRole("radio", {
          name: "6/8 personnes",
          exact: true,
        });
        if (mobile) await format.tap();
        else await format.click();
        assert.equal(
          await format.isChecked(),
          true,
          "Format selection works on first activation",
        );
        await notes.focus();
        const suggestion = page.getByRole("button", {
          name: /Préciser :.*sans/i,
        });
        if (mobile) await suggestion.tap();
        else await suggestion.click();
        assert.match(await notes.inputValue(), /sans/i);
        assert.equal(await focused(), true, "Suggestion retains editor focus");
        await notes.fill("");
        await notes.focus();
        await suggestion.focus();
        assert.equal(
          await comment.getAttribute("data-expanded"),
          "true",
          "Focus within suggestions keeps the editor open",
        );
        await page.keyboard.press("Enter");
        assert.match(await notes.inputValue(), /sans/i);
        await notes.fill("");
        await summaries.nth(1).focus();
        await page.waitForFunction(
          () =>
            !document
              .querySelector(".meal-comment")
              .hasAttribute("data-expanded"),
        );
        console.log(
          `${engine} ${mobile ? "touch" : "mouse"}: outside focus, first-click accordion/format, suggestions and keyboard verified`,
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
