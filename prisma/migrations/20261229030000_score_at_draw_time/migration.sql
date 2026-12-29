-- Scores are fetched when the winner is drawn, so daily snapshots/baselines are
-- no longer stored.
ALTER TABLE "team_courses"
    DROP CONSTRAINT IF EXISTS "team_courses_baselineScoreDayId_fkey",
    DROP CONSTRAINT IF EXISTS "team_courses_finalScoreDayId_fkey",
    DROP COLUMN "baselineScoreDayId",
    DROP COLUMN "finalScoreDayId";

ALTER TABLE "team_course_draws"
    DROP CONSTRAINT IF EXISTS "team_course_draws_snapshotDayId_fkey";
DROP INDEX IF EXISTS "team_course_draws_snapshotDayId_idx";
ALTER TABLE "team_course_draws" DROP COLUMN "snapshotDayId";

ALTER TABLE "team_course_player_results"
    DROP CONSTRAINT IF EXISTS "team_course_player_results_scores_check";
DROP INDEX IF EXISTS "team_course_player_results_courseId_points_idx";
ALTER TABLE "team_course_player_results"
    DROP COLUMN "baselineScore",
    DROP COLUMN "finalScore";
ALTER TABLE "team_course_player_results" RENAME COLUMN "points" TO "score";
ALTER TABLE "team_course_player_results"
    ADD CONSTRAINT "team_course_player_results_score_check" CHECK ("score" >= 0);
CREATE INDEX "team_course_player_results_courseId_score_idx"
    ON "team_course_player_results"("courseId", "score");

DROP TABLE "team_score_entries";
DROP TABLE "team_score_days";
DROP TYPE "TeamScoreDayStatus";
