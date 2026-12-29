import assert from "node:assert/strict";
import test from "node:test";

const runIntegration = process.env.TEAM_COURSE_INTEGRATION_TEST === "1";

function at(day: number, hour = 10): Date {
  return new Date(Date.UTC(2026, 0, day, hour, 0, 0));
}

test("team course workflow draws songs and completes using scores fetched at draw time", {
  skip: !runIntegration,
}, async () => {
  const { prisma } = await import("../src/lib/prisma");
  const services = await import("../src/services/teamCourses");

  await prisma.teamAnnouncementJob.deleteMany();
  await prisma.teamCoursePlayerResult.deleteMany();
  await prisma.teamCourseDraw.deleteMany();
  await prisma.teamSelectedSong.deleteMany();
  await prisma.teamSongProposal.deleteMany();
  await prisma.teamTopicProposal.deleteMany();
  await prisma.teamCourse.deleteMany();
  await prisma.chunithmSongDiff.deleteMany();
  await prisma.chunithmSong.deleteMany();

  for (const index of [1, 2, 3]) {
    await prisma.chunithmSong.create({
      data: {
        title: `Song ${index}`,
        artist: "Artist",
        genre: "Genre",
        chunirec_id: `song-${index}`,
        search_terms: `song ${index}`,
        diffs: {
          create: (["BAS", "EXP", "MAS"] as const).map((difficulty) => ({
            difficulty,
            const: 10,
            notes: 100,
            unknown: false,
          })),
        },
      },
    });
  }

  const course = await services.createTeamCourse({
    name: "Integration course",
    announcementChannelId: "123456789",
    startsAt: at(1, 9),
    topicDeadline: at(2, 10),
    songDeadline: at(3, 10),
    endsAt: at(5, 10),
    now: at(1, 8),
  });

  await services.advanceTeamCourse(course.id, { now: at(1, 9) }, prisma);
  await services.submitTopicProposal(
    {
      courseId: course.id,
      proposerDiscordId: "10000000000000001",
      text: "Happy songs",
      now: at(1, 10),
    },
    prisma,
  );
  await services.submitTopicProposal(
    {
      courseId: course.id,
      proposerDiscordId: "10000000000000002",
      text: " happy   songs ",
      now: at(1, 11),
    },
    prisma,
  );
  await services.advanceTeamCourse(course.id, { now: at(2, 10) }, prisma);

  await services.submitSongBallot(
    {
      courseId: course.id,
      proposerDiscordId: "10000000000000001",
      songs: [
        { chunirecId: "song-1", difficulty: "EXP" },
        { chunirecId: "song-2", difficulty: "BAS" },
        { chunirecId: "song-3", difficulty: "MAS" },
      ],
      now: at(2, 11),
    },
    prisma,
  );
  await services.submitSongBallot(
    {
      courseId: course.id,
      proposerDiscordId: "10000000000000002",
      songs: [
        { chunirecId: "song-1", difficulty: "MAS" },
        { chunirecId: "song-2", difficulty: "BAS" },
      ],
      now: at(2, 12),
    },
    prisma,
  );

  await services.advanceTeamCourse(course.id, { now: at(3, 10) }, prisma);
  let state = await services.getTeamCourse(course.id, prisma);
  assert.equal(state.phase, "ACTIVE");
  assert.equal(state.selectedSongs.length, 3);
  assert.equal(state.draws.filter((draw) => draw.phase === "SONGS").length, 1);

  await services.completeTeamCourse(
    course.id,
    { Alice: 50, Bob: 50 },
    { now: at(5, 10) },
    prisma,
  );
  state = await services.getTeamCourse(course.id, prisma);
  assert.equal(state.phase, "COMPLETED");
  assert.equal(state.winnerPoints, 50);
  assert.ok(state.winnerName === "Alice" || state.winnerName === "Bob");
  assert.equal(state.playerResults.length, 2);
  assert.deepEqual(
    state.announcementJobs.map((job) => job.kind),
    ["START", "TOPIC_RESULT", "SONGS_SELECTED", "FINISHED"],
  );

  let delivered = 0;
  const delivery = await services.deliverDueAnnouncements(
    {
      now: at(5, 11),
      send: async () => {
        delivered += 1;
        return `message-${delivered}`;
      },
    },
    prisma,
  );
  assert.deepEqual(
    { sent: delivery.sent, failed: delivery.failed },
    {
      sent: 4,
      failed: 0,
    },
  );
  state = await services.getTeamCourse(course.id, prisma);
  assert.ok(
    state.announcementJobs.every(
      (job) => job.status === "SENT" && job.discordMessageId !== null,
    ),
  );

  const future = await services.createTeamCourse({
    name: "Force advance course",
    announcementChannelId: "123456789",
    startsAt: at(10, 9),
    topicDeadline: at(11, 10),
    songDeadline: at(12, 10),
    endsAt: at(20, 10),
    now: at(1, 8),
  });
  const forced = await services.forceAdvanceTeamCourse(
    future.id,
    { now: at(1, 9) },
    prisma,
  );
  assert.equal(forced.transitioned, true);
  assert.equal(forced.course.phase, "TOPIC_PROPOSALS");

  await services.deleteTeamCourse(course.id, prisma);
  await assert.rejects(
    services.getTeamCourse(course.id, prisma),
    /Team course not found/,
  );
});

