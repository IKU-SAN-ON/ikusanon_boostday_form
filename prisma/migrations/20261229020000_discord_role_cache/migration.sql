-- CreateTable
CREATE TABLE "discord_role_cache" (
    "discordUserId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "roles" TEXT[],
    "fetchedAt" TIMESTAMPTZ(3) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "discord_role_cache_pkey" PRIMARY KEY ("discordUserId","guildId")
);

-- CreateIndex
CREATE INDEX "discord_role_cache_expiresAt_idx" ON "discord_role_cache"("expiresAt");
