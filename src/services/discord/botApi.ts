import { z } from "zod";

const channelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["text", "announcement"]),
  category: z.string().nullable(),
  position: z.number().int(),
  nsfw: z.boolean(),
});

const responseSchema = z.object({
  channels: z.array(channelSchema),
});

export type DiscordChannelOption = z.infer<typeof channelSchema>;

export class BotApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BotApiError";
  }
}

/** Server-only call to the private FastAPI service inside the bot container. */
export async function listDiscordChannels(): Promise<DiscordChannelOption[]> {
  const baseUrl = (process.env.BOT_API_URL ?? "http://bot-api:8001").replace(
    /\/+$/,
    "",
  );
  const apiKey = process.env.BOT_API_KEY;
  if (!apiKey) throw new BotApiError("BOT_API_KEY is not configured.");

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/internal/discord/channels`, {
      headers: { "X-API-Key": apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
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
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new BotApiError("Bot API returned invalid channel data.");
  }
  return parsed.data.channels;
}
