import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDiscordRolesForGuild } from "@/lib/discordRoles";
import { prisma } from "@/lib/prisma";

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

/**
 * Authenticate the Better Auth session, then check the user's Discord roles in
 * the configured guild. Discord is queried at most once per user per day; the
 * result is kept in the database cache for 24 hours.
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

  const result = await getDiscordRolesForGuild({
    discordUserId: account.accountId,
    guildId,
    getAccessToken: async () => {
      const token = await auth.api.getAccessToken({
        body: { accountId: account.id, userId: session.user.id },
        headers: requestHeaders,
      });
      return token.accessToken;
    },
  });
  if (!result.ok) {
    return {
      status: "unavailable",
      message:
        result.reason === "token"
          ? "Discord access could not be verified. Sign out and sign in again to grant the required permission."
          : "Discord could not be reached to verify your guild roles.",
    };
  }

  const roles = result.roles;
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
