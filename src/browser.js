import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_PORT = 9222;

export function defaultProfileDir() {
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "AdminDetailExport", "browser-profile");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "AdminDetailExport", "browser-profile");
  }
  return path.join(os.homedir(), ".admin-detail-export", "browser-profile");
}

export function candidateBrowsers() {
  const home = os.homedir();
  if (process.platform === "win32") {
    const pf = process.env.PROGRAMFILES || "C:\\Program Files";
    const pf86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
    const local = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    return [
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
    ];
  }
  if (process.platform === "darwin") {
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      path.join(home, "Applications", "Google Chrome.app", "Contents", "MacOS", "Google Chrome"),
    ];
  }
  return [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/microsoft-edge",
    "/usr/bin/microsoft-edge-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ];
}

export function findBrowserExecutable(explicitPath) {
  if (explicitPath) {
    if (!fs.existsSync(explicitPath)) {
      throw new Error(`Browser executable not found: ${explicitPath}`);
    }
    return explicitPath;
  }
  if (process.env.ADE_BROWSER && fs.existsSync(process.env.ADE_BROWSER)) {
    return process.env.ADE_BROWSER;
  }
  for (const candidate of candidateBrowsers()) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "Could not find Chrome or Edge. Install one of them, or pass --browser with the executable path.",
  );
}

export async function isCdpReady(cdpUrl) {
  try {
    const response = await fetch(new URL("/json/version", cdpUrl), { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

export async function waitForCdp(cdpUrl, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isCdpReady(cdpUrl)) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Chrome/Edge debugging endpoint did not become ready: ${cdpUrl}`);
}

export async function launchDebuggableBrowser({
  port = DEFAULT_PORT,
  profileDir = defaultProfileDir(),
  executablePath,
  headless = false,
  extraArgs = [],
} = {}) {
  const cdpUrl = `http://127.0.0.1:${port}`;
  if (await isCdpReady(cdpUrl)) {
    return { cdpUrl, launched: false, executablePath: null, profileDir };
  }

  const browserPath = findBrowserExecutable(executablePath);
  fs.mkdirSync(profileDir, { recursive: true });

  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-popup-blocking",
    ...extraArgs,
  ];
  if (headless) {
    args.push("--headless=new", "--disable-gpu");
  }
  if (process.platform === "linux") {
    args.push("--no-sandbox", "--disable-dev-shm-usage");
  }

  const child = spawn(browserPath, args, {
    detached: true,
    stdio: "ignore",
  });
  child.unref();

  await waitForCdp(cdpUrl);
  return { cdpUrl, launched: true, executablePath: browserPath, profileDir, pid: child.pid };
}

export { DEFAULT_PORT };
