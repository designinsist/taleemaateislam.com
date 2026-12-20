import test from "node:test";
import assert from "node:assert/strict";
import { notifications } from "../.github/scripts/send-notifications.mjs";

function card(id, format, attrs = "") {
  const link = format === "Video" ? "dars-e-quran-videos.html" : "dars-e-quran.html";
  return `<article class="update-card" data-update-id="${id}" ${attrs}>
    <span class="update-date">December 20, 2026</span>
    <h2>New Surah Al-Hajj ${format} Lesson</h2><p>Verses 1–4</p>
    <a class="update-link" href="${link}">Open</a></article>`;
}
const audio = card("audio", "Audio");
const video = card("video", "Video");
const old = card("old", "Audio").replace("1–4", "5–8");
test("missing history stops sending", () => assert.throws(() => notifications("", video)));
test("edits and silent removals stay quiet", () => {
  assert.deepEqual(notifications(old, old.replace("New", "Latest") + card("other", "Audio", 'data-notify="false"')), []);
});
test("matching formats and duplicate IDs produce one message", () => {
  const result = notifications(old, audio + video + video + old);
  assert.equal(result.length, 1);
  assert.match(result[0].title, /Audio and Video/);
});
