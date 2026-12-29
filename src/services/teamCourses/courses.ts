import type {
  Prisma,
  PrismaClient,
  TeamCoursePhase,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  TeamCourseError,
  validationError,
} from "@/services/teamCourses/errors";
import { cleanText } from "@/services/teamCourses/normalize";

type Db = PrismaClient | Prisma.TransactionClient;

const TERMINAL_PHASES: TeamCoursePhase[] = ["COMPLETED", "CANCELLED"];

const EDITABLE_FIELDS: Record<TeamCoursePhase, Set<string>> = {
  SCHEDULED: new Set([
    "name",
    "announcementChannelId",
    "startsAt",
    "topicDeadline",
    "songDeadline",
    "endsAt",
  ]),
  TOPIC_PROPOSALS: new Set([
    "name",
    "announcementChannelId",
    "topicDeadline",
    "songDeadline",
    "endsAt",
  ]),
  SONG_PROPOSALS: new Set([
    "name",
    "announcementChannelId",
    "songDeadline",
    "endsAt",
  ]),
  ACTIVE: new Set(["name", "announcementChannelId", "endsAt"]),
  COMPLETED: new Set(),
  CANCELLED: new Set(),
};

export type CreateTeamCourseInput = {
  name: string;
  announcementChannelId: string;
  startsAt: Date;
  topicDeadline: Date;
  songDeadline: Date;
  endsAt: Date;
  now?: Date;
};

export type UpdateTeamCourseInput = {
  name?: string;
  announcementChannelId?: string;
  startsAt?: Date;
  topicDeadline?: Date;
  songDeadline?: Date;
  endsAt?: Date;
  now?: Date;
};

function ensureDate(value: Date, label: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    validationError(`${label} must be a valid date.`);
  }
}

function validateTimes(
  startsAt: Date,
  topicDeadline: Date,
  songDeadline: Date,
  endsAt: Date,
): void {
  ensureDate(startsAt, "startsAt");
  ensureDate(topicDeadline, "topicDeadline");
  ensureDate(songDeadline, "songDeadline");
  ensureDate(endsAt, "endsAt");
  if (
    !(
      startsAt < topicDeadline &&
      topicDeadline < songDeadline &&
      songDeadline < endsAt
    )
  ) {
    validationError(
      "Times must satisfy startsAt < topicDeadline < songDeadline < endsAt.",
    );
  }
}

function normalizeName(name: string): string {
  try {
    return cleanText(name, 100, "Course name");
  } catch (error) {
    validationError(
      error instanceof Error ? error.message : "Invalid course name.",
    );
  }
}

function normalizeChannelId(channelId: string): string {
  const cleaned = channelId.trim();
  if (!cleaned) validationError("announcementChannelId cannot be empty.");
  return cleaned;
}

export async function createTeamCourse(
  input: CreateTeamCourseInput,
  db: Db = prisma,
) {
  const now = input.now ?? new Date();
  const name = normalizeName(input.name);
  const announcementChannelId = normalizeChannelId(input.announcementChannelId);
  validateTimes(
    input.startsAt,
    input.topicDeadline,
    input.songDeadline,
    input.endsAt,
  );
  return db.teamCourse.create({
    data: {
      name,
      announcementChannelId,
      startsAt: input.startsAt,
      topicDeadline: input.topicDeadline,
      songDeadline: input.songDeadline,
      endsAt: input.endsAt,
      createdAt: now,
      updatedAt: now,
    },
  });
}

