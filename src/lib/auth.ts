import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/prisma";

function createAuth() {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const secret = process.env.BETTER_AUTH_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error(
      "DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET must be configured.",
    );
  }
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET must be configured.");
  }

  return betterAuth({
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    secret,
    baseURL: process.env.BETTER_AUTH_URL,
    socialProviders: {
      discord: {
        clientId,
        clientSecret,
        // Needed to read the signed-in user's roles in DISCORD_GUILD_ID.
        scope: ["guilds.members.read"],
        mapProfileToUser: (profile) => ({
          email: profile.email ?? `${profile.id}@discord.local`,
        }),
      },
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;

let authInstance: Auth | undefined;

/** Initialize lazily so production builds do not need runtime secrets. */
export function getAuth(): Auth {
  authInstance ??= createAuth();
  return authInstance;
}
