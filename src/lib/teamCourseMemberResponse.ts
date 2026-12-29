import { resolveDiscordDisplayNames } from "@/services/discord/displayNames";
import { getMemberProposalState } from "@/services/teamCourses";

/** Shared member response: own editable state plus all visible proposals. */
export async function getMemberProposalResponse(
  courseId: string,
  memberDiscordId: string,
) {
  const state = await getMemberProposalState(courseId, memberDiscordId);
  const userIds = [
    ...state.allTopics.map((proposal) => proposal.proposerDiscordId),
    ...state.allSongs.map((proposal) => proposal.proposerDiscordId),
  ];
  return {
    ...state,
    discordDisplayNames: await resolveDiscordDisplayNames(userIds),
  };
}
