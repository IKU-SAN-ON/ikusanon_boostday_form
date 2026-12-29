export type ProposalKind = "TOPIC" | "SONGS";

export type SongChoice = {
  chunirecId: string;
  title: string;
  artist: string;
  difficulties: string[];
};

export type MemberSongProposal = SongChoice & {
  slot: number;
  difficulty: string;
};

export type AvailableTeamCourse = {
  id: string;
  name: string;
  kind: ProposalKind;
  deadline: string;
  submission:
    | { kind: "TOPIC"; text: string; updatedAt: string }
    | {
        kind: "SONGS";
        songs: {
          slot: number;
          chunirecId: string;
          title: string;
          artist: string;
          difficulty: string;
        }[];
      }
    | null;
};

export type MemberTopicProposal = {
  id: string;
  proposerDiscordId: string;
  text: string;
  updatedAt: string;
};

export type MemberSongProposalListItem = {
  id: string;
  proposerDiscordId: string;
  slot: number;
  chunirecId: string;
  title: string;
  artist: string;
  difficulty: string;
  updatedAt: string;
};

export type MemberProposalState = {
  course: {
    id: string;
    name: string;
    phase: string;
    blockedReason: string | null;
  };
  kind: ProposalKind | null;
  deadline: string | null;
  canEdit: boolean;
  topic: string | null;
  songs: MemberSongProposal[];
  allTopics: MemberTopicProposal[];
  allSongs: MemberSongProposalListItem[];
  discordDisplayNames: Record<string, string>;
};
