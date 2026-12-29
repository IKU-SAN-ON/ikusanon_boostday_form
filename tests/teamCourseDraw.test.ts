import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseDifficulty,
  chooseWeighted,
  songDraw,
  weightedSampleWithoutReplacement,
} from "../src/services/teamCourses/draw";

const candidates = () => [
  { key: "c", label: "C", weight: 1 },
  { key: "a", label: "A", weight: 3 },
  { key: "b", label: "B", weight: 1 },
  { key: "d", label: "D", weight: 1 },
];

test("weighted song draw is reproducible, order independent and unique", () => {
  const first = songDraw(candidates(), 3, "fixed");
  const second = songDraw([...candidates()].reverse(), 3, "fixed");
  assert.deepEqual(
    first.map((candidate) => candidate.key),
    second.map((candidate) => candidate.key),
  );
  assert.equal(new Set(first.map((candidate) => candidate.key)).size, 3);
});

test("zero-weight candidates never win without an explicit fallback", () => {
  const items = [
    { key: "zero", label: "Zero", weight: 0 },
    { key: "one", label: "One", weight: 1 },
  ];
  for (let index = 0; index < 100; index += 1) {
    const result = chooseWeighted(items, `seed-${index}`, "winner");
    assert.equal(result.candidate.key, "one");
    assert.equal(result.usedZeroFallback, false);
  }

  const zero = [
    { key: "zero", label: "Zero", weight: 0 },
    { key: "one", label: "One", weight: 0 },
  ];
  const fallback = chooseWeighted(zero, "seed", "winner", {
    allowZeroFallback: true,
  });
  assert.equal(fallback.usedZeroFallback, true);
});

test("weighted sampling refuses to draw more candidates than available", () => {
  assert.throws(() =>
    weightedSampleWithoutReplacement(candidates(), 5, "s", "songs"),
  );
  assert.deepEqual(
    weightedSampleWithoutReplacement(candidates(), 0, "s", "songs"),
    [],
  );
});

test("difficulty selection uses proposal counts", () => {
  assert.ok(
    ["EXP", "MAS"].includes(
      chooseDifficulty({ EXP: 2, MAS: 1 }, "seed", "song-id"),
    ),
  );
});
