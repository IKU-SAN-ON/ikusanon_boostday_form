import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const DISCORD_ROLE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type DiscordMember = {
  roles?: unknown;
};

export type DiscordRolesResult =
  | { ok: true; roles: string[]; source: "cache" | "discord" }
  | { ok: false; reason: "token" | "discord" };

async function fetchDiscordRoles(
  accessToken: string,
  guildId: string,
): Promise<{ ok: true; roles: string[] } | { ok: false }> {
  let response: Response;
  try {
    response = await fetch(
      `https://discord.com/api/v10/users/@me/guilds/${encodeURIComponent(guildId)}/member`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      },
    );
  } catch {
    return { ok: false };
  }

  if ([401, 403, 404].includes(response.status)) {
    // A missing member has no roles. Caching the empty result also throttles
    // repeated membership probes for the same day.
    return { ok: true, roles: [] };
  }
  if (!response.ok) return { ok: false };

  try {
    const member = (await response.json()) as DiscordMember;
    if (
      !Array.isArray(member.roles) ||
      !member.roles.every((role) => typeof role === "string")
    ) {
      return { ok: false };
    }
    return { ok: true, roles: member.roles as string[] };
  } catch {
    return { ok: false };
  }
}

/**
 * Return the user's roles in the configured guild, reusing a database cache
 * for one day. Access tokens are requested lazily only on a cache miss.
 */
export async function getDiscordRolesForGuild(options: {
  discordUserId: string;
  guildId: string;
  getAccessToken: () => Promise<string>;
  now?: Date;
  db?: PrismaClient;
}): Promise<DiscordRolesResult> {
  const now = options.now ?? new Date();
  const db = options.db ?? prisma;
  const cached = await db.discordRoleCache.findUnique({
    where: {
      discordUserId_guildId: {
        discordUserId: options.discordUserId,
        guildId: options.guildId,
      },
    },
  });
  if (cached && cached.expiresAt > now) {
    return { ok: true, roles: cached.roles, source: "cache" };
  }

  let accessToken: string;
  try {
    accessToken = await options.getAccessToken();
  } catch {
    return { ok: false, reason: "token" };
  }
  const fetched = await fetchDiscordRoles(accessToken, options.guildId);
  if (!fetched.ok) return { ok: false, reason: "discord" };

  const fetchedAt = now;
  const expiresAt = new Date(now.getTime() + DISCORD_ROLE_CACHE_TTL_MS);
  try {
    await db.discordRoleCache.upsert({
      where: {
        discordUserId_guildId: {
          discordUserId: options.discordUserId,
          guildId: options.guildId,
        },
      },
      create: {
        discordUserId: options.discordUserId,
        guildId: options.guildId,
        roles: fetched.roles,
        fetchedAt,
        expiresAt,
      },
      update: {
        roles: fetched.roles,
        fetchedAt,
        expiresAt,
      },
    });
  } catch (error) {
    // A successful Discord lookup should not fail authorization only because
    // the cache write failed.
    console.error("Failed to cache Discord roles:", error);
  }
  return { ok: true, roles: fetched.roles, source: "discord" };
}
