import path from "node:path";
import { connectToLoggedInBrowser, disconnectQuietly, pickPage } from "./cdp.js";
import { writeWorkbook } from "./excel.js";
import {
  completedSuccessKeys,
  defaultFailurePath,
  defaultProgressPath,
  emptyProgress,
  loadProgress,
  markFailure,
  markSuccess,
  saveFailures,
  saveProgress,
} from "./progress.js";
import {
  clearDemoRecorder,
  clickNextPage,
  clickRowControl,
  closeOpenDialog,
  collectListSnapshot,
  installDemoRecorder,
  readDemoClick,
  readOpenDialog,
} from "./page-dom.js";
import { assertSafeDemo, controlLabel, isDangerousLabel } from "./safety.js";
import { createLogger } from "./log.js";

const DEFAULT_RETRIES = 3;
const DIALOG_TIMEOUT_MS = 8000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function rowKeyOf(row) {
  const identity = row.identity || row.cells?.find(Boolean) || `row-${row.rowIndex + 1}`;
  return String(identity);
}

async function snapshot(page) {
  return page.evaluate(collectListSnapshot);
}

async function waitForDialog(page, timeoutMs = DIALOG_TIMEOUT_MS) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const dialog = await page.evaluate(readOpenDialog);
    if (dialog.open) return dialog;
    await sleep(120);
  }
  return { open: false, fields: {}, empty: true, title: "" };
}

async function waitForDialogClosed(page, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const dialog = await page.evaluate(readOpenDialog);
    if (!dialog.open) return true;
    await sleep(100);
  }
  return false;
}

async function closeDialog(page) {
  await page.evaluate(closeOpenDialog);
  const closed = await waitForDialogClosed(page);
  if (!closed) {
    await page.keyboard.press("Escape").catch(() => {});
    await waitForDialogClosed(page, 2000);
  }
}

async function waitForListChange(page, previousSignature, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const snap = await snapshot(page);
    const signature = `${snap.pageNumber}|${snap.rows.map((row) => row.identity).join(",")}`;
    if (signature !== previousSignature && snap.rows.length > 0) return snap;
    await sleep(150);
  }
  return snapshot(page);
}

async function persist(progressPath, failurePath, outPath, progress) {
  await saveProgress(progressPath, progress);
  await saveFailures(failurePath, progress);
  await writeWorkbook(outPath, progress);
}

async function waitForDemo(page, { timeoutMs, logger, onArmed }) {
  await page.evaluate(installDemoRecorder);
  logger.info("请在浏览器中点击任意一行的「详情」或 Details 按钮作为示范。");
  logger.info("Click one row's Details / 详情 control in the browser to demonstrate.");
  if (onArmed) await onArmed();

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const demo = await page.evaluate(readDemoClick);
    if (demo) {
      await page.evaluate(clearDemoRecorder);
      return demo;
    }
    await sleep(150);
  }
  await page.evaluate(clearDemoRecorder);
  throw new Error("Timed out waiting for the demonstration click.");
}

async function extractDetailWithRetry(page, { retries, logger, rowKey }) {
  let lastDialog = { open: false, fields: {}, empty: true };
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    lastDialog = await waitForDialog(page);
    if (lastDialog.open && !lastDialog.empty) {
      return { ok: true, dialog: lastDialog, attempts: attempt };
    }
    logger.warn(
      `详情为空或未打开，准备重试 ${rowKey} (${attempt}/${retries}) / Empty detail, retrying ${rowKey}`,
    );
    if (lastDialog.open) await closeDialog(page);
    if (attempt < retries) await sleep(350);
    if (attempt < retries) {
      return { ok: false, needsReclick: true, dialog: lastDialog, attempts: attempt };
    }
  }
  return { ok: false, needsReclick: false, dialog: lastDialog, attempts: retries };
}

