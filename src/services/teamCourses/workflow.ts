import type {
  chunithmDifficulty,
  Prisma,
  PrismaClient,
  TeamAnnouncementKind,
  TeamCourse,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  chooseDifficulty,
  chooseUniform,
  chooseWeighted,
  DRAW_ALGORITHM_VERSION,
  type DrawCandidate,
  newDrawSeed,
  songDraw,
} from "@/services/teamCourses/draw";
import { TeamCourseError } from "@/services/teamCourses/errors";
import {
  normalizeTeamScores,
  type TeamScore,
} from "@/services/teamCourses/scores";

type Tx = Prisma.TransactionClient;

async function lockCourse(tx: Tx, courseId: string): Promise<TeamCourse> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "team_courses" WHERE "id" = ${courseId} FOR UPDATE
  `;
  if (rows.length === 0)
    throw new TeamCourseError("NOT_FOUND", "Team course not found.");
  return tx.teamCourse.findUniqueOrThrow({ where: { id: courseId } });
}

async function createAnnouncementJob(
  tx: Tx,
  course: TeamCourse,
  kind: TeamAnnouncementKind,
  payload: Prisma.InputJsonValue,
  now: Date,
) {
  await tx.teamAnnouncementJob.create({
    data: {
      courseId: course.id,
      kind,
      channelId: course.announcementChannelId,
      payload,
      nextAttemptAt: now,
      createdAt: now,
    },
  });
}

async function blockCourse(
  tx: Tx,
  course: TeamCourse,
  reason: string,
  now: Date,
): Promise<TeamCourse> {
  return tx.teamCourse.update({
    where: { id: course.id },
    data: {
      blockedReason: reason,
      blockedAt: now,
      version: { increment: 1 },
      updatedAt: now,
    },
  });
}

async function startCourse(
  tx: Tx,
  course: TeamCourse,
  now: Date,
): Promise<TeamCourse> {
  const updated = await tx.teamCourse.update({
    where: { id: course.id },
    data: {
      phase: "TOPIC_PROPOSALS",
      version: { increment: 1 },
      updatedAt: now,
    },
  });
  await createAnnouncementJob(
    tx,
    updated,
    "START",
    {
      courseId: updated.id,
      name: updated.name,
      startsAt: updated.startsAt.toISOString(),
      topicDeadline: updated.topicDeadline.toISOString(),
      songDeadline: updated.songDeadline.toISOString(),
      endsAt: updated.endsAt.toISOString(),
    },
    now,
  );
  return updated;
}

async function chooseTopic(
  tx: Tx,
  course: TeamCourse,
  now: Date,
): Promise<TeamCourse> {
  const proposals = await tx.teamTopicProposal.findMany({
    where: { courseId: course.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (proposals.length === 0) {
    return blockCourse(tx, course, "沒有主題提案。請延長主題截止時間。", now);
  }

  type TopicGroup = { key: string; text: string; proposalIds: string[] };
  const groups = new Map<string, TopicGroup>();
  for (const proposal of proposals) {
    const group = groups.get(proposal.normalizedText) ?? {
      key: proposal.normalizedText,
      text: proposal.text,
      proposalIds: [],
    };
    group.proposalIds.push(proposal.id);
    groups.set(proposal.normalizedText, group);
  }
  const candidates: DrawCandidate<TopicGroup>[] = [...groups.values()].map(
    (group) => ({
      key: group.key,
      label: group.text,
      weight: 1,
      payload: group,
    }),
  );
  const seed = newDrawSeed();
  const chosen = chooseUniform(candidates, seed, "topic");
  const snapshot = [...groups.values()];
  const selected = chosen.payload;
  if (!selected) throw new Error("Topic draw candidate had no payload.");

  await tx.teamCourseDraw.create({
    data: {
      courseId: course.id,
      phase: "TOPIC",
      seed,
      algorithmVersion: DRAW_ALGORITHM_VERSION,
      candidates: snapshot as unknown as Prisma.InputJsonValue,
      result: {
        text: selected.text,
        key: selected.key,
        proposalId: selected.proposalIds[0],
      },
      createdAt: now,
    },
  });
  const updated = await tx.teamCourse.update({
    where: { id: course.id },
    data: {
      phase: "SONG_PROPOSALS",
      selectedTopicId: selected.proposalIds[0],
      blockedReason: null,
      blockedAt: null,
      version: { increment: 1 },
      updatedAt: now,
    },
  });
  await createAnnouncementJob(
    tx,
    updated,
    "TOPIC_RESULT",
    {
      courseId: updated.id,
      name: updated.name,
      topic: selected.text,
      seed,
      songDeadline: updated.songDeadline.toISOString(),
    },
    now,
  );
  return updated;
}

async function chooseSongs(
  tx: Tx,
  course: TeamCourse,
  now: Date,
): Promise<TeamCourse> {
  const proposals = await tx.teamSongProposal.findMany({
    where: { courseId: course.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  type SongGroup = {
    key: string;
    title: string;
    artist: string;
    supporters: Set<string>;
    difficulties: Record<string, number>;
  };
  const groups = new Map<string, SongGroup>();
  for (const proposal of proposals) {
    const group = groups.get(proposal.chunirecId) ?? {
      key: proposal.chunirecId,
      title: proposal.title,
      artist: proposal.artist,
      supporters: new Set<string>(),
      difficulties: {},
    };
    group.supporters.add(proposal.proposerDiscordId);
    group.difficulties[proposal.difficulty] =
      (group.difficulties[proposal.difficulty] ?? 0) + 1;
    groups.set(proposal.chunirecId, group);
  }
  if (groups.size < 3) {
    return blockCourse(
      tx,
      course,
      `不重複的歌曲只有 ${groups.size} 首，至少需要 3 首。請延長歌曲截止時間。`,
      now,
    );
  }

  const candidates = [...groups.values()].map((group) => ({
    key: group.key,
    label: group.title,
    weight: group.supporters.size,
    payload: group,
  }));
  const seed = newDrawSeed();
  const chosen = songDraw(candidates, 3, seed);
  const selectedSongs = chosen.map((candidate, index) => {
    const group = candidate.payload;
    if (!group) throw new Error("Song draw candidate had no payload.");
    const difficulty = chooseDifficulty(
      group.difficulties,
      seed,
      group.key,
    ) as chunithmDifficulty;
    return {
      position: index + 1,
      chunirecId: group.key,
      title: group.title,
      artist: group.artist,
      difficulty,
      voteCount: group.supporters.size,
      difficultyVotes: group.difficulties,
    };
  });
  const candidateSnapshot = [...groups.values()].map((group) => ({
    key: group.key,
    title: group.title,
    artist: group.artist,
    weight: group.supporters.size,
    difficulties: group.difficulties,
  }));

  await tx.teamSelectedSong.createMany({
    data: selectedSongs.map((song) => ({
      courseId: course.id,
      ...song,
      difficultyVotes: song.difficultyVotes as Prisma.InputJsonValue,
      createdAt: now,
    })),
  });
  await tx.teamCourseDraw.create({
    data: {
      courseId: course.id,
      phase: "SONGS",
      seed,
      algorithmVersion: DRAW_ALGORITHM_VERSION,
      candidates: candidateSnapshot as unknown as Prisma.InputJsonValue,
      result: selectedSongs as unknown as Prisma.InputJsonValue,
      createdAt: now,
    },
  });

  const updated = await tx.teamCourse.update({
    where: { id: course.id },
    data: {
      phase: "ACTIVE",
      activatedAt: now,
      blockedReason: null,
      blockedAt: null,
      version: { increment: 1 },
      updatedAt: now,
    },
  });
  await createAnnouncementJob(
    tx,
    updated,
    "SONGS_SELECTED",
    {
      courseId: updated.id,
      name: updated.name,
      songs: selectedSongs,
      seed,
      endsAt: updated.endsAt.toISOString(),
    },
    now,
  );
  return updated;
}

async function finishCourse(
  tx: Tx,
  course: TeamCourse,
  now: Date,
  scores: TeamScore[],
): Promise<TeamCourse> {
  const rows = scores.map((entry) => ({
    name: entry.playerName,
    score: entry.score,
  }));
  const totalScore = rows.reduce((sum, row) => sum + row.score, 0);
  const candidates = rows.map((row) => ({
    key: row.name,
    label: row.name,
    weight: row.score,
    payload: row,
  }));
  const seed = newDrawSeed();
  const result = chooseWeighted(candidates, seed, "winner", {
    allowZeroFallback: true,
  });
  const winner = result.candidate.payload;
  if (!winner) throw new Error("Winner draw candidate had no payload.");
  const orderedScores = [...rows].sort(
    (a, b) => b.score - a.score || a.name.localeCompare(b.name),
  );

  await tx.teamCourseDraw.create({
    data: {
      courseId: course.id,
      phase: "WINNER",
      seed,
      algorithmVersion: DRAW_ALGORITHM_VERSION,
      candidates: orderedScores as unknown as Prisma.InputJsonValue,
      result: {
        winner: winner.name,
        score: winner.score,
        totalScore,
        usedZeroFallback: result.usedZeroFallback,
      },
      createdAt: now,
    },
  });
  await tx.teamCoursePlayerResult.createMany({
    data: orderedScores.map((row) => ({
      courseId: course.id,
      playerName: row.name,
      score: row.score,
      isWinner: row.name === winner.name,
      createdAt: now,
    })),
  });
  const updated = await tx.teamCourse.update({
    where: { id: course.id },
    data: {
      phase: "COMPLETED",
      winnerName: winner.name,
      winnerPoints: winner.score,
      completedAt: now,
      blockedReason: null,
      blockedAt: null,
      version: { increment: 1 },
      updatedAt: now,
    },
  });
  await createAnnouncementJob(
    tx,
    updated,
    "FINISHED",
    {
      courseId: updated.id,
      name: updated.name,
      winner: winner.name,
      winnerScore: winner.score,
      totalScore,
      usedZeroFallback: result.usedZeroFallback,
      scores: orderedScores,
      seed,
    },
    now,
  );
  return updated;
}

export type AdvanceResult = {
  course: TeamCourse;
  transitioned: boolean;
};

export async function advanceTeamCourse(
  courseId: string,
  options: { now?: Date; force?: boolean } = {},
  db: PrismaClient = prisma,
): Promise<AdvanceResult> {
  const now = options.now ?? new Date();
  const force = options.force ?? false;
  return db.$transaction(async (tx) => {
    const course = await lockCourse(tx, courseId);
    if (
      (!force && course.blockedReason) ||
      course.phase === "COMPLETED" ||
      course.phase === "CANCELLED"
    ) {
      return { course, transitioned: false };
    }
    if (course.phase === "SCHEDULED" && (force || course.startsAt <= now)) {
      return { course: await startCourse(tx, course, now), transitioned: true };
    }
    if (
      course.phase === "TOPIC_PROPOSALS" &&
      (force || course.topicDeadline <= now)
    ) {
      return { course: await chooseTopic(tx, course, now), transitioned: true };
    }
    if (
      course.phase === "SONG_PROPOSALS" &&
      (force || course.songDeadline <= now)
    ) {
      return { course: await chooseSongs(tx, course, now), transitioned: true };
    }
    return { course, transitioned: false };
  });
}

/** Force the next phase transition, ignoring deadlines and a prior block. */
export async function forceAdvanceTeamCourse(
  courseId: string,
  options: { now?: Date } = {},
  db: PrismaClient = prisma,
): Promise<AdvanceResult> {
  return advanceTeamCourse(courseId, { ...options, force: true }, db);
}

/**
 * Complete an ACTIVE course using scores fetched at draw time. All-zero scores
 * are valid and select a winner uniformly; malformed or empty scores throw.
 */
export async function completeTeamCourse(
  courseId: string,
  rawScores: Record<string, unknown>,
  options: { now?: Date; force?: boolean } = {},
  db: PrismaClient = prisma,
): Promise<AdvanceResult> {
  const now = options.now ?? new Date();
  const force = options.force ?? false;
  const scores = normalizeTeamScores(rawScores);
  return db.$transaction(async (tx) => {
    const course = await lockCourse(tx, courseId);
    if (course.phase !== "ACTIVE" || (!force && course.endsAt > now)) {
      return { course, transitioned: false };
    }
    return {
      course: await finishCourse(tx, course, now, scores),
      transitioned: true,
    };
  });
}

export type AdvanceDueSummary = {
  advanced: number;
  failures: { courseId: string; message: string }[];
};

async function dueCourseIds(now: Date, db: PrismaClient): Promise<string[]> {
  const rows = await db.teamCourse.findMany({
    where: {
      blockedReason: null,
      OR: [
        { phase: "SCHEDULED", startsAt: { lte: now } },
        { phase: "TOPIC_PROPOSALS", topicDeadline: { lte: now } },
        { phase: "SONG_PROPOSALS", songDeadline: { lte: now } },
      ],
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => row.id);
}

/**
 * Advance every due course, including phases that become due because an
 * earlier phase ran late. A failure is reported without rolling back other
 * courses and is not retried repeatedly within the same tick.
 */
export async function advanceDueTeamCourses(
  options: { now?: Date } = {},
  db: PrismaClient = prisma,
): Promise<AdvanceDueSummary> {
  const now = options.now ?? new Date();
  const failed = new Set<string>();
  const summary: AdvanceDueSummary = { advanced: 0, failures: [] };
  while (true) {
    const due = (await dueCourseIds(now, db)).filter((id) => !failed.has(id));
    if (due.length === 0) break;
    let progressed = 0;
    for (const courseId of due) {
      try {
        const result = await advanceTeamCourse(courseId, { now }, db);
        if (result.transitioned) {
          summary.advanced += 1;
          progressed += 1;
        }
      } catch (error) {
        failed.add(courseId);
        summary.failures.push({
          courseId,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (progressed === 0) break;
  }
  return summary;
}
