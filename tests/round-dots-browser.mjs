import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const width of [390, 574, 1440]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          reducedMotion: "reduce",
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${server.base}/plateaux`);
        await page.evaluate(() => document.fonts.ready);
        const help = page.locator(".occasion-help-button").first();
        await help.click();
        await page.waitForFunction(() =>
          document.querySelector(".occasion-help-bubble.round-dots-painted"),
        );
        const circle = await help.locator("span").evaluate((element) => {
          const image = getComputedStyle(element).backgroundImage;
          return decodeURIComponent(image).includes('stroke-linecap="round"');
        });
        assert.ok(circle, "Circular help uses round caps");
        await page.keyboard.press("Escape");
        await page.evaluate(() => {
          const fixture = document.createElement("div");
          fixture.id = "dots-regression";
          fixture.innerHTML = `<style>
            #dots-regression { position:fixed; inset:100px auto auto 12px; z-index:1000; }
            .dots-fixture { box-sizing:border-box; width:203.5px; height:47.5px; padding:8px; border:2px dotted rgb(81,58,49); background:linear-gradient(white, beige); }
            .dots-fixture:hover {border-color:rgb(120,80,50)}
            .dots-fixture:focus-visible {outline:2px dotted rgb(81,58,49);outline-offset:4px}
            .dots-link {display:inline-block;text-decoration:underline dotted;text-underline-offset:5px}
          </style><button class="dots-fixture"><span>Action</span><span> →</span></button><a class="dots-link" href="#">Un lien</a>`;
          document.body.append(fixture);
        });
        const button = page.locator(".dots-fixture");
        await page.waitForFunction(() =>
          document.querySelector(".dots-fixture.round-dots-painted"),
        );
        const geometry = await button.evaluate((element) => {
          const painted = element.getBoundingClientRect().toJSON();
          const image = getComputedStyle(element).backgroundImage;
          element.classList.remove("round-dots-painted");
          const original = element.getBoundingClientRect().toJSON();
          element.classList.add("round-dots-painted");
          return { painted, original, image };
        });
        assert.deepEqual(
          geometry.painted,
          geometry.original,
          "Decorations must not change layout",
        );
        assert.ok(
          geometry.image.includes("linear-gradient"),
          "Existing background preserved",
        );
        const svg = await button.evaluate((element) => {
          const value = element.style.getPropertyValue("--round-self-contour");
          const data = value.slice(
            value.indexOf("%3Csvg"),
            value.indexOf('")'),
          );
          return decodeURIComponent(data);
        });
        const coordinates = [
          ...svg.matchAll(/cx="([\d.]+)" cy="([\d.]+)"/g),
        ].map((match) => [+match[1], +match[2]]);
        for (const axis of [0, 1]) {
          const values = [
            ...new Set(coordinates.map((point) => point[axis])),
          ].sort((a, b) => a - b);
          assert.ok(
            values
              .slice(1)
              .every(
                (value, index) => Math.abs(value - values[index] - 4) < 0.001,
              ),
            "Same 4 px pitch on both axes",
          );
        }
        await button.evaluate((element) => {
          element.style.width = "200px";
          element.style.height = "48px";
        });
        await page.waitForFunction(() =>
          decodeURIComponent(
            document
              .querySelector(".dots-fixture")
              .style.getPropertyValue("--round-self-contour"),
          ).includes("<pattern"),
        );
        const compact = await button.evaluate((element) => {
          const svg = decodeURIComponent(
            element.style.getPropertyValue("--round-self-contour"),
          );
          return {
            circles: (svg.match(/<circle /g) ?? []).length,
            length: svg.length,
          };
        });
        assert.equal(compact.circles, 4, "One repeated circle per border");
        assert.ok(
          compact.length < 2500,
          "Border SVG size stays independent of dot count",
        );
        await button.evaluate((element) => {
          element.style.removeProperty("width");
          element.style.removeProperty("height");
        });
        await button.hover();
        await page.waitForFunction(() =>
          decodeURIComponent(
            document
              .querySelector(".dots-fixture")
              .style.getPropertyValue("--round-self-contour"),
          ).includes("rgb(120, 80, 50)"),
        );
        await page.waitForTimeout(250);
        const redundantWrites = await button.evaluate(async (element) => {
          const [first, second] = element.querySelectorAll("span");
          let writes = 0;
          const observer = new MutationObserver(
            (records) => (writes += records.length),
          );
          observer.observe(element, {
            attributes: true,
            attributeFilter: ["style"],
          });
          first.dispatchEvent(
            new PointerEvent("pointerout", {
              bubbles: true,
              relatedTarget: second,
            }),
          );
          second.dispatchEvent(
            new PointerEvent("pointerover", {
              bubbles: true,
              relatedTarget: first,
            }),
          );
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
          observer.disconnect();
          return writes;
        });
        assert.equal(
          redundantWrites,
          0,
          "Moving between button children does not regenerate dots",
        );
        await page.waitForFunction(() =>
          document.querySelector(".dots-link.round-dots-painted"),
        );
        assert.equal(
          await page
            .locator(".dots-link")
            .evaluate(
              (element) => getComputedStyle(element).textDecorationLine,
            ),
          "none",
        );
        await page.keyboard.press("Tab");
        await button.focus();
        await page.waitForFunction(() =>
          document.querySelector("[data-round-dots-overlay]"),
        );
        await button.blur();
        await page.waitForFunction(
          () => !document.querySelector("[data-round-dots-overlay]"),
        );
        await page.evaluate(() =>
          document.getElementById("dots-regression").remove(),
        );
        assert.deepEqual(errors, []);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.close();
        console.log(
          `${engine} ${width}px: corners, spacing, help, hover, focus, underline and unchanged layout verified`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