async function openAndReadDetail(page, row, demo, { retries, logger }) {
  const rowKey = rowKeyOf(row);
  let attempts = 0;
  let lastReason = "detail dialog did not open";

  for (let attempt = 1; attempt <= retries; attempt += 1) {
    attempts = attempt;
    const click = await page.evaluate(clickRowControl, {
      rowIndex: row.rowIndex,
      controlText: controlLabel(demo),
      preferredTexts: ["详情", "Details", "Detail", "查看详情"],
    });
    if (!click.ok) {
      lastReason = click.reason || "could not find a safe detail control";
      logger.warn(`${rowKey}: ${lastReason}`);
      await sleep(200);
      continue;
    }
    if (isDangerousLabel(click.clicked)) {
      throw new Error(`Safety stop: attempted to click dangerous control "${click.clicked}"`);
    }

    const result = await extractDetailWithRetry(page, { retries: 1, logger, rowKey });
    if (result.ok) {
      await closeDialog(page);
      return { ok: true, dialog: result.dialog, attempts, clicked: click.clicked };
    }

    lastReason = result.dialog.open ? "detail dialog was empty" : "detail dialog did not open";
    if (result.dialog.open) await closeDialog(page);
    await sleep(350);
  }

  return { ok: false, reason: lastReason, attempts };
}

async function readDemonstratedRow(page, demo, snapshotBefore, { retries, logger }) {
  const dialog = await waitForDialog(page, 5000);
  const matchingRow =
    snapshotBefore.rows.find((row) => demo.rowText && row.identity && demo.rowText.includes(row.identity)) ||
    snapshotBefore.rows.find((row) => demo.rowText && row.text && demo.rowText.includes(row.text)) ||
    snapshotBefore.rows.find((row) => demo.rowText && row.text === demo.rowText);
  if (!matchingRow) {
    return { row: { identity: "demonstrated-row", rowIndex: 0, listFields: {}, cells: [] }, ok: false, reason: "could not match the demonstrated row", attempts: 1 };
  }

  if (dialog.open && !dialog.empty) {
    await closeDialog(page);
    return { row: matchingRow, ok: true, dialog, attempts: 1 };
  }

  if (dialog.open) await closeDialog(page);
  const retry = await openAndReadDetail(page, matchingRow, demo, { retries, logger });
  return { row: matchingRow, ...retry };
}

