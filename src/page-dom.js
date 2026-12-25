/**
 * Functions in this file are serialized into the page with page.evaluate.
 * They must stay self-contained: no imports, no Node APIs.
 */

export function collectListSnapshot() {
  const dangerous = /删除|授权|查看授权|新增|撤回|保存|提交|审批|批准|通过|驳回|禁用|启用|重置密码|修改|编辑|\bdelete\b|\bremove\b|\bauthorize\b|\bauthorization\b|view[-\s]?authorization|\badd\b|\bcreate\b|\bnew\b|\bwithdraw\b|\bsave\b|\bsubmit\b|\bapprove\b|\breject\b|\bedit\b|\bupdate\b|\bconfirm\b/i;

  function textOf(el) {
    return String(el?.innerText || el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  const table =
    document.querySelector(".el-table__body-wrapper table") ||
    document.querySelector(".el-table__body") ||
    document.querySelector(".ant-table-tbody")?.closest("table") ||
    document.querySelector(".ant-table table") ||
    document.querySelector("table");

  const headerCells = [
    ...(document.querySelectorAll(".el-table__header-wrapper th, .ant-table-thead th, table thead th") || []),
  ]
    .map((th) => textOf(th))
    .filter(Boolean);

  const rowNodes = [
    ...document.querySelectorAll(
      ".el-table__body-wrapper tbody tr.el-table__row, .el-table__body tbody tr, .ant-table-tbody tr.ant-table-row, table tbody tr",
    ),
  ].filter((row) => isVisible(row) && !row.classList.contains("ant-table-measure-row"));

  const uniqueRows = [];
  const seen = new Set();
  for (const row of rowNodes) {
    if (seen.has(row)) continue;
    seen.add(row);
    uniqueRows.push(row);
  }

  const rows = uniqueRows.map((row, rowIndex) => {
    const cells = [...row.querySelectorAll("td")].map((td) => textOf(td));
    const listFields = {};
    cells.forEach((value, index) => {
      const header = headerCells[index] || `列${index + 1}`;
      if (header && header !== "操作" && header.toLowerCase() !== "actions") {
        listFields[header] = value;
      }
    });

    const controls = [...row.querySelectorAll("button, a, [role='button'], .el-button, .ant-btn, .el-link")]
      .filter((el) => isVisible(el))
      .map((el, controlIndex) => ({
        controlIndex,
        text: textOf(el),
        ariaLabel: el.getAttribute("aria-label") || "",
        title: el.getAttribute("title") || "",
        className: el.className || "",
        tag: el.tagName.toLowerCase(),
        dangerous: dangerous.test(textOf(el) || el.getAttribute("aria-label") || el.getAttribute("title") || ""),
      }));

    const identity =
      listFields["工号"] ||
      listFields["编号"] ||
      listFields["ID"] ||
      listFields["Id"] ||
      listFields["id"] ||
      cells.find(Boolean) ||
      `row-${rowIndex + 1}`;

    return {
      rowIndex,
      identity: String(identity),
      cells,
      listFields,
      controls,
      text: textOf(row),
    };
  });

  const nextCandidates = [
    document.querySelector(".el-pagination .btn-next"),
    document.querySelector(".ant-pagination-next button"),
    document.querySelector(".ant-pagination-next"),
    document.querySelector("[aria-label='下一页']"),
    document.querySelector("[aria-label='Next Page']"),
    document.querySelector("[aria-label='next page']"),
    ...[...document.querySelectorAll("button, a, li")].filter((el) => /^(下一页|下页|next)$/i.test(textOf(el))),
  ].filter(Boolean);

  const next = nextCandidates.find((el) => isVisible(el)) || null;
  let nextDisabled = true;
  if (next) {
    nextDisabled =
      next.disabled === true ||
      next.getAttribute("disabled") != null ||
      next.classList.contains("disabled") ||
      next.classList.contains("is-disabled") ||
      next.getAttribute("aria-disabled") === "true" ||
      next.closest(".ant-pagination-disabled") != null ||
      next.closest(".disabled") != null;
  }

  const currentPageEl =
    document.querySelector(".el-pager li.is-active, .el-pager li.active, .ant-pagination-item-active") ||
    document.querySelector("[aria-current='page']");
  const pageNumber = Number.parseInt(textOf(currentPageEl), 10) || 1;

  return {
    url: location.href,
    title: document.title,
    headerCells,
    rows,
    pageNumber,
    hasNext: Boolean(next) && !nextDisabled,
    nextDisabled,
  };
}

export function clickRowControl({ rowIndex, controlText, preferredTexts }) {
  function textOf(el) {
    return String(el?.innerText || el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }
  const dangerous = /删除|授权|查看授权|新增|撤回|保存|提交|审批|批准|通过|驳回|禁用|启用|重置密码|修改|编辑|\bdelete\b|\bremove\b|\bauthorize\b|\bauthorization\b|view[-\s]?authorization|\badd\b|\bcreate\b|\bnew\b|\bwithdraw\b|\bsave\b|\bsubmit\b|\bapprove\b|\breject\b|\bedit\b|\bupdate\b|\bconfirm\b/i;

  const rowNodes = [
    ...document.querySelectorAll(
      ".el-table__body-wrapper tbody tr.el-table__row, .el-table__body tbody tr, .ant-table-tbody tr.ant-table-row, table tbody tr",
    ),
  ].filter((row) => isVisible(row) && !row.classList.contains("ant-table-measure-row"));

  const uniqueRows = [];
  const seen = new Set();
  for (const row of rowNodes) {
    if (seen.has(row)) continue;
    seen.add(row);
    uniqueRows.push(row);
  }

  const row = uniqueRows[rowIndex];
  if (!row) return { ok: false, reason: `row ${rowIndex} not found` };

  const controls = [...row.querySelectorAll("button, a, [role='button'], .el-button, .ant-btn, .el-link")].filter(
    (el) => isVisible(el),
  );
  const safe = controls.filter((el) => !dangerous.test(textOf(el) || el.getAttribute("aria-label") || ""));

  const wanted = [controlText, ...(preferredTexts || []), "详情", "Details", "Detail", "查看详情"].filter(Boolean);
  let chosen = null;
  for (const label of wanted) {
    chosen = safe.find((el) => textOf(el) === label);
    if (chosen) break;
  }
  if (!chosen && safe.length === 1) chosen = safe[0];
  if (!chosen) {
    return {
      ok: false,
      reason: "no safe detail control in row",
      labels: controls.map((el) => textOf(el)),
    };
  }
  if (dangerous.test(textOf(chosen))) {
    return { ok: false, reason: `refused dangerous control ${textOf(chosen)}` };
  }
  chosen.click();
  return { ok: true, clicked: textOf(chosen) };
}

export function clickNextPage() {
  function textOf(el) {
    return String(el?.innerText || el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }
  const nextCandidates = [
    document.querySelector(".el-pagination .btn-next"),
    document.querySelector(".ant-pagination-next button"),
    document.querySelector(".ant-pagination-next"),
    document.querySelector("[aria-label='下一页']"),
    document.querySelector("[aria-label='Next Page']"),
    ...[...document.querySelectorAll("button, a, li")].filter((el) => /^(下一页|下页|next)$/i.test(textOf(el))),
  ].filter((el) => el && isVisible(el));

  const next = nextCandidates[0];
  if (!next) return { ok: false, reason: "next page control not found" };
  const disabled =
    next.disabled === true ||
    next.classList.contains("disabled") ||
    next.classList.contains("is-disabled") ||
    next.getAttribute("aria-disabled") === "true" ||
    next.closest(".ant-pagination-disabled") != null;
  if (disabled) return { ok: false, reason: "next page disabled" };
  next.click();
  return { ok: true };
}

export function readOpenDialog() {
  function textOf(el) {
    return String(el?.innerText || el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  const dialogs = [
    ...document.querySelectorAll(
      ".el-dialog, .el-drawer, .ant-modal, .ant-drawer-content, [role='dialog'], .modal, .dialog",
    ),
  ].filter((el) => isVisible(el));

  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) return { open: false, fields: {}, title: "", empty: true };

  const fields = {};

  const descriptionItems = dialog.querySelectorAll(
    ".el-descriptions-item, .ant-descriptions-item, .el-form-item, .ant-form-item, .detail-item",
  );
  for (const item of descriptionItems) {
    const labelEl =
      item.querySelector(
        ".el-descriptions-item__label, .ant-descriptions-item-label, .el-form-item__label, .ant-form-item-label, .detail-label, label, dt",
      ) || item.querySelector("[class*='label']");
    const valueEl =
      item.querySelector(
        ".el-descriptions-item__content, .ant-descriptions-item-content, .el-form-item__content, .ant-form-item-control, .detail-value, dd",
      ) || item.querySelector("[class*='content'], [class*='value']");
    const label = textOf(labelEl).replace(/[:：]\s*$/, "");
    const value = textOf(valueEl);
    if (label) fields[label] = value;
  }

  if (Object.keys(fields).length === 0) {
    const labels = [...dialog.querySelectorAll("dt, .label, [data-label]")];
    for (const labelEl of labels) {
      const label = textOf(labelEl).replace(/[:：]\s*$/, "");
      const valueEl = labelEl.nextElementSibling;
      if (label) fields[label] = textOf(valueEl);
    }
  }

  if (Object.keys(fields).length === 0) {
    for (const row of dialog.querySelectorAll("tr")) {
      const cells = [...row.querySelectorAll("th, td")].map((cell) => textOf(cell));
      if (cells.length >= 2 && cells[0]) fields[cells[0].replace(/[:：]\s*$/, "")] = cells[1];
    }
  }

  const values = Object.values(fields).map((value) => String(value || "").trim());
  const empty = values.length === 0 || values.every((value) => value === "" || value === "-" || value === "—");
  const title =
    textOf(dialog.querySelector(".el-dialog__title, .ant-modal-title, .ant-drawer-title, [class*='title']")) ||
    textOf(dialog.querySelector("h1, h2, h3"));

  return {
    open: true,
    title,
    fields,
    empty,
    text: textOf(dialog).slice(0, 500),
  };
}

export function closeOpenDialog() {
  function textOf(el) {
    return String(el?.innerText || el?.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }
  const mutating = /保存|提交|审批|批准|删除|授权|\bsave\b|\bsubmit\b|\bapprove\b|\bdelete\b/i;

  const dialogs = [
    ...document.querySelectorAll(
      ".el-dialog, .el-drawer, .ant-modal, .ant-drawer-content, [role='dialog'], .modal, .dialog",
    ),
  ].filter((el) => isVisible(el));
  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) return { ok: true, alreadyClosed: true };

  const closeBtn =
    dialog.querySelector(".el-dialog__headerbtn, .el-drawer__close-btn, .ant-modal-close, .ant-drawer-close, [aria-label='Close'], [aria-label='关闭']") ||
    [...dialog.querySelectorAll("button, a, [role='button']")].find((el) => /^(关闭|取消|close|cancel)$/i.test(textOf(el)));

  if (closeBtn && !mutating.test(textOf(closeBtn))) {
    closeBtn.click();
    return { ok: true, method: "button", label: textOf(closeBtn) };
  }

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return { ok: true, method: "escape" };
}

export function installDemoRecorder() {
  window.__adeDemo = null;
  window.__adeDemoArmed = true;
  if (window.__adeDemoHandler) {
    document.removeEventListener("click", window.__adeDemoHandler, true);
  }
  window.__adeDemoHandler = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const control = target.closest("button, a, [role='button'], .el-button, .ant-btn, .el-link");
    if (!control) return;
    const row = control.closest("tr");
    const text = String(control.innerText || control.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    window.__adeDemo = {
      text,
      ariaLabel: control.getAttribute("aria-label") || "",
      title: control.getAttribute("title") || "",
      className: control.className || "",
      tag: control.tagName.toLowerCase(),
      inRow: Boolean(row),
      rowText: row ? String(row.innerText || "").replace(/\s+/g, " ").trim() : "",
      at: Date.now(),
    };
  };
  document.addEventListener("click", window.__adeDemoHandler, true);
  return true;
}

export function readDemoClick() {
  return window.__adeDemo || null;
}

export function clearDemoRecorder() {
  window.__adeDemoArmed = false;
  if (window.__adeDemoHandler) {
    document.removeEventListener("click", window.__adeDemoHandler, true);
    window.__adeDemoHandler = null;
  }
}
