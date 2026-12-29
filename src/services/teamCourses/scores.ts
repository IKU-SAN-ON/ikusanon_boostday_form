import { validationError } from "@/services/teamCourses/errors";

export type TeamScore = {
  playerName: string;
  score: number;
};

/**
 * Validate parser output used directly as winner-draw weights. An all-zero
 * result is valid; an empty or malformed result is not.
 */
export function normalizeTeamScores(raw: Record<string, unknown>): TeamScore[] {
  const names = new Set<string>();
  const scores: TeamScore[] = [];
  for (const [rawName, rawScore] of Object.entries(raw)) {
    const playerName = rawName.trim();
    if (!playerName || names.has(playerName)) {
      validationError(
        "Player names in a score result must be non-empty and unique.",
      );
    }
    if (
      typeof rawScore !== "number" ||
      !Number.isInteger(rawScore) ||
      rawScore < 0
    ) {
      validationError("Scores must be non-negative integers.");
    }
    names.add(playerName);
    scores.push({ playerName, score: rawScore });
  }
  if (scores.length === 0)
    validationError("A score result must contain at least one player.");
  return scores.sort(
    (a, b) => b.score - a.score || a.playerName.localeCompare(b.playerName),
  );
}
