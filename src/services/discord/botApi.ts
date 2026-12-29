import { z } from "zod";

const channelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["text", "announcement"]),
  category: z.string().nullable(),
  position: z.number().int(),
  nsfw: z.boolean(),
});

const channelsResponseSchema = z.object({
  channels: z.array(channelSchema),
});

const teamScoresResponseSchema = z.object({
  scores: z.record(z.string(), z.number().int().nonnegative()),
});

const sendMessageResponseSchema = z.object({
  messageId: z.string().min(1),
});

const displayNamesResponseSchema = z.object({
  displayNames: z.record(z.string(), z.string().min(1)),
});

export type DiscordEmbedPayload = {
  title?: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
};

export type DiscordChannelOption = z.infer<typeof channelSchema>;
export type RawTeamScores = z.infer<typeof teamScoresResponseSchema>["scores"];

export class BotApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BotApiError";
  }
}

async function botApiRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: { method?: string; timeoutMs?: number; body?: unknown } = {},
): Promise<T> {
  const baseUrl = (process.env.BOT_API_URL ?? "http://bot-api:8001").replace(
    /\/+$/,
    "",
  );
  const apiKey = process.env.BOT_API_KEY;
  if (!apiKey) throw new BotApiError("BOT_API_KEY is not configured.");

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "X-API-Key": apiKey,
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? 10000),
    });
  } catch {
    throw new BotApiError("Bot API could not be reached.");
  }
  if (!response.ok) {
    throw new BotApiError(`Bot API returned HTTP ${response.status}.`);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new BotApiError("Bot API returned invalid JSON.");
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new BotApiError("Bot API returned invalid data.");
  }
  return parsed.data;
}

/** Server-only call to the private FastAPI service inside the bot container. */
export async function listDiscordChannels(): Promise<DiscordChannelOption[]> {
  const payload = await botApiRequest(
    "/internal/discord/channels",
    channelsResponseSchema,
  );
  return payload.channels;
}

/** Fetch CHUNITHM team-course scores at the moment the winner is drawn. */
export async function captureTeamScores(): Promise<RawTeamScores> {
  const payload = await botApiRequest(
    "/internal/team-scores/capture",
    teamScoresResponseSchema,
    { method: "POST", timeoutMs: 120000 },
  );
  return payload.scores;
}

/** Send one limited embed through the private bot API. */
export async function sendDiscordMessage(
  channelId: string,
  embed: DiscordEmbedPayload,
): Promise<string> {
  const payload = await botApiRequest(
    "/internal/discord/messages",
    sendMessageResponseSchema,
    { method: "POST", timeoutMs: 20000, body: { channelId, embed } },
  );
  return payload.messageId;
}

/** Resolve Discord display names for author IDs that need fetching. */
export async function fetchDiscordDisplayNames(
  userIds: string[],
): Promise<Record<string, string>> {
  const payload = await botApiRequest(
    "/internal/discord/display-names",
    displayNamesResponseSchema,
    { method: "POST", timeoutMs: 20000, body: { userIds } },
  );
  return payload.displayNames;
}