export async function updateTeamCourse(
  courseId: string,
  input: UpdateTeamCourseInput,
  db: Db = prisma,
) {
  const now = input.now ?? new Date();
  const changes: Record<string, unknown> = {
    name: input.name === undefined ? undefined : normalizeName(input.name),
    announcementChannelId:
      input.announcementChannelId === undefined
        ? undefined
        : normalizeChannelId(input.announcementChannelId),
    startsAt: input.startsAt,
    topicDeadline: input.topicDeadline,
    songDeadline: input.songDeadline,
    endsAt: input.endsAt,
  };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete changes[key];
  }
  if (Object.keys(changes).length === 0) {
    validationError("At least one course field must be supplied.");
  }

  return db.$transaction(async (tx) => {
    const course = await tx.teamCourse.findUnique({ where: { id: courseId } });
    if (!course)
      throw new TeamCourseError("NOT_FOUND", "Team course not found.");
    if (TERMINAL_PHASES.includes(course.phase)) {
      throw new TeamCourseError(
        "COURSE_FINISHED",
        "Team course is already finished or cancelled.",
      );
    }
    for (const field of Object.keys(changes)) {
      if (!EDITABLE_FIELDS[course.phase].has(field)) {
        throw new TeamCourseError(
          "COURSE_NOT_EDITABLE",
          `Field ${field} cannot be edited during ${course.phase}.`,
        );
      }
    }

    const merged = {
      startsAt: (changes.startsAt as Date | undefined) ?? course.startsAt,
      topicDeadline:
        (changes.topicDeadline as Date | undefined) ?? course.topicDeadline,
      songDeadline:
        (changes.songDeadline as Date | undefined) ?? course.songDeadline,
      endsAt: (changes.endsAt as Date | undefined) ?? course.endsAt,
    };
    validateTimes(
      merged.startsAt,
      merged.topicDeadline,
      merged.songDeadline,
      merged.endsAt,
    );

    const timeChanged =
      changes.startsAt !== undefined ||
      changes.topicDeadline !== undefined ||
      changes.songDeadline !== undefined ||
      changes.endsAt !== undefined;
    const result = await tx.teamCourse.updateMany({
      where: { id: courseId, version: course.version },
      data: {
        ...(changes as Prisma.TeamCourseUpdateManyMutationInput),
        updatedAt: now,
        version: { increment: 1 },
        ...(timeChanged ? { blockedReason: null, blockedAt: null } : {}),
      },
    });
    if (result.count !== 1) {
      throw new TeamCourseError(
        "CONFLICT",
        "Team course changed concurrently; retry.",
      );
    }
    if (changes.announcementChannelId !== undefined) {
      await tx.teamAnnouncementJob.updateMany({
        where: { courseId, status: "PENDING" },
        data: { channelId: changes.announcementChannelId as string },
      });
    }
    return tx.teamCourse.findUniqueOrThrow({ where: { id: courseId } });
  });
}

export async function cancelTeamCourse(
  courseId: string,
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  return db.$transaction(async (tx) => {
    const course = await tx.teamCourse.findUnique({ where: { id: courseId } });
    if (!course)
      throw new TeamCourseError("NOT_FOUND", "Team course not found.");
    if (TERMINAL_PHASES.includes(course.phase)) {
      throw new TeamCourseError(
        "COURSE_FINISHED",
        "Team course is already finished or cancelled.",
      );
    }
    const updated = await tx.teamCourse.update({
      where: { id: courseId },
      data: {
        phase: "CANCELLED",
        cancelledAt: now,
        blockedReason: null,
        blockedAt: null,
        version: { increment: 1 },
        updatedAt: now,
      },
    });
    await tx.teamAnnouncementJob.updateMany({
      where: { courseId, status: "PENDING" },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    return updated;
  });
}

/**
 * Permanently remove a course and its course-scoped records. Global score
 * snapshots are retained. Prefer cancelTeamCourse when history should remain.
 */
export async function deleteTeamCourse(courseId: string, db: Db = prisma) {
  return db.$transaction(async (tx) => {
    const course = await tx.teamCourse.findUnique({ where: { id: courseId } });
    if (!course)
      throw new TeamCourseError("NOT_FOUND", "Team course not found.");
    await tx.teamCourse.update({
      where: { id: courseId },
      data: { selectedTopicId: null },
    });
    await tx.teamAnnouncementJob.deleteMany({ where: { courseId } });
    await tx.teamCoursePlayerResult.deleteMany({ where: { courseId } });
    await tx.teamCourseDraw.deleteMany({ where: { courseId } });
    await tx.teamSelectedSong.deleteMany({ where: { courseId } });
    await tx.teamSongProposal.deleteMany({ where: { courseId } });
    await tx.teamTopicProposal.deleteMany({ where: { courseId } });
    await tx.teamCourse.delete({ where: { id: courseId } });
  });
}

export async function listTeamCourses(
  options: { phase?: TeamCoursePhase } = {},
  db: Db = prisma,
) {
  return db.teamCourse.findMany({
    where: options.phase ? { phase: options.phase } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          topicProposals: true,
          songProposals: true,
          selectedSongs: true,
        },
      },
    },
  });
}

