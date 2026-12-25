import fs from "node:fs/promises";
import path from "node:path";

export function defaultProgressPath(outPath) {
  const parsed = path.parse(outPath);
  return path.join(parsed.dir || ".", `${parsed.name}.progress.json`);
}

export function defaultFailurePath(outPath) {
  const parsed = path.parse(outPath);
  return path.join(parsed.dir || ".", `${parsed.name}.failures.json`);
}

export function emptyProgress({ pageUrl, outPath, demo } = {}) {
  const now = new Date().toISOString();
  return {
    version: 1,
    startedAt: now,
    updatedAt: now,
    pageUrl: pageUrl || "",
    outPath: outPath || "",
    demo: demo || null,
    columns: [],
    completed: {},
    failures: {},
    stats: {
      exported: 0,
      failed: 0,
      skipped: 0,
      pagesVisited: 0,
    },
  };
}

export async function loadProgress(progressPath) {
  try {
    const raw = await fs.readFile(progressPath, "utf8");
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || typeof data.completed !== "object") {
      throw new Error(`Unrecognized progress file: ${progressPath}`);
    }
    data.failures = data.failures || {};
    data.completed = data.completed || {};
    data.stats = data.stats || { exported: 0, failed: 0, skipped: 0, pagesVisited: 0 };
    return data;
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function saveProgress(progressPath, progress) {
  progress.updatedAt = new Date().toISOString();
  const dir = path.dirname(progressPath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${progressPath}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(progress, null, 2)}\n`, "utf8");
  await fs.rename(tmpPath, progressPath);
}

export async function saveFailures(failurePath, progress) {
  const rows = Object.values(progress.failures || {});
  const payload = {
    updatedAt: new Date().toISOString(),
    count: rows.length,
    failures: rows,
  };
  const dir = path.dirname(failurePath);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(failurePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

export function completedSuccessKeys(progress) {
  return new Set(
    Object.entries(progress.completed || {})
      .filter(([, row]) => row && row.status === "ok")
      .map(([key]) => key),
  );
}

export function markSuccess(progress, rowKey, record) {
  progress.completed[rowKey] = {
    status: "ok",
    ...record,
  };
  delete progress.failures[rowKey];
  progress.stats.exported = Object.values(progress.completed).filter((row) => row.status === "ok").length;
  progress.stats.failed = Object.keys(progress.failures).length;
}

export function markFailure(progress, rowKey, record) {
  const failure = {
    status: "failed",
    rowKey,
    ...record,
  };
  progress.completed[rowKey] = failure;
  progress.failures[rowKey] = failure;
  progress.stats.exported = Object.values(progress.completed).filter((row) => row.status === "ok").length;
  progress.stats.failed = Object.keys(progress.failures).length;
}
