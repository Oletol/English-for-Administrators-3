import test from "node:test";
import assert from "node:assert/strict";
import {
  splitStandaloneTest, mergeStandaloneTestKeys, isTestOpen,
} from "../docs/js/test-import.js";

const kinds = { gap: "Gap", match: "Match", mcq: "MCQ", open: "Open", estimate: "Estimate", rate: "Rate" };
const sample = () => ({
  unitId: "u2",
  id: "water_test",
  title: "Progress Test 2. Water",
  minutes: 45,
  rubric: "Choose the best answer.",
  exercises: [
    { type: "html", html: "<h3>Water governance</h3>" },
    { id: "wt_1", kind: "mcq", items: [{ id: 1, text: "A", options: ["x", "y"], answer: "y" }] },
  ],
});

test("standalone test is split into student content and teacher-only keys", () => {
  const part = splitStandaloneTest(sample(), kinds);
  assert.equal(part.key, "u2--water_test");
  assert.equal(part.content.exercises[1].items[0].answer, undefined);
  assert.equal(part.keyEntry.keys.wt_1["1"], "y");
  assert.equal(part.content.minutes, 45);
});

test("merging a test preserves exercise keys, notes, metadata and other tests", () => {
  const old = {
    exercises: { v2_1: { 1: "scarcity" } },
    notes: { vocabulary: [{ at: 0, html: "Teacher note" }] },
    custom: { version: 3 },
    tests: { t1: { title: "Existing", minutes: 30, keys: { old: { 1: "a" } } } },
  };
  const entry = splitStandaloneTest(sample(), kinds).keyEntry;
  const merged = mergeStandaloneTestKeys(old, "water_test", entry);
  assert.deepEqual(merged.exercises, old.exercises);
  assert.deepEqual(merged.notes, old.notes);
  assert.deepEqual(merged.custom, old.custom);
  assert.deepEqual(merged.tests.t1, old.tests.t1);
  assert.equal(merged.tests.water_test.title, "Progress Test 2. Water");
  assert.deepEqual(old.tests, { t1: { title: "Existing", minutes: 30, keys: { old: { 1: "a" } } } });
});

test("invalid ids, missing answers and repeated exercise ids are rejected", () => {
  assert.throws(() => splitStandaloneTest({ ...sample(), unitId: "u2/bad" }, kinds), /Invalid unitId/);
  const noRubric = sample(); delete noRubric.rubric;
  assert.throws(() => splitStandaloneTest(noRubric, kinds), /set "rubric"/);
  const noAnswer = sample(); delete noAnswer.exercises[1].items[0].answer;
  assert.throws(() => splitStandaloneTest(noAnswer, kinds), /no answer/);
  const repeated = sample(); repeated.exercises.push(structuredClone(repeated.exercises[1]));
  assert.throws(() => splitStandaloneTest(repeated, kinds), /repeated exercise id/);
});

test("an open test is detected across groups", () => {
  assert.equal(isTestOpen([{ tests: { "u2--water_test": { open: false } } }], "u2--water_test"), false);
  assert.equal(isTestOpen([{ tests: {} }, { tests: { "u2--water_test": { open: true } } }], "u2--water_test"), true);
});