export async function getTeamCourse(courseId: string, db: Db = prisma) {
  const course = await db.teamCourse.findUnique({
    where: { id: courseId },
    include: {
      selectedTopic: true,
      selectedSongs: { orderBy: { position: "asc" } },
      draws: { orderBy: { createdAt: "asc" } },
      playerResults: { orderBy: [{ score: "desc" }, { playerName: "asc" }] },
      announcementJobs: { orderBy: { createdAt: "asc" } },
      topicProposals: { orderBy: { createdAt: "asc" } },
      songProposals: {
        orderBy: [{ proposerDiscordId: "asc" }, { slot: "asc" }],
      },
    },
  });
  if (!course) throw new TeamCourseError("NOT_FOUND", "Team course not found.");
  return course;
}

async function lockCourseForProposalRemoval(
  tx: Prisma.TransactionClient,
  courseId: string,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "team_courses" WHERE "id" = ${courseId} FOR UPDATE
  `;
  if (rows.length === 0) {
    throw new TeamCourseError("NOT_FOUND", "Team course not found.");
  }
  return tx.teamCourse.findUniqueOrThrow({ where: { id: courseId } });
}

/** Administrator removal of one topic proposal. Draw snapshots are retained. */
export async function deleteTopicProposal(
  courseId: string,
  proposalId: string,
  db: Db = prisma,
) {
  return db.$transaction(async (tx) => {
    const course = await lockCourseForProposalRemoval(tx, courseId);
    if (course.phase !== "TOPIC_PROPOSALS") {
      throw new TeamCourseError(
        "COURSE_NOT_EDITABLE",
        "主題提案已定案或不在可移除階段，無法移除。",
      );
    }
    const proposal = await tx.teamTopicProposal.findFirst({
      where: { id: proposalId, courseId },
    });
    if (!proposal) {
      throw new TeamCourseError("NOT_FOUND", "Topic proposal not found.");
    }
    await tx.teamTopicProposal.delete({ where: { id: proposal.id } });
    await tx.teamCourse.update({
      where: { id: courseId },
      data: { version: { increment: 1 } },
    });
    return proposal;
  });
}

/** Administrator removal of one song entry from a member ballot. */
export async function deleteSongProposal(
  courseId: string,
  proposalId: string,
  db: Db = prisma,
) {
  return db.$transaction(async (tx) => {
    const course = await lockCourseForProposalRemoval(tx, courseId);
    if (course.phase !== "SONG_PROPOSALS") {
      throw new TeamCourseError(
        "COURSE_NOT_EDITABLE",
        "課題曲提案已定案或不在可移除階段，無法移除。",
      );
    }
    const proposal = await tx.teamSongProposal.findFirst({
      where: { id: proposalId, courseId },
    });
    if (!proposal) {
      throw new TeamCourseError("NOT_FOUND", "Song proposal not found.");
    }
    await tx.teamSongProposal.delete({ where: { id: proposal.id } });
    await tx.teamCourse.update({
      where: { id: courseId },
      data: { version: { increment: 1 } },
    });
    return proposal;
  });
}
