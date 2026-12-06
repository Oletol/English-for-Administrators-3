const ID_RE = /^[A-Za-z0-9_-]+$/;

// Keep this logic shared by course import and standalone test import: answers
// must never be written into student-readable content.
export function stripExercise(b, seen, where, kindLabels) {
  if (!b?.id || seen.has(b.id)) throw new Error(`Missing or repeated exercise id “${b?.id}” (${where})`);
  seen.add(b.id);
  if (!kindLabels[b.kind]) throw new Error(`Exercise ${b.id}: unknown kind “${b.kind}” (gap | match | mcq | open | estimate | rate)`);
  const keys = {};
  const items = (b.items || []).map((it) => {
    const { answer, ...rest } = it;
    if (it.id === undefined) throw new Error(`Exercise ${b.id}: an item has no id`);
    rest.id = String(it.id);
    const k = it.kind || b.kind;
    if (!["open", "estimate", "rate"].includes(k) && b.graded !== false && it.graded !== false) {
      if (answer === undefined || answer === "") throw new Error(`Exercise ${b.id}, item ${it.id}: no answer`);
      keys[rest.id] = answer;
    }
    else if (k === "open" && answer) keys[rest.id] = answer;
    return rest;
  });
  return { ex: { ...b, type: "exercise", items }, keys };
}

export function splitStandaloneTest(t, kindLabels) {
  if (!t || Array.isArray(t) || typeof t !== "object") throw new Error("The test JSON must be one object.");
  if (!t.unitId || !ID_RE.test(t.unitId)) throw new Error(`Invalid unitId “${t.unitId || ""}” (use Latin letters, digits, - and _)`);
  if (!t.id || !ID_RE.test(t.id)) throw new Error(`Invalid test id “${t.id || ""}” (use Latin letters, digits, - and _)`);
  if (typeof t.title !== "string" || !t.title.trim()) throw new Error(`Test ${t.id}: set "title"`);
  if (!(Number(t.minutes) > 0) || !Number.isFinite(Number(t.minutes))) throw new Error(`Test ${t.id}: set a positive "minutes" value`);
  if (typeof t.rubric !== "string") throw new Error(`Test ${t.id}: set "rubric" as text (it may be empty)`);
  if (!Array.isArray(t.exercises) || !t.exercises.length) throw new Error(`Test ${t.id}: "exercises" must be a non-empty array`);

  const seen = new Set(), keys = {}, exercises = t.exercises.map((b) => {
    if (b?.type && b.type !== "exercise") return b;
    const r = stripExercise(b, seen, `${t.unitId}, test ${t.id}`, kindLabels);
    keys[b.id] = r.keys;
    return r.ex;
  });
  const title = t.title.trim(), minutes = Number(t.minutes), rubric = t.rubric || "";
  return {
    key: `${t.unitId}--${t.id}`,
    unitId: t.unitId,
    testId: t.id,
    content: { unitId: t.unitId, testId: t.id, title, minutes, rubric, exercises },
    keyEntry: { title, minutes, keys },
  };
}

export function mergeStandaloneTestKeys(existing, testId, keyEntry) {
  const base = existing && typeof existing === "object" ? existing : {};
  return { ...base, tests: { ...(base.tests || {}), [testId]: keyEntry } };
}

export function isTestOpen(groups, key) {
  return groups.some((g) => g?.tests?.[key]?.open === true);
}
