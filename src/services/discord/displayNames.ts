import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { fetchDiscordDisplayNames } from "@/services/discord/botApi";

export const DISCORD_DISPLAY_NAME_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type DisplayNameFetcher = (
  userIds: string[],
) => Promise<Record<string, string>>;

/**
 * Resolve Discord user IDs to display names, reusing database cache entries
 * for 24 hours. Bot API failures degrade to cached names (or raw IDs in the
 * caller) rather than breaking admin pages.
 */
export async function resolveDiscordDisplayNames(
  userIds: string[],
  options: {
    now?: Date;
    db?: PrismaClient;
    fetcher?: DisplayNameFetcher;
  } = {},
): Promise<Record<string, string>> {
  const ids = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return {};
  const now = options.now ?? new Date();
  const db = options.db ?? prisma;

  const cached = await db.discordUserDisplayCache.findMany({
    where: { discordUserId: { in: ids }, expiresAt: { gt: now } },
  });
  const result: Record<string, string> = Object.fromEntries(
    cached.map((entry) => [entry.discordUserId, entry.displayName]),
  );
  const missing = ids.filter((id) => !(id in result));
  if (missing.length === 0) return result;

  let fetched: Record<string, string>;
  try {
    fetched = await (options.fetcher ?? fetchDiscordDisplayNames)(missing);
  } catch (error) {
    console.warn("Failed to fetch Discord display names:", error);
    return result;
  }

  const fetchedAt = now;
  const expiresAt = new Date(now.getTime() + DISCORD_DISPLAY_NAME_CACHE_TTL_MS);
  const rows = Object.entries(fetched)
    .filter(([discordUserId, displayName]) => {
      return (
        missing.includes(discordUserId) &&
        typeof displayName === "string" &&
        displayName.trim().length > 0
      );
    })
    .map(([discordUserId, displayName]) => ({
      discordUserId,
      displayName: displayName.trim().slice(0, 100),
      fetchedAt,
      expiresAt,
    }));
  if (rows.length > 0) {
    try {
      await db.$transaction(
        rows.map((row) =>
          db.discordUserDisplayCache.upsert({
            where: { discordUserId: row.discordUserId },
            create: row,
            update: {
              displayName: row.displayName,
              fetchedAt: row.fetchedAt,
              expiresAt: row.expiresAt,
            },
          }),
        ),
      );
    } catch (error) {
      console.error("Failed to cache Discord display names:", error);
    }
    for (const row of rows) result[row.discordUserId] = row.displayName;
  }
  return result;
}
