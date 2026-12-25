import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import path from "node:path";

const META_COLUMNS = ["导出状态", "失败原因", "列表页码", "行标识"];

function collectColumns(progress) {
  const seen = new Set();
  const columns = [];
  for (const name of progress.columns || []) {
    if (!seen.has(name)) {
      seen.add(name);
      columns.push(name);
    }
  }
  for (const row of Object.values(progress.completed || {})) {
    for (const name of Object.keys(row.fields || {})) {
      if (!seen.has(name)) {
        seen.add(name);
        columns.push(name);
      }
    }
    for (const name of Object.keys(row.listFields || {})) {
      if (!seen.has(name)) {
        seen.add(name);
        columns.push(name);
      }
    }
  }
  return columns;
}

function rowValues(columns, record) {
  return columns.map((column) => {
    if (record.fields && record.fields[column] != null && record.fields[column] !== "") {
      return record.fields[column];
    }
    if (record.listFields && record.listFields[column] != null) {
      return record.listFields[column];
    }
    return "";
  });
}

export async function writeWorkbook(outPath, progress) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Admin Detail Export";
  workbook.created = new Date();

  const detailSheet = workbook.addWorksheet("详情");
  const failureSheet = workbook.addWorksheet("失败记录");
  const dataColumns = collectColumns(progress);
  const header = [...META_COLUMNS, ...dataColumns];

  detailSheet.addRow(header);
  failureSheet.addRow(["行标识", "失败原因", "列表页码", "列表摘要", "重试次数"]);

  const records = Object.values(progress.completed || {});
  records.sort((a, b) => {
    const pageDiff = (a.pageNumber || 0) - (b.pageNumber || 0);
    if (pageDiff !== 0) return pageDiff;
    return String(a.rowKey || "").localeCompare(String(b.rowKey || ""), "zh");
  });

  for (const record of records) {
    const status = record.status === "ok" ? "成功" : "失败";
    const reason = record.status === "ok" ? "" : record.reason || "unknown failure";
    detailSheet.addRow([
      status,
      reason,
      record.pageNumber || "",
      record.rowKey || "",
      ...rowValues(dataColumns, record),
    ]);
    if (record.status !== "ok") {
      failureSheet.addRow([
        record.rowKey || "",
        reason,
        record.pageNumber || "",
        JSON.stringify(record.listFields || {}),
        record.attempts || 0,
      ]);
    }
  }

  detailSheet.getRow(1).font = { bold: true };
  failureSheet.getRow(1).font = { bold: true };
  detailSheet.columns.forEach((column) => {
    column.width = 18;
  });
  failureSheet.columns.forEach((column) => {
    column.width = 24;
  });

  const dir = path.dirname(outPath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${outPath}.tmp.xlsx`;
  await workbook.xlsx.writeFile(tmpPath);
  await fs.rename(tmpPath, outPath);
  return { outPath, columns: dataColumns, rowCount: records.length };
}

export async function readWorkbook(outPath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(outPath);
  const sheet = workbook.getWorksheet("详情") || workbook.worksheets[0];
  const rows = [];
  let header = [];
  sheet.eachRow((row, index) => {
    const values = row.values.slice(1).map((value) => (value == null ? "" : String(value)));
    if (index === 1) {
      header = values;
      return;
    }
    const record = {};
    header.forEach((name, i) => {
      record[name] = values[i] ?? "";
    });
    rows.push(record);
  });
  return { header, rows, workbook };
}
