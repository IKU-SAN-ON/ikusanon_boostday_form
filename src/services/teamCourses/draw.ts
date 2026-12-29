import { createHash, randomBytes } from "node:crypto";

/**
 * Team course draws, algorithm `sha256-counter-v1`.
 *
 * Uniform values come from SHA-256 in counter mode:
 *   u = first 64 bits of SHA256(`${seed}:${purpose}:${counter}`) / 2^64
 * Each digest yields four consecutive uniform values (32 bytes).
 *
 * Candidates are sorted by key before receiving a value so database order
 * cannot influence a result.
 *
 * - Uniform: one value selects an index.
 * - Weighted single choice: ticket = u * sum(weights); take the first
 *   candidate whose cumulative weight contains the ticket.
 * - Songs: exponential race. For each positive-weight candidate draw u and
 *   compute key = -ln(1-u)/weight. The smallest keys win. This is equivalent
 *   to weighted sampling without replacement.
 * - Winner: weighted single choice over current course scores. If every weight
 *   is zero an explicitly reported uniform fallback is used.
 */
export const DRAW_ALGORITHM_VERSION = "sha256-counter-v1";

export type DrawCandidate<T = unknown> = {
  key: string;
  label: string;
  weight: number;
  payload?: T;
};

export function newDrawSeed(): string {
  return randomBytes(16).toString("hex");
}

function* uniformStream(seed: string, purpose: string): Generator<number> {
  let counter = 0;
  while (true) {
    const digest = createHash("sha256")
      .update(`${seed}:${purpose}:${counter}`, "utf8")
      .digest();
    for (let offset = 0; offset < 32; offset += 8) {
      const value = digest.readBigUInt64BE(offset);
      yield Number(value) / 2 ** 64;
    }
    counter += 1;
  }
}

function ordered<T>(candidates: DrawCandidate<T>[]): DrawCandidate<T>[] {
  if (candidates.length === 0) {
    throw new Error("Cannot draw from an empty candidate list.");
  }
  for (const candidate of candidates) {
    if (!Number.isInteger(candidate.weight) || candidate.weight < 0) {
      throw new Error("Candidate weights must be non-negative integers.");
    }
  }
  return [...candidates].sort((a, b) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
}

export function chooseUniform<T>(
  candidates: DrawCandidate<T>[],
  seed: string,
  purpose: string,
): DrawCandidate<T> {
  const sorted = ordered(candidates);
  const u = uniformStream(seed, purpose).next().value as number;
  return sorted[Math.min(Math.floor(u * sorted.length), sorted.length - 1)];
}

export function chooseWeighted<T>(
  candidates: DrawCandidate<T>[],
  seed: string,
  purpose: string,
  options: { allowZeroFallback?: boolean } = {},
): { candidate: DrawCandidate<T>; usedZeroFallback: boolean } {
  const sorted = ordered(candidates);
  const total = sorted.reduce((sum, candidate) => sum + candidate.weight, 0);
  if (total === 0) {
    if (!options.allowZeroFallback) {
      throw new Error("Cannot perform a weighted draw with zero total weight.");
    }
    const u = uniformStream(seed, purpose).next().value as number;
    return {
      candidate:
        sorted[Math.min(Math.floor(u * sorted.length), sorted.length - 1)],
      usedZeroFallback: true,
    };
  }

  const u = uniformStream(seed, `${purpose}:ticket`).next().value as number;
  const ticket = u * total;
  let running = 0;
  for (const candidate of sorted) {
    running += candidate.weight;
    if (candidate.weight > 0 && ticket < running) {
      return { candidate, usedZeroFallback: false };
    }
  }
  const fallback = [...sorted]
    .reverse()
    .find((candidate) => candidate.weight > 0);
  if (!fallback) throw new Error("Positive-weight candidate was lost.");
  return { candidate: fallback, usedZeroFallback: false };
}

export function weightedSampleWithoutReplacement<T>(
  candidates: DrawCandidate<T>[],
  count: number,
  seed: string,
  purpose: string,
): DrawCandidate<T>[] {
  const sorted = ordered(candidates);
  const positive = sorted.filter((candidate) => candidate.weight > 0);
  if (count < 0 || count > positive.length) {
    throw new Error("Not enough positive-weight candidates for the draw.");
  }

  const stream = uniformStream(seed, purpose);
  const keyed = positive.map((candidate) => {
    const u = stream.next().value as number;
    const raceKey = u > 0 ? -Math.log1p(-u) / candidate.weight : 0;
    return { raceKey, key: candidate.key, candidate };
  });
  keyed.sort((a, b) =>
    a.raceKey !== b.raceKey ? a.raceKey - b.raceKey : a.key < b.key ? -1 : 1,
  );
  return keyed.slice(0, count).map((item) => item.candidate);
}

export function chooseDifficulty(
  difficulties: Record<string, number>,
  seed: string,
  titleKey: string,
): string {
  const candidates = Object.entries(difficulties).map(
    ([difficulty, votes]) => ({
      key: difficulty,
      label: difficulty,
      weight: votes,
    }),
  );
  return chooseWeighted(candidates, seed, `difficulty:${titleKey}`).candidate
    .label;
}

export function songDraw<T>(
  candidates: DrawCandidate<T>[],
  count: number,
  seed: string,
): DrawCandidate<T>[] {
  return weightedSampleWithoutReplacement(candidates, count, seed, "songs");
}
