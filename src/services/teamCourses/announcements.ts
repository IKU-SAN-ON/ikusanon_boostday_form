import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  type DiscordEmbedPayload,
  sendDiscordMessage,
} from "@/services/discord/botApi";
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

function escapeMarkdown(value: unknown): string {
  return (
    String(value ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/[*_`~|>#[\]()]/g, "\\$&")
      // Break URL detection so user text cannot create clickable links.
      .replace(/:\/\//g, ":\u200b//")
      .replace(/www\./gi, "www\u200b.")
  );
}

function timestamp(value: unknown): string {
  const parsed = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isNaN(parsed)
    ? String(value ?? "")
    : `<t:${Math.floor(parsed / 1000)}:F>`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function truncate(value: string, max = 1024): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

type AnnouncementKind =
  | "START"
  | "TOPIC_RESULT"
  | "SONGS_SELECTED"
  | "FINISHED";

export function buildAnnouncementEmbed(
  kind: AnnouncementKind,
  payload: Record<string, unknown>,
): DiscordEmbedPayload {
  const name = escapeMarkdown(payload.name ?? "課題");

  if (kind === "START") {
    return {
      title: `課題開始：${name}`,
      description:
        "新的團隊課題開始接受主題提案了！大家可以使用`/team-course browse`指令查看和提出主題。",
      color: 0x3498db,
      fields: [
        {
          name: "主題提案截止時間",
          value: timestamp(payload.topicDeadline),
          inline: false,
        },
        {
          name: "課題曲提案截止時間",
          value: timestamp(payload.songDeadline),
          inline: false,
        },
        {
          name: "課題結束時間",
          value: timestamp(payload.endsAt),
          inline: false,
        },
      ],
    };
  }

  if (kind === "TOPIC_RESULT") {
    return {
      title: `${name}主題提案截止`,
      description: `抽到的主題是：**${escapeMarkdown(payload.topic)}**\n現在可以提出課題曲提案了！大家可以使用\`/team-course browse\`指令查看和提出課題曲。`,
      color: 0x9b59b6,
      fields: [
        {
          name: "課題曲提案截止時間",
          value: timestamp(payload.songDeadline),
          inline: false,
        },
      ],
    };
  }

  if (kind === "SONGS_SELECTED") {
    const songs = Array.isArray(payload.songs) ? payload.songs : [];
    const fields = songs.slice(0, 3).map((raw, index) => {
      const song = asRecord(raw);
      const position = Number(song.position ?? index + 1);
      const artist = song.artist ? `\n${escapeMarkdown(song.artist)}` : "";
      return {
        name: `第${position}首`,
        value: truncate(
          `**${escapeMarkdown(song.title)}** — ${escapeMarkdown(song.difficulty)}`,
        ),
        inline: false,
      };
    });
    return {
      title: `課題曲抽選結果：${name}`,
      description: "以下是本次課題的課題曲！",
      color: 0x2ecc71,
      fields: [
        ...fields,
        {
          name: "課題結束時間",
          value: timestamp(payload.endsAt),
          inline: false,
        },
      ],
    };
  }

  const rawScores = Array.isArray(payload.scores) ? payload.scores : [];
  const rows = rawScores
    .map((raw) => {
      const row = asRecord(raw);
      return {
        name: String(row.name ?? ""),
        score: Number(row.score ?? row.points ?? row.final ?? 0),
      };
    })
    .filter((row) => row.name);
  const winner = String(payload.winner ?? "");
  const winnerScore = Number(
    payload.winnerScore ??
      payload.winnerPoints ??
      rows.find((row) => row.name === winner)?.score ??
      0,
  );
  const totalScore = Number(
    payload.totalScore ??
      payload.totalPoints ??
      rows.reduce((sum, row) => sum + row.score, 0),
  );
  const scoreLines = rows
    .map((row) => `${escapeMarkdown(row.name)}: ${row.score} 分`)
    .join("\n");

  return {
    title: `🏆 課題結束：${name}`,
    description: `恭喜 **${escapeMarkdown(winner)}** 中獎！`,
    color: 0xf1c40f,
    fields: [
      {
        name: "得獎者分數",
        value: `${winnerScore} 分（總分 ${totalScore}）`,
        inline: false,
      },
      {
        name: "分數列表",
        value: scoreLines ? truncate(scoreLines) : "無資料",
        inline: false,
      },
    ],
  };
}

export type AnnouncementSender = (
  channelId: string,
  embed: DiscordEmbedPayload,
) => Promise<string>;

export async function deliverDueAnnouncements(
  options: {
    now?: Date;
    limit?: number;
    send?: AnnouncementSender;
  } = {},
  db: Db = prisma,
) {
  const now = options.now ?? new Date();
  const send = options.send ?? sendDiscordMessage;
  const jobs = await listDueAnnouncementJobs(
    { now, limit: options.limit ?? 20 },
    db,
  );
  let sent = 0;
  let failed = 0;
  const errors: { jobId: string; message: string }[] = [];

  for (const job of jobs) {
    try {
      const embed = buildAnnouncementEmbed(job.kind, asRecord(job.payload));
      const messageId = await send(job.channelId, embed);
      await markAnnouncementJobSent(job.id, messageId, { now }, db);
      sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await recordAnnouncementFailure(job.id, message, { now }, db);
      } catch (recordError) {
        console.error("Failed to record announcement failure:", recordError);
      }
      errors.push({ jobId: job.id, message });
      failed += 1;
    }
  }
  return { sent, failed, errors };
}
