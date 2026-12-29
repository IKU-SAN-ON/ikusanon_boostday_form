import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { TeamCourseError } from "@/services/teamCourses/errors";

type Db = PrismaClient | Prisma.TransactionClient;

export function listDueAnnouncementJobs(
  options: { now?: Date; limit?: number } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  return db.teamAnnouncementJob.findMany({
    where: { status: "PENDING", nextAttemptAt: { lte: now } },
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(options.limit ?? 20, 1), 100),
  });
}

export async function markAnnouncementJobSent(
  jobId: string,
  discordMessageId: string,
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const updated = await db.teamAnnouncementJob.updateMany({
    where: { id: jobId, status: "PENDING" },
    data: {
      status: "SENT",
      sentAt: now,
      discordMessageId: discordMessageId.trim() || null,
      attempts: { increment: 1 },
      lastError: null,
    },
  });
  if (updated.count !== 1) {
    throw new TeamCourseError(
      "CONFLICT",
      "Announcement job is missing or no longer pending.",
    );
  }
  return db.teamAnnouncementJob.findUniqueOrThrow({ where: { id: jobId } });
}

export async function recordAnnouncementFailure(
  jobId: string,
  errorMessage: string,
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const job = await db.teamAnnouncementJob.findUnique({ where: { id: jobId } });
  if (!job)
    throw new TeamCourseError("NOT_FOUND", "Announcement job not found.");
  if (job.status !== "PENDING") return job;

  const attempts = job.attempts + 1;
  const delaySeconds = Math.min(3600, 300 * 2 ** Math.min(attempts - 1, 4));
  return db.teamAnnouncementJob.update({
    where: { id: jobId },
    data: {
      attempts,
      nextAttemptAt: new Date(now.getTime() + delaySeconds * 1000),
      lastError: errorMessage.slice(0, 2000),
    },
  });
}