test("Discord roles are cached for one day before refetching", {
  skip: !runIntegration,
}, async () => {
  const { prisma } = await import("../src/lib/prisma");
  const { DISCORD_ROLE_CACHE_TTL_MS, getDiscordRolesForGuild } = await import(
    "../src/lib/discordRoles"
  );
  await prisma.discordRoleCache.deleteMany();
  const now = new Date("2026-01-01T00:00:00.000Z");
  await prisma.discordRoleCache.create({
    data: {
      discordUserId: "user-1",
      guildId: "guild-1",
      roles: ["cached-role"],
      fetchedAt: now,
      expiresAt: new Date(now.getTime() + 1000),
    },
  });

  let tokenRequests = 0;
  const fromCache = await getDiscordRolesForGuild({
    discordUserId: "user-1",
    guildId: "guild-1",
    now: new Date(now.getTime() + 500),
    getAccessToken: async () => {
      tokenRequests += 1;
      return "unused";
    },
  });
  assert.deepEqual(fromCache, {
    ok: true,
    roles: ["cached-role"],
    source: "cache",
  });
  assert.equal(tokenRequests, 0);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ roles: ["fresh-role"] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  try {
    const refetchAt = new Date(now.getTime() + 2000);
    const refreshed = await getDiscordRolesForGuild({
      discordUserId: "user-1",
      guildId: "guild-1",
      now: refetchAt,
      getAccessToken: async () => {
        tokenRequests += 1;
        return "discord-token";
      },
    });
    assert.deepEqual(refreshed, {
      ok: true,
      roles: ["fresh-role"],
      source: "discord",
    });
    assert.equal(tokenRequests, 1);
    const cached = await prisma.discordRoleCache.findUniqueOrThrow({
      where: {
        discordUserId_guildId: {
          discordUserId: "user-1",
          guildId: "guild-1",
        },
      },
    });
    assert.deepEqual(cached.roles, ["fresh-role"]);
    assert.equal(
      cached.expiresAt.getTime(),
      refetchAt.getTime() + DISCORD_ROLE_CACHE_TTL_MS,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("member proposal APIs return only the token owner's submission and catalog choices", {
  skip: !runIntegration,
}, async () => {
  const { randomUUID } = await import("node:crypto");
  const { prisma } = await import("../src/lib/prisma");
  const services = await import("../src/services/teamCourses");
  const { requireMemberApi } = await import("../src/lib/teamCourseMemberApi");

  await prisma.teamAnnouncementJob.deleteMany();
  await prisma.teamCoursePlayerResult.deleteMany();
  await prisma.teamCourseDraw.deleteMany();
  await prisma.teamSelectedSong.deleteMany();
  await prisma.teamSongProposal.deleteMany();
  await prisma.teamTopicProposal.deleteMany();
  await prisma.teamCourse.deleteMany();
  await prisma.chunithmSongDiff.deleteMany();
  await prisma.chunithmSong.deleteMany();

  await prisma.chunithmSong.create({
    data: {
      title: "Member Search Song",
      artist: "Artist",
      genre: "Genre",
      chunirec_id: "member-search-song",
      search_terms: "member search song",
      diffs: {
        create: [
          { difficulty: "BAS", const: 5, notes: 100, unknown: false },
          { difficulty: "EXP", const: 10, notes: 200, unknown: false },
        ],
      },
    },
  });
  const course = await services.createTeamCourse({
    name: "Member API course",
    announcementChannelId: "123456789",
    startsAt: at(1, 9),
    topicDeadline: at(2, 10),
    songDeadline: at(5, 10),
    endsAt: at(20, 10),
    now: at(1, 8),
  });
  await services.advanceTeamCourse(course.id, { now: at(1, 9) }, prisma);

  const member = "90000000000000001";
  await services.submitTopicProposal(
    {
      courseId: course.id,
      proposerDiscordId: member,
      text: "My topic",
      now: at(1, 10),
    },
    prisma,
  );
  await services.submitTopicProposal(
    {
      courseId: course.id,
      proposerDiscordId: "90000000000000002",
      text: "Another topic",
      now: at(1, 10),
    },
    prisma,
  );
  const available = await services.listAvailableTeamCourses(
    member,
    { now: at(1, 11) },
    prisma,
  );
  assert.equal(available.length, 1);
  assert.equal(available[0].kind, "TOPIC");
  assert.deepEqual(available[0].submission, {
    kind: "TOPIC",
    text: "My topic",
    updatedAt: at(1, 10),
  });

  const state = await services.getMemberProposalState(
    course.id,
    member,
    { now: at(1, 11) },
    prisma,
  );
  assert.equal(state.canEdit, true);
  assert.equal(state.topic, "My topic");
  assert.deepEqual(
    state.allTopics.map((proposal) => proposal.text),
    ["My topic", "Another topic"],
  );
  const otherTopic = state.allTopics.find(
    (proposal) => proposal.proposerDiscordId === "90000000000000002",
  );
  assert.ok(otherTopic);
  await services.deleteTopicProposal(course.id, otherTopic.id, prisma);
  const topicsAfterDelete = await services.getMemberProposalState(
    course.id,
    member,
    { now: at(1, 11) },
    prisma,
  );
  assert.deepEqual(
    topicsAfterDelete.allTopics.map((proposal) => proposal.text),
    ["My topic"],
  );

  const search = await services.searchCatalogSongs("member search");
  assert.equal(search[0].chunirecId, "member-search-song");
  assert.deepEqual(search[0].difficulties, ["BAS", "EXP"]);

  await services.forceAdvanceTeamCourse(course.id, { now: at(1, 12) }, prisma);
  await assert.rejects(
    services.deleteTopicProposal(
      course.id,
      topicsAfterDelete.allTopics[0].id,
      prisma,
    ),
    /無法移除/,
  );
  await services.submitSongBallot(
    {
      courseId: course.id,
      proposerDiscordId: member,
      songs: [{ chunirecId: "member-search-song", difficulty: "BAS" }],
      now: at(1, 13),
    },
    prisma,
  );
  await services.submitSongBallot(
    {
      courseId: course.id,
      proposerDiscordId: "90000000000000002",
      songs: [{ chunirecId: "member-search-song", difficulty: "EXP" }],
      now: at(1, 13),
    },
    prisma,
  );
  const songState = await services.getMemberProposalState(
    course.id,
    member,
    { now: at(1, 14) },
    prisma,
  );
  assert.equal(songState.kind, "SONGS");
  assert.equal(songState.allSongs.length, 2);
  const otherSong = songState.allSongs.find(
    (proposal) => proposal.proposerDiscordId === "90000000000000002",
  );
  assert.ok(otherSong);
  await services.deleteSongProposal(course.id, otherSong.id, prisma);
  const songsAfterDelete = await services.getMemberProposalState(
    course.id,
    member,
    { now: at(1, 14) },
    prisma,
  );
  assert.equal(songsAfterDelete.allSongs.length, 1);
  assert.equal(songsAfterDelete.allSongs[0].proposerDiscordId, member);

  await prisma.teamCourse.update({
    where: { id: course.id },
    data: { phase: "ACTIVE" },
  });
  await assert.rejects(
    services.deleteSongProposal(
      course.id,
      songsAfterDelete.allSongs[0].id,
      prisma,
    ),
    /無法移除/,
  );

  const token = randomUUID();
  await prisma.tokenSession.create({
    data: {
      token,
      userId: member,
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  const valid = await requireMemberApi(
    new Request("http://localhost/api/v1/team-courses/available", {
      headers: { Authorization: `Bearer ${token}` },
    }),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.userId, member);
  const invalid = await requireMemberApi(
    new Request("http://localhost/api/v1/team-courses/available", {
      headers: { Authorization: "Bearer not-a-token" },
    }),
  );
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.response.status, 401);
  await prisma.tokenSession.delete({ where: { token } });
});

test("score fetch happens at draw time and all-zero scores use uniform fallback", {
  skip: !runIntegration,
}, async () => {
  const { prisma } = await import("../src/lib/prisma");
  const services = await import("../src/services/teamCourses");
  await prisma.teamAnnouncementJob.deleteMany();
  await prisma.teamCoursePlayerResult.deleteMany();
  await prisma.teamCourseDraw.deleteMany();
  await prisma.teamSelectedSong.deleteMany();
  await prisma.teamSongProposal.deleteMany();
  await prisma.teamTopicProposal.deleteMany();
  await prisma.teamCourse.deleteMany();
  await prisma.chunithmSongDiff.deleteMany();
  await prisma.chunithmSong.deleteMany();

  for (const index of [1, 2, 3]) {
    await prisma.chunithmSong.create({
      data: {
        title: `Zero Song ${index}`,
        artist: "Artist",
        genre: "Genre",
        chunirec_id: `zero-song-${index}`,
        search_terms: `zero song ${index}`,
        diffs: {
          create: [{ difficulty: "BAS", const: 1, notes: 10, unknown: false }],
        },
      },
    });
  }
  const course = await services.createTeamCourse({
    name: "Zero score draw",
    announcementChannelId: "123456789",
    startsAt: at(1, 9),
    topicDeadline: at(2, 10),
    songDeadline: at(3, 10),
    endsAt: at(4, 10),
    now: at(1, 8),
  });
  await services.advanceTeamCourse(course.id, { now: at(1, 9) }, prisma);
  await services.submitTopicProposal(
    {
      courseId: course.id,
      proposerDiscordId: "10000000000000001",
      text: "Zero topic",
      now: at(1, 10),
    },
    prisma,
  );
  await services.forceAdvanceTeamCourse(course.id, { now: at(1, 11) }, prisma);
  await services.submitSongBallot(
    {
      courseId: course.id,
      proposerDiscordId: "10000000000000001",
      songs: [1, 2, 3].map((index) => ({
        chunirecId: `zero-song-${index}`,
        difficulty: "BAS" as const,
      })),
      now: at(1, 12),
    },
    prisma,
  );
  await services.forceAdvanceTeamCourse(course.id, { now: at(1, 13) }, prisma);
  assert.equal(
    (await services.getTeamCourse(course.id, prisma)).phase,
    "ACTIVE",
  );

  await assert.rejects(() =>
    services.completeTeamCourse(course.id, {}, { now: at(4, 10) }, prisma),
  );
  const failedFetch = await services.processDueTeamCourses(
    {
      now: at(4, 10),
      fetchScores: async () => {
        throw new Error("parser unavailable");
      },
    },
    prisma,
  );
  assert.equal(failedFetch.completed, 0);
  assert.equal(failedFetch.failures.length, 1);
  assert.equal(
    (await services.getTeamCourse(course.id, prisma)).phase,
    "ACTIVE",
  );

  const fetched = await services.processDueTeamCourses(
    {
      now: at(4, 10),
      fetchScores: async () => ({ Alice: 0, Bob: 0 }),
    },
    prisma,
  );
  assert.equal(fetched.completed, 1);
  assert.equal(fetched.failures.length, 0);
  const completed = await services.getTeamCourse(course.id, prisma);
  assert.equal(completed.phase, "COMPLETED");
  assert.ok(completed.playerResults.every((row) => row.score === 0));
  const draw = completed.draws.find((item) => item.phase === "WINNER");
  assert.ok(draw);
  assert.equal(
    (draw.result as { usedZeroFallback?: boolean }).usedZeroFallback,
    true,
  );
});

test("Discord display names are cached for one day", {
  skip: !runIntegration,
}, async () => {
  const { prisma } = await import("../src/lib/prisma");
  const { DISCORD_DISPLAY_NAME_CACHE_TTL_MS, resolveDiscordDisplayNames } =
    await import("../src/services/discord/displayNames");
  await prisma.discordUserDisplayCache.deleteMany();
  const now = new Date("2026-01-01T00:00:00.000Z");
  await prisma.discordUserDisplayCache.create({
    data: {
      discordUserId: "user-1",
      displayName: "Cached Name",
      fetchedAt: now,
      expiresAt: new Date(now.getTime() + 1000),
    },
  });
  let fetchCalls = 0;
  const cached = await resolveDiscordDisplayNames(["user-1"], {
    now: new Date(now.getTime() + 500),
    fetcher: async () => {
      fetchCalls += 1;
      return { "user-1": "Should Not Fetch" };
    },
  });
  assert.deepEqual(cached, { "user-1": "Cached Name" });
  assert.equal(fetchCalls, 0);

  const refetchAt = new Date(now.getTime() + 2000);
  const refreshed = await resolveDiscordDisplayNames(["user-1", "user-2"], {
    now: refetchAt,
    fetcher: async (ids) => {
      fetchCalls += 1;
      assert.deepEqual(ids, ["user-1", "user-2"]);
      return { "user-1": "New Name", "user-2": "Second User" };
    },
  });
  assert.deepEqual(refreshed, {
    "user-1": "New Name",
    "user-2": "Second User",
  });
  assert.equal(fetchCalls, 1);
  const row = await prisma.discordUserDisplayCache.findUniqueOrThrow({
    where: { discordUserId: "user-2" },
  });
  assert.equal(row.displayName, "Second User");
  assert.equal(
    row.expiresAt.getTime(),
    refetchAt.getTime() + DISCORD_DISPLAY_NAME_CACHE_TTL_MS,
  );
});
