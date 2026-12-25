import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { findBrowserExecutable, waitForCdp } from "../src/browser.js";
import { startFixtureServer } from "../fixture/server.js";

export async function makeTempDir(prefix) {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on("error", reject);
  });
}

export async function launchHeadlessChrome(port, profileDir) {
  const executable = findBrowserExecutable();
  const child = spawn(
    executable,
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const cdpUrl = `http://127.0.0.1:${port}`;
  await waitForCdp(cdpUrl);
  return { child, cdpUrl };
}

export async function withFixtureSession(run, { ui } = {}) {
  const fixture = await startFixtureServer({ port: 0 });
  const profileDir = await makeTempDir("ade-chrome-");
  const workDir = await makeTempDir("ade-work-");
  const port = await getFreePort();
  const chrome = await launchHeadlessChrome(port, profileDir);
  const pageUrl = ui ? `${fixture.url}?ui=${ui}` : fixture.url;

  const browser = await chromium.connectOverCDP(chrome.cdpUrl);
  const context = browser.contexts()[0];
  const page = context.pages()[0] || (await context.newPage());
  await page.goto(pageUrl, { waitUntil: "domcontentloaded" });
  await browser.close();

  try {
    return await run({
      fixture,
      chrome,
      pageUrl,
      workDir,
      outPath: path.join(workDir, "details.xlsx"),
      readFixtureState: async () => {
        const attached = await chromium.connectOverCDP(chrome.cdpUrl);
        const current =
          attached.contexts()[0].pages().find((item) => item.url().includes("127.0.0.1")) ||
          attached.contexts()[0].pages()[0];
        const state = await current.evaluate(() => ({
          dangerClicks: window.__fixture.dangerClicks,
          addClicks: window.__fixture.addClicks,
          detailOpens: window.__fixture.detailOpens,
          pagesVisited: window.__fixture.pagesVisited,
          page: window.__fixture.page,
        }));
        await attached.close();
        return state;
      },
    });
  } finally {
    chrome.child.kill("SIGTERM");
    await fixture.close();
    await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {});
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
