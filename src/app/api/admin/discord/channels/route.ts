import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/teamCourseApi";
import { listDiscordChannels } from "@/services/discord/botApi";

export async function GET() {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;

  try {
    return NextResponse.json({
      success: true,
      data: await listDiscordChannels(),
    });
  } catch (error) {
    console.error("Failed to list Discord channels via bot API:", error);
    return NextResponse.json(
      {
        success: false,
        error: "無法從 Bot 取得 Discord 頻道列表，請確認 Bot API 已啟動。",
      },
      { status: 502 },
    );
  }
}
