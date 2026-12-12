import lighthouse from "lighthouse";
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";

const app = process.env.BHASHA_AUDIT_URL || "http://127.0.0.1:3100";
const port = Number(process.env.BHASHA_CDP_PORT || 9225);
const screen = process.env.BHASHA_AUDIT_SCREEN;
const browser = await chromium.launch({
  channel: process.env.BHASHA_BROWSER_CHANNEL || "chromium",
  args: ["--remote-debugging-port=" + port],
});
try {
  let extraHeaders;
  if (screen) {
    const guest = await fetch(new URL("/service/guest", app), { method: "POST" });
    const cookie = guest.headers.get("set-cookie")?.split(";")[0];
    if (!cookie) throw new Error("Could not establish an audit guest");
    extraHeaders = { Cookie: cookie };
    if (screen === "map") {
      const profile = await fetch(new URL("/service/profile", app), {
        method: "PUT",
        headers: { ...extraHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ source:"hi", course:"ta", reason:"work", mode:"speak", goal:10 }),
      });
      if (!profile.ok) throw new Error("Could not enroll the audit guest");
    }
  }
  const result = await lighthouse(app, {
    port,
    output: "json",
    onlyCategories: ["performance", "accessibility"],
    logLevel: "error",
    extraHeaders,
  });
  if (!result || result.lhr.runtimeError) throw new Error(result?.lhr.runtimeError?.message || "Audit unavailable");
  const { categories, audits } = result.lhr;
  const summary = {
    performance: Math.round(categories.performance.score * 100),
    accessibility: Math.round(categories.accessibility.score * 100),
    transferredBytes: audits["total-byte-weight"].numericValue,
  };
  if (process.env.BHASHA_AUDIT_REPORT) await writeFile(process.env.BHASHA_AUDIT_REPORT, result.report);
  console.log(summary);
  if (summary.performance < 85 || summary.accessibility < 95) process.exitCode = 1;
} finally {
  await browser.close();
}

