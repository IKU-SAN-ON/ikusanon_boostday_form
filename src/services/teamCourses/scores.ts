import type {
  Prisma,
  PrismaClient,
  TeamScoreDayStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  TeamCourseError,
  validationError,
} from "@/services/teamCourses/errors";

type Db = PrismaClient | Prisma.TransactionClient;

function scoreDateValue(now: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value;
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  if (!year || !month || !day)
    throw new Error("Could not determine score date.");
  return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
}

/**
 * Claim the once-per-day parser allowance before requesting scores.
 * Returns null when that calendar date was already claimed, including a failed
 * or abandoned attempt.
 */
export async function claimScoreDay(
  options: { now?: Date; timeZone?: string } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const timeZone =
    options.timeZone ?? process.env.TEAM_SCORE_TIMEZONE ?? "Asia/Taipei";
  const scoreDate = scoreDateValue(now, timeZone);
  const existing = await db.teamScoreDay.findUnique({ where: { scoreDate } });
  if (existing) return null;
  try {
    return await db.teamScoreDay.create({
      data: { scoreDate, status: "CLAIMED", claimedAt: now },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return null;
    throw error;
  }
}

export async function completeScoreDay(
  scoreDayId: string,
  scores: { playerName: string; score: number }[],
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  if (scores.length === 0)
    validationError("A score snapshot must contain at least one player.");
  const names = new Set<string>();
  const cleaned = scores.map((entry) => {
    const playerName = entry.playerName.trim();
    if (!playerName || names.has(playerName)) {
      validationError(
        "Player names in a score snapshot must be non-empty and unique.",
      );
    }
    if (!Number.isInteger(entry.score) || entry.score < 0) {
      validationError("Scores must be non-negative integers.");
    }
    names.add(playerName);
    return { playerName, score: entry.score };
  });

  return db.$transaction(async (tx) => {
    const updated = await tx.teamScoreDay.updateMany({
      where: { id: scoreDayId, status: "CLAIMED" },
      data: { status: "SUCCEEDED", completedAt: now, error: null },
    });
    if (updated.count !== 1) {
      throw new TeamCourseError(
        "CONFLICT",
        "Score day is missing or already completed.",
      );
    }
    await tx.teamScoreEntry.deleteMany({ where: { scoreDayId } });
    await tx.teamScoreEntry.createMany({
      data: cleaned.map((entry) => ({ scoreDayId, ...entry })),
    });
    return tx.teamScoreDay.findUniqueOrThrow({
      where: { id: scoreDayId },
      include: { entries: { orderBy: { playerName: "asc" } } },
    });
  });
}

export async function failScoreDay(
  scoreDayId: string,
  errorMessage: string,
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const updated = await db.teamScoreDay.updateMany({
    where: { id: scoreDayId, status: "CLAIMED" },
    data: {
      status: "FAILED",
      completedAt: now,
      error: errorMessage.slice(0, 2000),
    },
  });
  if (updated.count !== 1) {
    throw new TeamCourseError(
      "CONFLICT",
      "Score day is missing or already completed.",
    );
  }
  return db.teamScoreDay.findUniqueOrThrow({ where: { id: scoreDayId } });
}

export function latestSuccessfulScoreDay(at: Date, db: Db = prisma) {
  return db.teamScoreDay.findFirst({
    where: { status: "SUCCEEDED", completedAt: { lte: at } },
    orderBy: [{ completedAt: "desc" }, { scoreDate: "desc" }],
    include: { entries: { orderBy: { playerName: "asc" } } },
  });
}

export function getScoreDay(
  scoreDayId: string,
  db: Db = prisma,
  status?: TeamScoreDayStatus,
) {
  return db.teamScoreDay.findFirst({
    where: { id: scoreDayId, ...(status ? { status } : {}) },
    include: { entries: { orderBy: { playerName: "asc" } } },
  });
}
