import assert from "node:assert/strict";
import test from "node:test";
import {
  BotApiError,
  listDiscordChannels,
} from "../src/services/discord/botApi";

test("bot API client sends the shared key and parses channel options", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.BOT_API_URL;
  const originalKey = process.env.BOT_API_KEY;
  process.env.BOT_API_URL = "http://bot-api:8001/";
  process.env.BOT_API_KEY = "shared-secret";
  globalThis.fetch = async (input, init) => {
    assert.equal(
      String(input),
      "http://bot-api:8001/internal/discord/channels",
    );
    assert.equal(new Headers(init?.headers).get("X-API-Key"), "shared-secret");
    return new Response(
      JSON.stringify({
        channels: [
          {
            id: "123",
            name: "team-course",
            type: "text",
            category: "Events",
            position: 2,
            nsfw: false,
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const channels = await listDiscordChannels();
    assert.deepEqual(channels, [
      {
        id: "123",
        name: "team-course",
        type: "text",
        category: "Events",
        position: 2,
        nsfw: false,
      },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.BOT_API_URL;
    else process.env.BOT_API_URL = originalUrl;
    if (originalKey === undefined) delete process.env.BOT_API_KEY;
    else process.env.BOT_API_KEY = originalKey;
  }
});

test("bot API client reports a missing shared key without calling fetch", async () => {
  const originalKey = process.env.BOT_API_KEY;
  delete process.env.BOT_API_KEY;
  try {
    await assert.rejects(() => listDiscordChannels(), BotApiError);
  } finally {
    if (originalKey !== undefined) process.env.BOT_API_KEY = originalKey;
  }
});
