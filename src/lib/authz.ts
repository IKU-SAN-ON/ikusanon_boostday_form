import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type DiscordMember = {
  roles?: unknown;
};

export type AdminAccess =
  | { status: "unauthenticated" }
  | { status: "misconfigured"; message: string }
  | { status: "unavailable"; message: string }
  | {
      status: "forbidden";
      userId: string;
      discordUserId: string;
      userName: string;
      roles: string[];
    }
  | {
      status: "authenticated";
      userId: string;
      discordUserId: string;
      userName: string;
      roles: string[];
      matchedRoleIds: string[];
    };

function adminRoleIds(): string[] {
  return (process.env.DISCORD_ADMIN_ROLE_IDS ?? "")
    .split(",")
    .map((roleId) => roleId.trim())
    .filter(Boolean);
}

async function getDiscordMemberRoles(accessToken: string, guildId: string) {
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
    return { ok: false as const, reason: "unavailable" as const };
  }

  if (
    response.status === 404 ||
    response.status === 401 ||
    response.status === 403
  ) {
    return { ok: true as const, member: null };
  }
  if (!response.ok) {
    return { ok: false as const, reason: "unavailable" as const };
  }

  try {
    const member = (await response.json()) as DiscordMember;
    if (
      !Array.isArray(member.roles) ||
      !member.roles.every((role) => typeof role === "string")
    ) {
      return { ok: false as const, reason: "unavailable" as const };
    }
    return { ok: true as const, member: { roles: member.roles as string[] } };
  } catch {
    return { ok: false as const, reason: "unavailable" as const };
  }
}

/**
 * Authenticate the Better Auth session, then check the user's current Discord
 * roles in the configured guild. Role membership is deliberately fetched on
 * each call instead of being trusted from a long-lived session.
 */
export async function getAdminAccess(): Promise<AdminAccess> {
  const requestHeaders = await headers();
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return { status: "unauthenticated" };

  const guildId = process.env.DISCORD_GUILD_ID?.trim();
  const allowedRoleIds = adminRoleIds();
  if (!guildId || allowedRoleIds.length === 0) {
    return {
      status: "misconfigured",
      message:
        "DISCORD_GUILD_ID and DISCORD_ADMIN_ROLE_IDS must be configured before the admin dashboard can be used.",
    };
  }

  const account = await prisma.account.findFirst({
    where: { userId: session.user.id, providerId: "discord" },
    orderBy: { createdAt: "asc" },
  });
  if (!account) {
    return {
      status: "forbidden",
      userId: session.user.id,
      discordUserId: "",
      userName: session.user.name,
      roles: [],
    };
  }

  let accessToken: string;
  try {
    const token = await auth.api.getAccessToken({
      body: { accountId: account.id, userId: session.user.id },
      headers: requestHeaders,
    });
    accessToken = token.accessToken;
  } catch {
    return {
      status: "unavailable",
      message:
        "Discord access could not be verified. Sign out and sign in again to grant the required permission.",
    };
  }

  const result = await getDiscordMemberRoles(accessToken, guildId);
  if (!result.ok) {
    return {
      status: "unavailable",
      message: "Discord could not be reached to verify your guild roles.",
    };
  }
  if (!result.member) {
    return {
      status: "forbidden",
      userId: session.user.id,
      discordUserId: account.accountId,
      userName: session.user.name,
      roles: [],
    };
  }

  const roles = result.member.roles;
  const matchedRoleIds = roles.filter((roleId) =>
    allowedRoleIds.includes(roleId),
  );
  if (matchedRoleIds.length === 0) {
    return {
      status: "forbidden",
      userId: session.user.id,
      discordUserId: account.accountId,
      userName: session.user.name,
      roles,
    };
  }

  return {
    status: "authenticated",
    userId: session.user.id,
    discordUserId: account.accountId,
    userName: session.user.name,
    roles,
    matchedRoleIds,
  };
}

export async function requireAdmin() {
  const access = await getAdminAccess();
  if (access.status === "unauthenticated") {
    redirect("/login?next=/admin");
  }
  if (access.status !== "authenticated") {
    forbidden();
  }
  return access;
}
