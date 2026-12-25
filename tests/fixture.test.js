import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { runExport } from "../src/export-run.js";
import { readWorkbook } from "../src/excel.js";
import { withFixtureSession } from "./helpers.js";

const DEMO = { text: "详情", className: "btn-detail", tag: "button" };

async function exportFixture(session, extra = {}) {
  return runExport({
    cdpUrl: session.chrome.cdpUrl,
    pageUrl: session.pageUrl,
    outPath: session.outPath,
    demoClick: DEMO,
    silent: true,
    retries: 3,
    ...extra,
  });
}

test("fixture export walks pages, retries empty details, records failures, and never clicks dangerous buttons", { timeout: 120000 }, async () => {
  await withFixtureSession(async (session) => {
    const result = await exportFixture(session);
    const workbook = await readWorkbook(session.outPath);
    const state = await session.readFixtureState();
    const failures = JSON.parse(await fs.readFile(result.failurePath, "utf8"));

    const successRows = workbook.rows.filter((row) => row["导出状态"] === "成功");
    const failedRows = workbook.rows.filter((row) => row["导出状态"] === "失败");

    assert.equal(successRows.length, 14);
    assert.equal(failedRows.length, 1);
    assert.equal(failedRows[0]["行标识"], "E011");
    assert.match(failedRows[0]["失败原因"], /empty|未打开|为空/i);
    assert.equal(failedRows[0]["部门"], "");
    assert.notEqual(failedRows[0]["导出状态"], "成功");

    const first = successRows.find((row) => row["行标识"] === "E001");
    assert.ok(first);
    assert.equal(first["部门"], "运营部");
    assert.equal(first["手机"], "13800000001");
    assert.equal(first["备注"], "负责日报汇总");

    const retried = successRows.find((row) => row["行标识"] === "E003");
    assert.ok(retried);
    assert.equal(retried["部门"], "人事部");
    assert.ok(state.detailOpens.E003 >= 2, "empty detail should be retried");
    assert.ok(state.detailOpens.E011 >= 3, "always-empty detail should be retried before failing");

    assert.deepEqual(state.pagesVisited, [1, 2, 3]);
    assert.ok(successRows.some((row) => row["行标识"] === "E015"));
    assert.equal(state.dangerClicks, 0);
    assert.equal(state.addClicks, 0);

    assert.equal(failures.count, 1);
    assert.equal(failures.failures[0].rowKey, "E011");
  });
});

test("Ant Design style fixture exports detail fields", { timeout: 120000 }, async () => {
  await withFixtureSession(
    async (session) => {
      await exportFixture(session);
      const workbook = await readWorkbook(session.outPath);
      const state = await session.readFixtureState();
      const first = workbook.rows.find((row) => row["行标识"] === "E001");
      assert.equal(first["导出状态"], "成功");
      assert.equal(first["邮箱"], "jia@example.test");
      assert.equal(state.dangerClicks, 0);
      assert.deepEqual(state.pagesVisited, [1, 2, 3]);
    },
    { ui: "antd" },
  );
});

test("resume continues from saved progress without duplicating completed rows", { timeout: 120000 }, async () => {
  await withFixtureSession(async (session) => {
    const first = await exportFixture(session, { maxSuccessRows: 4 });
    assert.equal(first.stoppedEarly, true);
    assert.equal(first.progress.stats.exported, 4);

    const resumed = await exportFixture(session, { resume: true });
    const workbook = await readWorkbook(session.outPath);
    const keys = workbook.rows.map((row) => row["行标识"]);
    const unique = new Set(keys);

    assert.equal(keys.length, unique.size);
    assert.equal(workbook.rows.filter((row) => row["导出状态"] === "成功").length, 14);
    assert.equal(workbook.rows.filter((row) => row["导出状态"] === "失败").length, 1);
    assert.equal(resumed.progress.stats.exported, 14);

    const progress = JSON.parse(await fs.readFile(path.join(session.workDir, "details.progress.json"), "utf8"));
    assert.equal(Object.keys(progress.completed).length, 15);
  });
});

test("demonstration click is recorded and used for later rows", { timeout: 120000 }, async () => {
  await withFixtureSession(async (session) => {
    const exportPromise = runExport({
      cdpUrl: session.chrome.cdpUrl,
      pageUrl: session.pageUrl,
      outPath: session.outPath,
      silent: true,
      retries: 3,
      onArmed: async () => {
        const attached = await chromium.connectOverCDP(session.chrome.cdpUrl);
        const page =
          attached.contexts()[0].pages().find((item) => item.url().includes("127.0.0.1")) ||
          attached.contexts()[0].pages()[0];
        await page.click("button.btn-detail");
        await attached.close();
      },
    });

    const result = await exportPromise;
    const workbook = await readWorkbook(session.outPath);
    const state = await session.readFixtureState();
    assert.equal(result.progress.demo.text, "详情");
    assert.equal(workbook.rows.filter((row) => row["导出状态"] === "成功").length, 14);
    assert.equal(state.dangerClicks, 0);
  });
});
