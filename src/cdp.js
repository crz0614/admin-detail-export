import { chromium } from "playwright-core";

export async function connectToLoggedInBrowser(cdpUrl) {
  try {
    const browser = await chromium.connectOverCDP(cdpUrl);
    const context = browser.contexts()[0];
    if (!context) {
      throw new Error("Connected to the browser, but no default context was found.");
    }
    return { browser, context };
  } catch (error) {
    const wrapped = new Error(
      `Could not attach to Chrome/Edge at ${cdpUrl}. Start the browser with remote debugging first, then log in yourself.\n${error.message}`,
    );
    wrapped.cause = error;
    throw wrapped;
  }
}

export async function listTabs(context) {
  return context.pages().map((page, index) => ({
    index,
    url: page.url(),
    title: "",
    page,
  }));
}

export async function pickPage(context, { pageUrl, pageIndex } = {}) {
  const pages = context.pages().filter((page) => {
    const url = page.url();
    return url && url !== "about:blank" && !url.startsWith("chrome://") && !url.startsWith("edge://") && !url.startsWith("devtools://");
  });

  if (pages.length === 0) {
    throw new Error("No usable tab found. Open the admin list page in the debugging browser, then retry.");
  }

  if (typeof pageIndex === "number") {
    const page = context.pages()[pageIndex];
    if (!page) throw new Error(`No tab at index ${pageIndex}`);
    return page;
  }

  if (pageUrl) {
    const match = pages.find((page) => page.url().includes(pageUrl));
    if (!match) {
      const listed = pages.map((page) => page.url()).join("\n  ");
      throw new Error(`No tab matching ${pageUrl}. Open tabs:\n  ${listed}`);
    }
    return match;
  }

  return pages[pages.length - 1];
}

export async function disconnectQuietly(browser) {
  if (!browser) return;
  try {
    await browser.close();
  } catch {
    // connectOverCDP close() disconnects Playwright; it must not quit the operator's browser.
  }
}
