import type {
  chunithmDifficulty,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  type CatalogSongSummary,
  lookupCatalogSongs,
} from "@/services/teamCourses/catalog";
import {
  TeamCourseError,
  validationError,
} from "@/services/teamCourses/errors";
import {
  cleanText,
  normalizeTopicText,
} from "@/services/teamCourses/normalize";

type Db = PrismaClient | Prisma.TransactionClient;

const DIFFICULTIES: chunithmDifficulty[] = ["BAS", "ADV", "EXP", "MAS", "ULT"];

function normalizeDiscordId(discordId: string): string {
  const cleaned = discordId.trim();
  if (!/^\d{5,32}$/.test(cleaned)) validationError("Invalid Discord user ID.");
  return cleaned;
}

async function lockOpenCourse(
  tx: Prisma.TransactionClient,
  courseId: string,
  expectedPhase: "TOPIC_PROPOSALS" | "SONG_PROPOSALS",
  now: Date,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "team_courses" WHERE "id" = ${courseId} FOR UPDATE
  `;
  if (rows.length === 0)
    throw new TeamCourseError("NOT_FOUND", "Team course not found.");
  const course = await tx.teamCourse.findUniqueOrThrow({
    where: { id: courseId },
  });
  const deadline =
    expectedPhase === "TOPIC_PROPOSALS"
      ? course.topicDeadline
      : course.songDeadline;
  if (course.phase !== expectedPhase || now >= deadline) {
    throw new TeamCourseError(
      "PROPOSAL_CLOSED",
      expectedPhase === "TOPIC_PROPOSALS"
        ? "Topic proposals are not open for this course."
        : "Song proposals are not open for this course.",
    );
  }
  return course;
}

export async function submitTopicProposal(
  input: {
    courseId: string;
    proposerDiscordId: string;
    text: string;
    now?: Date;
  },
  db: Db = prisma,
) {
  const now = input.now ?? new Date();
  const proposerDiscordId = normalizeDiscordId(input.proposerDiscordId);
  let text: string;
  try {
    text = cleanText(input.text, 200, "Topic");
  } catch (error) {
    validationError(error instanceof Error ? error.message : "Invalid topic.");
  }
  const normalizedText = normalizeTopicText(text);
  if (!normalizedText) validationError("Topic is empty after normalization.");

  return db.$transaction(async (tx) => {
    const course = await lockOpenCourse(
      tx,
      input.courseId,
      "TOPIC_PROPOSALS",
      now,
    );
    return tx.teamTopicProposal.upsert({
      where: {
        courseId_proposerDiscordId: {
          courseId: course.id,
          proposerDiscordId,
        },
      },
      create: {
        courseId: course.id,
        proposerDiscordId,
        text,
        normalizedText,
        createdAt: now,
        updatedAt: now,
      },
      update: { text, normalizedText, updatedAt: now },
    });
  });
}

export type SongBallotEntry = {
  chunirecId: string;
  difficulty: chunithmDifficulty;
};

export type SongLookup = (ids: string[]) => Promise<CatalogSongSummary[]>;

export async function submitSongBallot(
  input: {
    courseId: string;
    proposerDiscordId: string;
    songs: SongBallotEntry[];
    now?: Date;
  },
  db: Db = prisma,
  lookupSongs: SongLookup = lookupCatalogSongs,
) {
  const now = input.now ?? new Date();
  const proposerDiscordId = normalizeDiscordId(input.proposerDiscordId);
  if (input.songs.length < 1 || input.songs.length > 3) {
    validationError("A song ballot must contain between 1 and 3 songs.");
  }
  const seen = new Set<string>();
  for (const entry of input.songs) {
    const id = entry.chunirecId.trim();
    if (!id || id.length > 100 || seen.has(id)) {
      validationError("Song IDs in a ballot must be non-empty and unique.");
    }
    if (!DIFFICULTIES.includes(entry.difficulty)) {
      validationError(`Unsupported difficulty: ${entry.difficulty}`);
    }
    seen.add(id);
  }

  const ids = input.songs.map((entry) => entry.chunirecId.trim());
  const catalog = new Map(
    (await lookupSongs(ids)).map((song) => [song.chunirecId, song]),
  );
  const resolved = input.songs.map((entry) => {
    const id = entry.chunirecId.trim();
    const song = catalog.get(id);
    if (!song) {
      throw new TeamCourseError(
        "SONG_NOT_FOUND",
        `Song ${id} was not found in the catalog.`,
      );
    }
    if (!song.difficulties.includes(entry.difficulty)) {
      throw new TeamCourseError(
        "SONG_DIFFICULTY_UNAVAILABLE",
        `${song.title} does not have difficulty ${entry.difficulty}.`,
      );
    }
    let title: string;
    try {
      title = cleanText(song.title, 200, "Song title");
    } catch (error) {
      validationError(
        error instanceof Error ? error.message : "Invalid song title.",
      );
    }
    const artist =
      song.artist.trim().replace(/\s+/g, " ").slice(0, 200) || "Unknown";
    return {
      chunirecId: song.chunirecId,
      title,
      artist,
      difficulty: entry.difficulty,
    };
  });

  return db.$transaction(async (tx) => {
    const course = await lockOpenCourse(
      tx,
      input.courseId,
      "SONG_PROPOSALS",
      now,
    );
    await tx.teamSongProposal.deleteMany({
      where: { courseId: course.id, proposerDiscordId },
    });
    await tx.teamSongProposal.createMany({
      data: resolved.map((song, index) => ({
        courseId: course.id,
        proposerDiscordId,
        slot: index + 1,
        chunirecId: song.chunirecId,
        title: song.title,
        artist: song.artist,
        difficulty: song.difficulty,
        createdAt: now,
        updatedAt: now,
      })),
    });
    return tx.teamSongProposal.findMany({
      where: { courseId: course.id, proposerDiscordId },
      orderBy: { slot: "asc" },
    });
  });
}

export async function getMemberSubmission(
  courseId: string,
  proposerDiscordId: string,
  db: Db = prisma,
) {
  const proposer = normalizeDiscordId(proposerDiscordId);
  const [topic, songs] = await Promise.all([
    db.teamTopicProposal.findUnique({
      where: {
        courseId_proposerDiscordId: { courseId, proposerDiscordId: proposer },
      },
    }),
    db.teamSongProposal.findMany({
      where: { courseId, proposerDiscordId: proposer },
      orderBy: { slot: "asc" },
    }),
  ]);
  return { topic, songs };
}