export async function runExport(options = {}) {
  const {
    cdpUrl = "http://127.0.0.1:9222",
    pageUrl,
    pageIndex,
    outPath = path.resolve("admin-detail-export.xlsx"),
    progressPath = defaultProgressPath(outPath),
    failurePath = defaultFailurePath(outPath),
    resume = false,
    retries = DEFAULT_RETRIES,
    demoTimeoutMs = 5 * 60 * 1000,
    maxSuccessRows,
    silent = false,
    onArmed,
    onRow,
    demoClick,
  } = options;

  const logger = createLogger({ silent });
  const { browser, context } = await connectToLoggedInBrowser(cdpUrl);
  const page = await pickPage(context, { pageUrl, pageIndex });
  await page.bringToFront().catch(() => {});

  let progress = resume ? await loadProgress(progressPath) : null;
  if (resume && !progress) {
    throw new Error(`No progress file to resume: ${progressPath}`);
  }
  if (!progress) {
    progress = emptyProgress({ pageUrl: page.url(), outPath });
  }

  const skipKeys = completedSuccessKeys(progress);
  if (skipKeys.size > 0) {
    logger.info(`续跑：已跳过 ${skipKeys.size} 条成功记录 / Resume: skipping ${skipKeys.size} completed rows`);
  }

  try {
    if (resume && progress.pageUrl) {
      await page.goto(progress.pageUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
    }
    let snap = await snapshot(page);
    if (snap.rows.length === 0) {
      throw new Error("No list rows found. Open a list page with a table, then retry.");
    }

    let demo = progress.demo;
    if (!demo) {
      const snapBeforeDemo = snap;
      if (demoClick) {
        demo = demoClick;
      } else {
        demo = await waitForDemo(page, { timeoutMs: demoTimeoutMs, logger, onArmed });
      }
      assertSafeDemo(demo);
      progress.demo = demo;
      progress.pageUrl = page.url();
      await saveProgress(progressPath, progress);
      logger.info(`已记录示范控件：「${controlLabel(demo)}」 / Recorded demo control: ${controlLabel(demo)}`);

      if (!demoClick) {
        const demonstrated = await readDemonstratedRow(page, demo, snapBeforeDemo, { retries, logger });
        const row = demonstrated.row;
        const key = rowKeyOf(row);
        if (!skipKeys.has(key)) {
          if (demonstrated.ok) {
            markSuccess(progress, key, {
              rowKey: key,
              pageNumber: snap.pageNumber,
              listFields: row.listFields,
              fields: demonstrated.dialog.fields,
              attempts: demonstrated.attempts,
            });
            skipKeys.add(key);
            logger.info(`[成功] ${key}`);
          } else {
            markFailure(progress, key, {
              rowKey: key,
              pageNumber: snap.pageNumber,
              listFields: row.listFields,
              fields: {},
              reason: demonstrated.reason,
              attempts: demonstrated.attempts,
            });
            logger.warn(`[失败] ${key}: ${demonstrated.reason}`);
          }
          progress.columns = Object.keys({ ...row.listFields, ...(demonstrated.dialog?.fields || {}) });
          await persist(progressPath, failurePath, outPath, progress);
          if (onRow) await onRow({ key, progress });
        }
      }
    } else {
      assertSafeDemo(demo);
    }

    let pagesVisited = 0;
    const seenPageSignatures = new Set();

    while (true) {
      snap = await snapshot(page);
      pagesVisited += 1;
      progress.stats.pagesVisited = pagesVisited;
      const signature = `${snap.pageNumber}|${snap.rows.map((row) => row.identity).join(",")}`;
      if (seenPageSignatures.has(signature)) break;
      seenPageSignatures.add(signature);

      logger.info(`正在处理第 ${snap.pageNumber} 页，共 ${snap.rows.length} 行 / Page ${snap.pageNumber}`);

      for (const row of snap.rows) {
        const key = rowKeyOf(row);
        if (skipKeys.has(key)) {
          progress.stats.skipped += 1;
          continue;
        }

        const result = await openAndReadDetail(page, row, demo, { retries, logger });
        if (result.ok) {
          markSuccess(progress, key, {
            rowKey: key,
            pageNumber: snap.pageNumber,
            listFields: row.listFields,
            fields: result.dialog.fields,
            attempts: result.attempts,
          });
          skipKeys.add(key);
          progress.columns = [
            ...new Set([...(progress.columns || []), ...Object.keys(row.listFields), ...Object.keys(result.dialog.fields)]),
          ];
          logger.info(`[成功] ${key}`);
        } else {
          markFailure(progress, key, {
            rowKey: key,
            pageNumber: snap.pageNumber,
            listFields: row.listFields,
            fields: {},
            reason: result.reason,
            attempts: result.attempts,
          });
          logger.warn(`[失败] ${key}: ${result.reason}`);
        }

        await persist(progressPath, failurePath, outPath, progress);
        if (onRow) await onRow({ key, progress });

        const successCount = completedSuccessKeys(progress).size;
        if (maxSuccessRows && successCount >= maxSuccessRows) {
          logger.info(`已达到 maxSuccessRows=${maxSuccessRows}，进度已保存。`);
          return { outPath, progressPath, failurePath, progress, stoppedEarly: true };
        }
      }

      snap = await snapshot(page);
      if (!snap.hasNext) break;
      const before = `${snap.pageNumber}|${snap.rows.map((row) => row.identity).join(",")}`;
      const next = await page.evaluate(clickNextPage);
      if (!next.ok) break;
      snap = await waitForListChange(page, before);
    }

    await persist(progressPath, failurePath, outPath, progress);
    logger.info(`导出完成：${outPath}`);
    logger.info(`成功 ${progress.stats.exported} 条，失败 ${progress.stats.failed} 条。失败日志：${failurePath}`);
    return { outPath, progressPath, failurePath, progress, stoppedEarly: false };
  } finally {
    await disconnectQuietly(browser);
  }
}
