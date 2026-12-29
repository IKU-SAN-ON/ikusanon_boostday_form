import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { captureTeamScores } from "@/services/discord/botApi";
import {
  type AnnouncementSender,
  deliverDueAnnouncements,
} from "@/services/teamCourses/announcements";
import { TeamCourseError } from "@/services/teamCourses/errors";
import {
  type AdvanceResult,
  advanceDueTeamCourses,
  completeTeamCourse,
  forceAdvanceTeamCourse,
} from "@/services/teamCourses/workflow";

export type ScoreFetcher = () => Promise<Record<string, unknown>>;

async function fetchScores(
  fetcher: ScoreFetcher,
): Promise<Record<string, unknown>> {
  try {
    return await fetcher();
  } catch (error) {
    throw new TeamCourseError(
      "BOT_API_UNAVAILABLE",
      "無法從 Bot 取得課題分數，請稍後再試。",
      error instanceof Error ? error.message : undefined,
    );
  }
}

/**
 * Admin force-advance. Non-active phases advance normally; ACTIVE courses ask
 * the bot for current scores and complete immediately.
 */
export async function forceAdvanceTeamCourseWithScores(
  courseId: string,
  options: { now?: Date; fetchScores?: ScoreFetcher } = {},
  db: PrismaClient = prisma,
): Promise<AdvanceResult> {
  const course = await db.teamCourse.findUnique({ where: { id: courseId } });
  if (!course) throw new TeamCourseError("NOT_FOUND", "Team course not found.");
  if (course.phase !== "ACTIVE") {
    return forceAdvanceTeamCourse(courseId, { now: options.now }, db);
  }
  const scores = await fetchScores(options.fetchScores ?? captureTeamScores);
  return completeTeamCourse(
    courseId,
    scores,
    { now: options.now, force: true },
    db,
  );
}

export type WorkerSummary = {
  advanced: number;
  completed: number;
  failures: { courseId: string; message: string }[];
};

/**
 * Advance deadline-driven phases, then fetch scores for every ACTIVE course
 * whose end time has passed. Score fetch failures leave courses ACTIVE so the
 * next worker tick retries them.
 */
export async function processDueTeamCourses(
  options: { now?: Date; fetchScores?: ScoreFetcher } = {},
  db: PrismaClient = prisma,
): Promise<WorkerSummary> {
  const now = options.now ?? new Date();
  const advancedSummary = await advanceDueTeamCourses({ now }, db);
  const summary: WorkerSummary = {
    advanced: advancedSummary.advanced,
    completed: 0,
    failures: [...advancedSummary.failures],
  };

  const dueActive = await db.teamCourse.findMany({
    where: { phase: "ACTIVE", endsAt: { lte: now } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  const fetcher = options.fetchScores ?? captureTeamScores;
  for (const course of dueActive) {
    try {
      const scores = await fetchScores(fetcher);
      const result = await completeTeamCourse(course.id, scores, { now }, db);
      if (result.transitioned) summary.completed += 1;
    } catch (error) {
      summary.failures.push({
        courseId: course.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return summary;
}

export type RunWorkerOptions = {
  now?: Date;
  fetchScores?: ScoreFetcher;
  sendAnnouncement?: AnnouncementSender;
};

/** One worker tick: advance phases, draw due scores, then deliver outbox jobs. */
export async function runTeamCourseWorker(
  options: RunWorkerOptions = {},
  db: PrismaClient = prisma,
) {
  const now = options.now ?? new Date();
  const courseWork = await processDueTeamCourses(
    { now, fetchScores: options.fetchScores },
    db,
  );
  const announcements = await deliverDueAnnouncements(
    { now, send: options.sendAnnouncement },
    db,
  );
  return { ...courseWork, announcements };
}
