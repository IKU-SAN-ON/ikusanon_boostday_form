import type { TeamCoursePhase } from "@/generated/prisma/client";

export const TEAM_COURSE_TIMEZONE =
  process.env.TEAM_COURSE_TIMEZONE ?? "Asia/Taipei";

export const PHASE_LABELS: Record<TeamCoursePhase, string> = {
  SCHEDULED: "未開始",
  TOPIC_PROPOSALS: "主題",
  SONG_PROPOSALS: "課題曲",
  ACTIVE: "進行中",
  COMPLETED: "結束",
  CANCELLED: "取消",
};

export const PHASE_BADGE_CLASSES: Record<TeamCoursePhase, string> = {
  SCHEDULED: "badge-ghost",
  TOPIC_PROPOSALS: "badge-info",
  SONG_PROPOSALS: "badge-secondary",
  ACTIVE: "badge-primary",
  COMPLETED: "badge-success",
  CANCELLED: "badge-error",
};

export const DIFFICULTY_LABELS: Record<string, string> = {
  BAS: "BASIC",
  ADV: "ADVANCED",
  EXP: "EXPERT",
  MAS: "MASTER",
  ULT: "ULTIMA",
};

export function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: TEAM_COURSE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);
}

export function formatProposer(discordId: string): string {
  return `<@${discordId}>`;
}
