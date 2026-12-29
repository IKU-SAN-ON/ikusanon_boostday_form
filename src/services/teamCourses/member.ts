import type {
  Prisma,
  PrismaClient,
  TeamCoursePhase,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { lookupCatalogSongs } from "@/services/teamCourses/catalog";
import { TeamCourseError } from "@/services/teamCourses/errors";

type Db = PrismaClient | Prisma.TransactionClient;

export type ProposalKind = "TOPIC" | "SONGS";

function proposalKind(phase: TeamCoursePhase): ProposalKind | null {
  if (phase === "TOPIC_PROPOSALS") return "TOPIC";
  if (phase === "SONG_PROPOSALS") return "SONGS";
  return null;
}

function deadlineFor(
  phase: TeamCoursePhase,
  course: { topicDeadline: Date; songDeadline: Date },
): Date | null {
  if (phase === "TOPIC_PROPOSALS") return course.topicDeadline;
  if (phase === "SONG_PROPOSALS") return course.songDeadline;
  return null;
}

/** Courses this member can currently submit a topic or song ballot for. */
export async function listAvailableTeamCourses(
  memberDiscordId: string,
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const courses = await db.teamCourse.findMany({
    where: {
      blockedReason: null,
      OR: [
        { phase: "TOPIC_PROPOSALS", topicDeadline: { gt: now } },
        { phase: "SONG_PROPOSALS", songDeadline: { gt: now } },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      phase: true,
      topicDeadline: true,
      songDeadline: true,
      topicProposals: {
        where: { proposerDiscordId: memberDiscordId },
        select: { text: true, updatedAt: true },
      },
      songProposals: {
        where: { proposerDiscordId: memberDiscordId },
        orderBy: { slot: "asc" },
        select: {
          slot: true,
          chunirecId: true,
          title: true,
          artist: true,
          difficulty: true,
        },
      },
    },
  });

  return courses.flatMap((course) => {
    const kind = proposalKind(course.phase);
    const deadline = deadlineFor(course.phase, course);
    if (!kind || !deadline) return [];
    const topic = course.topicProposals[0];
    return [
      {
        id: course.id,
        name: course.name,
        kind,
        deadline,
        submission:
          kind === "TOPIC"
            ? topic
              ? {
                  kind: "TOPIC" as const,
                  text: topic.text,
                  updatedAt: topic.updatedAt,
                }
              : null
            : course.songProposals.length > 0
              ? { kind: "SONGS" as const, songs: course.songProposals }
              : null,
      },
    ];
  });
}

/** Current course state and this member's own editable submission. */
export async function getMemberProposalState(
  courseId: string,
  memberDiscordId: string,
  options: { now?: Date } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const course = await db.teamCourse.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      name: true,
      phase: true,
      topicDeadline: true,
      songDeadline: true,
      blockedReason: true,
      topicProposals: {
        where: { proposerDiscordId: memberDiscordId },
        select: { text: true, updatedAt: true },
      },
      songProposals: {
        where: { proposerDiscordId: memberDiscordId },
        orderBy: { slot: "asc" },
        select: {
          slot: true,
          chunirecId: true,
          title: true,
          artist: true,
          difficulty: true,
        },
      },
    },
  });
  if (!course) throw new TeamCourseError("NOT_FOUND", "Team course not found.");

  const kind = proposalKind(course.phase);
  const deadline = deadlineFor(course.phase, course);
  const topic = course.topicProposals[0];
  const canEdit =
    kind !== null &&
    deadline !== null &&
    course.blockedReason === null &&
    now < deadline;

  const [catalogSongs, allTopics, allSongs] = await Promise.all([
    lookupCatalogSongs(
      course.songProposals.map((song) => song.chunirecId),
      db,
    ),
    db.teamTopicProposal.findMany({
      where: { courseId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        proposerDiscordId: true,
        text: true,
        updatedAt: true,
      },
    }),
    db.teamSongProposal.findMany({
      where: { courseId },
      orderBy: [{ proposerDiscordId: "asc" }, { slot: "asc" }, { id: "asc" }],
      select: {
        id: true,
        proposerDiscordId: true,
        slot: true,
        chunirecId: true,
        title: true,
        artist: true,
        difficulty: true,
        updatedAt: true,
      },
    }),
  ]);
  const catalog = new Map(catalogSongs.map((song) => [song.chunirecId, song]));
  return {
    course: {
      id: course.id,
      name: course.name,
      phase: course.phase,
      blockedReason: course.blockedReason,
    },
    kind,
    deadline,
    canEdit,
    topic: topic?.text ?? null,
    songs: course.songProposals.map((song) => ({
      ...song,
      difficulties: catalog.get(song.chunirecId)?.difficulties ?? [
        song.difficulty,
      ],
    })),
    allTopics,
    allSongs,
  };
}
