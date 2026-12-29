-- CreateTable
CREATE TABLE "discord_user_display_cache" (
    "discordUserId" TEXT NOT NULL,
    "displayName" VARCHAR(100) NOT NULL,
    "fetchedAt" TIMESTAMPTZ(3) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "discord_user_display_cache_pkey" PRIMARY KEY ("discordUserId")
);

-- CreateIndex
CREATE INDEX "discord_user_display_cache_expiresAt_idx" ON "discord_user_display_cache"("expiresAt");
