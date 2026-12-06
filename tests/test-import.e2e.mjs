import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "http://127.0.0.1:5055";
const mock = readFileSync(new URL("./mock-fb.js", import.meta.url), "utf8");
const course = {
  units: [{
    id: "u2", order: 2, title: "Natural Resources and Conflict: Water",
    sections: [{ id: "vocabulary", title: "Vocabulary", blocks: [
      { type: "teacher-note", html: "Keep this note" },
      { type: "exercise", id: "base_ex", kind: "mcq", items: [{ id: 1, text: "Base", options: ["a", "b"], answer: "a" }] },
    ] }],
    tests: [{ id: "old_test", title: "Existing test", minutes: 10, exercises: [
      { type: "exercise", id: "old_ex", kind: "mcq", items: [{ id: 1, text: "Old", options: ["a", "b"], answer: "b" }] },
    ] }],
  }],
};
const standalone = {
  unitId: "u2", id: "water_test", title: "Progress Test 2. Water", minutes: 45, rubric: "Answer all questions.",
  exercises: [{ type: "exercise", id: "water_1", kind: "mcq", items: [{ id: 1, text: "Choose.", options: ["scarcity", "abundance"], answer: "scarcity" }] }],
};

const browser = await chromium.launch();
const context = await browser.newContext();
await context.route("**/js/fb.js*", (r) => r.fulfill({ contentType: "text/javascript", body: mock }));
const page = await context.newPage();
page.on("dialog", (d) => d.accept());
await page.goto(BASE + "/teacher.html");
await page.evaluate(() => {
  localStorage.setItem("mock:auth", JSON.stringify({ "teacher@uni.ru": { uid: "T1", password: "secret1" } }));
  localStorage.setItem("mock:db", JSON.stringify({ "teachers/T1": { name: "Teacher" } }));
});
await page.reload();
await page.fill("#auth-form [name=email]", "teacher@uni.ru");
await page.fill("#auth-form [name=password]", "secret1");
await page.click("#auth-submit");
await page.waitForSelector("#tool-nav .sb-item");

await page.click('a[href="#tools/content"]');
await page.fill("#import-text", JSON.stringify(course));
await page.click("[data-act=import]");
await page.waitForSelector("#import-status >> text=Imported");
const before = await page.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));

await page.click('a[href="#tools/tests"]');
await page.locator("#test-import-file").setInputFiles({
  name: "water-test.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(standalone)),
});
await page.waitForFunction(() => document.querySelector("#test-import-text")?.value.includes("Progress Test 2. Water"));
// A live Firestore snapshot redraws the page between choosing the file and clicking Import.
// The parsed draft and filename must survive that redraw.
await page.evaluate(() => {
  const data = JSON.parse(localStorage.getItem("mock:db"));
  data["groups/LIVE"] = { name: "Live group", openUnits: [], releasedUnits: [], tests: {} };
  localStorage.setItem("mock:db", JSON.stringify(data));
  window.dispatchEvent(new StorageEvent("storage", { key: "mock:db" }));
});
await page.waitForSelector("text=Loaded: water-test.json");
assert.ok((await page.inputValue("#test-import-text")).includes("Progress Test 2. Water"), "chosen JSON survives a live redraw");
await page.click("[data-act=test-import]");
await page.waitForSelector("#test-import-status >> text=Imported");
let db = await page.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
assert.deepEqual(db["units/u2"], before["units/u2"]);
assert.deepEqual(db["unitContent/u2"], before["unitContent/u2"]);
assert.deepEqual(db["answerKeys/u2"].exercises, before["answerKeys/u2"].exercises);
assert.deepEqual(db["answerKeys/u2"].notes, before["answerKeys/u2"].notes);
assert.deepEqual(db["answerKeys/u2"].tests.old_test, before["answerKeys/u2"].tests.old_test);
assert.equal(db["testContent/u2--water_test"].exercises[0].items[0].answer, undefined);
assert.equal(db["answerKeys/u2"].tests.water_test.keys.water_1["1"], "scarcity");

await page.fill("#test-import-text", JSON.stringify(standalone));
await page.click("[data-act=test-import]");
await page.waitForSelector("#test-import-status >> text=already exists");

standalone.title = "Progress Test 2. Water — revised";
await page.fill("#test-import-text", JSON.stringify(standalone));
await page.click("[data-act=test-update]");
await page.waitForSelector("#test-import-status >> text=Updated");
db = await page.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
assert.equal(db["testContent/u2--water_test"].title, standalone.title);

await page.click('a[href="#tools/groups"]');
await page.fill("#g-name", "Test group");
await page.fill("#g-code", "TEST-GROUP");
await page.click("[data-act=create-group]");
await page.waitForSelector("text=TEST-GROUP");
await page.click('a[href="#tools/tests"]');
const row = page.locator("tr", { hasText: standalone.title });
await row.locator("[data-act=test-open]").click();
await page.fill("#test-import-text", JSON.stringify({ ...standalone, title: "Must not be written" }));
await page.click("[data-act=test-update]");
await page.waitForSelector("#test-import-status >> text=open for a group");
db = await page.evaluate(() => JSON.parse(localStorage.getItem("mock:db")));
assert.equal(db["testContent/u2--water_test"].title, standalone.title);

await browser.close();
console.log("STANDALONE TEST IMPORT E2E OK");
