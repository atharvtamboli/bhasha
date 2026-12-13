import assert from "node:assert/strict";
import {chromium, expect} from "@playwright/test";

const base = (process.env.BHASHA_LIVE_URL || "https://atharvtamboli.github.io/bhasha/").replace(/\/$/, "");
const browser = await chromium.launch();
try {
  for (const [course, place] of [["ta", "Chennai Central"], ["te", "Secunderabad Station"]]) {
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    try {
      await page.addInitScript(() => {
        window.Audio = new Proxy(window.Audio, {
          construct(target, args) {
            const audio = Reflect.construct(target, args);
            audio.addEventListener("playing", () => {
              document.documentElement.dataset.playingSource = audio.currentSrc;
            });
            return audio;
          },
        });
      });
      await page.goto(base + "/");
      await expect(page.getByText("AI-generated, pending native review", {exact: false}).first()).toBeVisible({timeout: 15000});
      await page.getByRole("button", {name: "Start as a guest"}).click();
      await page.locator(`label.course-card:has(input[value="${course}"])`).click();
      await page.getByRole("button", {name: "Start learning", exact: true}).click();
      await page.getByRole("button", {name: "Bharat Yatra", exact: true}).click();
      await expect(page.getByRole("heading", {name: place, exact: true})).toBeVisible();
      await page.getByRole("button", {name: /^Continue.*Unit 1, Lesson 1/}).click();
      const clip = `/seed-audio/${course}-1-1.mp3`;
      const received = page.waitForResponse(response => response.url().endsWith(clip));
      await page.getByRole("button", {name: "Play audio", exact: true}).click();
      const response = await received;
      assert(response.ok(), `Audio returned HTTP ${response.status()}`);
      assert.match(response.headers()["content-type"], /^audio\//);
      await expect(page.locator("html")).toHaveAttribute("data-playing-source", base + clip, {timeout: 15000});
      console.log(`${course}: the live teaching card played ${response.url()}`);
    } finally {
      await page.close();
    }
  }
  if (process.env.BHASHA_VERIFY_SAMPLES === "1") {
    const page = await browser.newPage();
    await page.goto(base + "/audio-samples/");
    const manifest = await page.request.get(base + "/seed-audio/manifest.json");
    assert(manifest.ok(), "The deployed audio manifest is unavailable");
    const data = await manifest.json();
    assert.equal(Object.keys(data.providers).length, 210);
    for (const [course, label] of [["ta", "Tamil"], ["te", "Telugu"], ["kn", "Kannada"]]) {
      assert.equal(data.samples.filter(clip => clip.course === course).length, 10);
      await page.getByRole("button", {name: new RegExp("^" + label)}).click();
      await expect(page.locator("main li")).toHaveCount(10);
      const player = page.locator("audio").first();
      await player.evaluate(audio => audio.play());
      assert.equal(await player.evaluate(audio => audio.paused), false);
      console.log(`${label}: played a live sample, 10 listed`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
