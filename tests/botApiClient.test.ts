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

test("bot API client requests and parses draw-time team scores", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.BOT_API_URL;
  const originalKey = process.env.BOT_API_KEY;
  process.env.BOT_API_URL = "http://bot-api:8001";
  process.env.BOT_API_KEY = "shared-secret";
  globalThis.fetch = async (input, init) => {
    assert.equal(
      String(input),
      "http://bot-api:8001/internal/team-scores/capture",
    );
    assert.equal(init?.method, "POST");
    assert.equal(new Headers(init?.headers).get("X-API-Key"), "shared-secret");
    return new Response(JSON.stringify({ scores: { Alice: 0, Bob: 0 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const { captureTeamScores } = await import(
      "../src/services/discord/botApi"
    );
    assert.deepEqual(await captureTeamScores(), { Alice: 0, Bob: 0 });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.BOT_API_URL;
    else process.env.BOT_API_URL = originalUrl;
    if (originalKey === undefined) delete process.env.BOT_API_KEY;
    else process.env.BOT_API_KEY = originalKey;
  }
});

test("bot API client sends limited embeds to Discord via the bot API", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.BOT_API_URL;
  const originalKey = process.env.BOT_API_KEY;
  process.env.BOT_API_URL = "http://bot-api:8001";
  process.env.BOT_API_KEY = "shared-secret";
  globalThis.fetch = async (input, init) => {
    assert.equal(
      String(input),
      "http://bot-api:8001/internal/discord/messages",
    );
    assert.equal(init?.method, "POST");
    assert.equal(new Headers(init?.headers).get("X-API-Key"), "shared-secret");
    const body = JSON.parse(String(init?.body)) as {
      channelId: string;
      embed: { title: string };
    };
    assert.equal(body.channelId, "123456789");
    assert.equal(body.embed.title, "Announcement");
    return new Response(JSON.stringify({ messageId: "987654321" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const { sendDiscordMessage } = await import(
      "../src/services/discord/botApi"
    );
    assert.equal(
      await sendDiscordMessage("123456789", { title: "Announcement" }),
      "987654321",
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.BOT_API_URL;
    else process.env.BOT_API_URL = originalUrl;
    if (originalKey === undefined) delete process.env.BOT_API_KEY;
    else process.env.BOT_API_KEY = originalKey;
  }
});

test("bot API client resolves Discord display names", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.BOT_API_URL;
  const originalKey = process.env.BOT_API_KEY;
  process.env.BOT_API_URL = "http://bot-api:8001";
  process.env.BOT_API_KEY = "shared-secret";
  globalThis.fetch = async (input, init) => {
    assert.equal(
      String(input),
      "http://bot-api:8001/internal/discord/display-names",
    );
    assert.equal(init?.method, "POST");
    assert.deepEqual(JSON.parse(String(init?.body)), {
      userIds: ["123456789012345678"],
    });
    return new Response(
      JSON.stringify({
        displayNames: { "123456789012345678": "Display Name" },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  try {
    const { fetchDiscordDisplayNames } = await import(
      "../src/services/discord/botApi"
    );
    assert.deepEqual(await fetchDiscordDisplayNames(["123456789012345678"]), {
      "123456789012345678": "Display Name",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.BOT_API_URL;
    else process.env.BOT_API_URL = originalUrl;
    if (originalKey === undefined) delete process.env.BOT_API_KEY;
    else process.env.BOT_API_KEY = originalKey;
  }
});
