import assert from "node:assert/strict";
import test from "node:test";
import { buildAnnouncementEmbed } from "../src/services/teamCourses/announcements";

test("announcement embeds neutralize user-supplied markdown links and URLs", () => {
  const embed = buildAnnouncementEmbed("TOPIC_RESULT", {
    name: "Course",
    topic: "[click](https://evil.example) www.evil.example",
    seed: "seed",
    songDeadline: "2026-01-02T10:00:00.000Z",
  });
  const description = embed.description ?? "";
  assert.ok(!description.includes("[click]("));
  assert.ok(!description.includes("https://evil.example"));
  assert.ok(!description.includes("www.evil.example"));
  assert.ok(description.includes("click"));
});
