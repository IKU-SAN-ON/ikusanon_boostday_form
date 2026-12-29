import type { Prisma } from "@/generated/prisma/client";

type Jsonified<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonified<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonified<T[K]> }
      : T;

export type TeamCourseSummaryDto = Jsonified<
  Prisma.TeamCourseGetPayload<{
    include: {
      _count: {
        select: {
          topicProposals: true;
          songProposals: true;
          selectedSongs: true;
        };
      };
    };
  }>
>;

type TeamCourseDetailData = Jsonified<
  Prisma.TeamCourseGetPayload<{
    include: {
      selectedTopic: true;
      selectedSongs: true;
      draws: true;
      playerResults: true;
      announcementJobs: true;
      topicProposals: true;
      songProposals: true;
    };
  }>
>;

export type TeamCourseDetailDto = TeamCourseDetailData & {
  discordDisplayNames: Record<string, string>;
};
