/**
 * Control-safety rules for Admin Detail Export.
 *
 * The exporter may only activate read-only detail controls. Anything that
 * mutates records, grants access, or submits a form is refused.
 */

const DANGEROUS_PATTERNS = [
  /删除/,
  /授权/,
  /查看授权/,
  /新增/,
  /撤回/,
  /保存/,
  /提交/,
  /审批/,
  /批准/,
  /通过/,
  /驳回/,
  /禁用/,
  /启用/,
  /重置密码/,
  /修改/,
  /编辑/,
  /\bdelete\b/i,
  /\bremove\b/i,
  /\bauthorize\b/i,
  /\bauthorization\b/i,
  /view[-\s]?authorization/i,
  /\badd\b/i,
  /\bcreate\b/i,
  /\bnew\b/i,
  /\bwithdraw\b/i,
  /\bsave\b/i,
  /\bsubmit\b/i,
  /\bapprove\b/i,
  /\breject\b/i,
  /\bedit\b/i,
  /\bupdate\b/i,
  /\bconfirm\b/i,
];

const PREFERRED_DETAIL_PATTERNS = [
  /^详情$/,
  /查看详情/,
  /^details?$/i,
  /^view details?$/i,
  /^detail$/i,
];

const CLOSE_PATTERNS = [
  /^关闭$/,
  /^取消$/,
  /^close$/i,
  /^cancel$/i,
  /^×$/,
  /^x$/i,
];

export function normalizeLabel(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export function controlLabel(control) {
  if (!control) return "";
  if (typeof control === "string") return normalizeLabel(control);
  return normalizeLabel(
    control.text ||
      control.innerText ||
      control.ariaLabel ||
      control.title ||
      control.label ||
      "",
  );
}

export function isDangerousLabel(label) {
  const text = normalizeLabel(label);
  if (!text) return false;
  return DANGEROUS_PATTERNS.some((pattern) => pattern.test(text));
}

export function isPreferredDetailLabel(label) {
  const text = normalizeLabel(label);
  if (!text || isDangerousLabel(text)) return false;
  return PREFERRED_DETAIL_PATTERNS.some((pattern) => pattern.test(text));
}

export function isCloseLabel(label) {
  const text = normalizeLabel(label);
  if (!text) return false;
  return CLOSE_PATTERNS.some((pattern) => pattern.test(text));
}

export function isDangerousControl(control) {
  return isDangerousLabel(controlLabel(control));
}

export function assertSafeDemo(demo) {
  const label = controlLabel(demo);
  if (isDangerousLabel(label)) {
    const error = new Error(
      `Refusing demonstrated control "${label}". Demonstrate a read-only Details / 详情 control instead.`,
    );
    error.code = "UNSAFE_DEMO";
    throw error;
  }
  return demo;
}

/**
 * Choose the control to click inside one list row.
 * Prefer an exact match with the demonstrated label, then 详情 / Details.
 * Never return a dangerous control.
 */
export function pickRowControl(candidates, demo) {
  const safe = (candidates || []).filter((candidate) => !isDangerousControl(candidate));
  if (safe.length === 0) return null;

  const demoLabel = controlLabel(demo);
  if (demoLabel) {
    const exact = safe.find((candidate) => controlLabel(candidate) === demoLabel);
    if (exact) return exact;
  }

  const preferred = safe.find((candidate) => isPreferredDetailLabel(controlLabel(candidate)));
  if (preferred) return preferred;

  if (demo?.className) {
    const classMatch = safe.find(
      (candidate) =>
        candidate.className &&
        String(candidate.className)
          .split(/\s+/)
          .some((token) => token && String(demo.className).split(/\s+/).includes(token)),
    );
    if (classMatch) return classMatch;
  }

  return safe.length === 1 ? safe[0] : null;
}

export const SAFETY_LIMITS = {
  dangerousPatterns: DANGEROUS_PATTERNS.map(String),
  preferredDetail: ["详情", "Details", "Detail", "查看详情"],
};
