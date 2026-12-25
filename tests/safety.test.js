import test from "node:test";
import assert from "node:assert/strict";
import {
  assertSafeDemo,
  isDangerousLabel,
  isPreferredDetailLabel,
  pickRowControl,
} from "../src/safety.js";

test("dangerous labels are recognized in Chinese and English", () => {
  for (const label of ["删除", "授权", "查看授权", "新增", "撤回", "保存", "提交", "Delete", "Authorize", "Save", "Submit"]) {
    assert.equal(isDangerousLabel(label), true, label);
  }
  assert.equal(isDangerousLabel("详情"), false);
  assert.equal(isDangerousLabel("Details"), false);
});

test("preferred detail labels are accepted", () => {
  assert.equal(isPreferredDetailLabel("详情"), true);
  assert.equal(isPreferredDetailLabel("Details"), true);
  assert.equal(isPreferredDetailLabel("查看授权"), false);
});

test("row control picker prefers 详情 and never returns a dangerous button", () => {
  const chosen = pickRowControl(
    [
      { text: "查看授权" },
      { text: "详情" },
      { text: "删除" },
    ],
    { text: "详情" },
  );
  assert.equal(chosen.text, "详情");
});

test("demonstrating a dangerous control is refused", () => {
  assert.throws(() => assertSafeDemo({ text: "查看授权" }), /Refusing demonstrated control/);
});
