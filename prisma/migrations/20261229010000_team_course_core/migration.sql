-- CreateEnum
CREATE TYPE "TeamCoursePhase" AS ENUM ('SCHEDULED', 'TOPIC_PROPOSALS', 'SONG_PROPOSALS', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TeamCourseDrawPhase" AS ENUM ('TOPIC', 'SONGS', 'WINNER');

-- CreateEnum
CREATE TYPE "TeamScoreDayStatus" AS ENUM ('CLAIMED', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "TeamAnnouncementKind" AS ENUM ('START', 'TOPIC_RESULT', 'SONGS_SELECTED', 'FINISHED');

-- CreateEnum
CREATE TYPE "TeamAnnouncementStatus" AS ENUM ('PENDING', 'SENT', 'CANCELLED');

-- CreateTable
CREATE TABLE "team_courses" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phase" "TeamCoursePhase" NOT NULL DEFAULT 'SCHEDULED',
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "topicDeadline" TIMESTAMPTZ(3) NOT NULL,
    "songDeadline" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "announcementChannelId" TEXT NOT NULL,
    "blockedReason" TEXT,
    "blockedAt" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "activatedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "cancelledAt" TIMESTAMPTZ(3),
    "selectedTopicId" TEXT,
    "baselineScoreDayId" TEXT,
    "finalScoreDayId" TEXT,
    "winnerName" TEXT,
    "winnerPoints" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "team_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_topic_proposals" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "proposerDiscordId" TEXT NOT NULL,
    "text" VARCHAR(200) NOT NULL,
    "normalizedText" VARCHAR(250) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "team_topic_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_song_proposals" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "proposerDiscordId" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "chunirecId" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "artist" VARCHAR(200) NOT NULL,
    "difficulty" "chunithmDifficulty" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "team_song_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_selected_songs" (
    "courseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "chunirecId" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "artist" VARCHAR(200) NOT NULL,
    "difficulty" "chunithmDifficulty" NOT NULL,
    "voteCount" INTEGER NOT NULL,
    "difficultyVotes" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_selected_songs_pkey" PRIMARY KEY ("courseId","position")
);

-- CreateTable
CREATE TABLE "team_course_draws" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "phase" "TeamCourseDrawPhase" NOT NULL,
    "seed" VARCHAR(64) NOT NULL,
    "algorithmVersion" VARCHAR(50) NOT NULL,
    "candidates" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "snapshotDayId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_course_draws_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_score_days" (
    "id" TEXT NOT NULL,
    "scoreDate" DATE NOT NULL,
    "status" "TeamScoreDayStatus" NOT NULL,
    "claimedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3),
    "error" TEXT,

    CONSTRAINT "team_score_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_score_entries" (
    "id" TEXT NOT NULL,
    "scoreDayId" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "score" INTEGER NOT NULL,

    CONSTRAINT "team_score_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_course_player_results" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "baselineScore" INTEGER NOT NULL,
    "finalScore" INTEGER NOT NULL,
    "points" INTEGER NOT NULL,
    "isWinner" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_course_player_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_announcement_jobs" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "kind" "TeamAnnouncementKind" NOT NULL,
    "channelId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "TeamAnnouncementStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL,
    "discordMessageId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ(3),
    "cancelledAt" TIMESTAMPTZ(3),

    CONSTRAINT "team_announcement_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_courses_selectedTopicId_key" ON "team_courses"("selectedTopicId");

-- CreateIndex
CREATE INDEX "team_courses_phase_startsAt_idx" ON "team_courses"("phase", "startsAt");

-- CreateIndex
CREATE INDEX "team_courses_phase_topicDeadline_idx" ON "team_courses"("phase", "topicDeadline");

-- CreateIndex
CREATE INDEX "team_courses_phase_songDeadline_idx" ON "team_courses"("phase", "songDeadline");

-- CreateIndex
CREATE INDEX "team_courses_phase_endsAt_idx" ON "team_courses"("phase", "endsAt");

-- CreateIndex
CREATE INDEX "team_courses_createdAt_idx" ON "team_courses"("createdAt");

-- CreateIndex
CREATE INDEX "team_topic_proposals_courseId_normalizedText_idx" ON "team_topic_proposals"("courseId", "normalizedText");

-- CreateIndex
CREATE UNIQUE INDEX "team_topic_proposals_courseId_proposerDiscordId_key" ON "team_topic_proposals"("courseId", "proposerDiscordId");

-- CreateIndex
CREATE INDEX "team_song_proposals_courseId_chunirecId_idx" ON "team_song_proposals"("courseId", "chunirecId");

-- CreateIndex
CREATE UNIQUE INDEX "team_song_proposals_courseId_proposerDiscordId_slot_key" ON "team_song_proposals"("courseId", "proposerDiscordId", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "team_song_proposals_courseId_proposerDiscordId_chunirecId_key" ON "team_song_proposals"("courseId", "proposerDiscordId", "chunirecId");

-- CreateIndex
CREATE UNIQUE INDEX "team_selected_songs_courseId_chunirecId_key" ON "team_selected_songs"("courseId", "chunirecId");

-- CreateIndex
CREATE INDEX "team_course_draws_snapshotDayId_idx" ON "team_course_draws"("snapshotDayId");

-- CreateIndex
CREATE UNIQUE INDEX "team_course_draws_courseId_phase_key" ON "team_course_draws"("courseId", "phase");

-- CreateIndex
CREATE UNIQUE INDEX "team_score_days_scoreDate_key" ON "team_score_days"("scoreDate");

-- CreateIndex
CREATE INDEX "team_score_days_status_completedAt_idx" ON "team_score_days"("status", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "team_score_entries_scoreDayId_playerName_key" ON "team_score_entries"("scoreDayId", "playerName");

-- CreateIndex
CREATE INDEX "team_course_player_results_courseId_points_idx" ON "team_course_player_results"("courseId", "points");

-- CreateIndex
CREATE UNIQUE INDEX "team_course_player_results_courseId_playerName_key" ON "team_course_player_results"("courseId", "playerName");

-- CreateIndex
CREATE INDEX "team_announcement_jobs_status_nextAttemptAt_idx" ON "team_announcement_jobs"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "team_announcement_jobs_courseId_kind_key" ON "team_announcement_jobs"("courseId", "kind");

-- AddForeignKey
ALTER TABLE "team_courses" ADD CONSTRAINT "team_courses_selectedTopicId_fkey" FOREIGN KEY ("selectedTopicId") REFERENCES "team_topic_proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_courses" ADD CONSTRAINT "team_courses_baselineScoreDayId_fkey" FOREIGN KEY ("baselineScoreDayId") REFERENCES "team_score_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_courses" ADD CONSTRAINT "team_courses_finalScoreDayId_fkey" FOREIGN KEY ("finalScoreDayId") REFERENCES "team_score_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_topic_proposals" ADD CONSTRAINT "team_topic_proposals_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "team_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_song_proposals" ADD CONSTRAINT "team_song_proposals_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "team_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_selected_songs" ADD CONSTRAINT "team_selected_songs_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "team_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_course_draws" ADD CONSTRAINT "team_course_draws_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "team_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_course_draws" ADD CONSTRAINT "team_course_draws_snapshotDayId_fkey" FOREIGN KEY ("snapshotDayId") REFERENCES "team_score_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_score_entries" ADD CONSTRAINT "team_score_entries_scoreDayId_fkey" FOREIGN KEY ("scoreDayId") REFERENCES "team_score_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_course_player_results" ADD CONSTRAINT "team_course_player_results_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "team_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_announcement_jobs" ADD CONSTRAINT "team_announcement_jobs_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "team_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Domain value checks not expressible in the Prisma schema.
ALTER TABLE "team_courses"
    ADD CONSTRAINT "team_courses_deadline_order_check"
    CHECK ("startsAt" < "topicDeadline" AND "topicDeadline" < "songDeadline" AND "songDeadline" < "endsAt"),
    ADD CONSTRAINT "team_courses_version_check" CHECK ("version" >= 0),
    ADD CONSTRAINT "team_courses_winner_points_check" CHECK ("winnerPoints" IS NULL OR "winnerPoints" >= 0),
    ADD CONSTRAINT "team_courses_announcement_channel_check" CHECK (length("announcementChannelId") > 0);

ALTER TABLE "team_song_proposals"
    ADD CONSTRAINT "team_song_proposals_slot_check" CHECK ("slot" BETWEEN 1 AND 3);

ALTER TABLE "team_selected_songs"
    ADD CONSTRAINT "team_selected_songs_position_check" CHECK ("position" BETWEEN 1 AND 3),
    ADD CONSTRAINT "team_selected_songs_vote_count_check" CHECK ("voteCount" >= 0);

ALTER TABLE "team_score_entries"
    ADD CONSTRAINT "team_score_entries_score_check" CHECK ("score" >= 0);

ALTER TABLE "team_course_player_results"
    ADD CONSTRAINT "team_course_player_results_scores_check"
    CHECK ("baselineScore" >= 0 AND "finalScore" >= 0 AND "points" >= 0);

ALTER TABLE "team_announcement_jobs"
    ADD CONSTRAINT "team_announcement_jobs_attempts_check" CHECK ("attempts" >= 0);
