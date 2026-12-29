import { NextResponse } from "next/server";
import { z } from "zod";
import { teamCourseApiError } from "@/lib/teamCourseApi";
import { requireMemberApi } from "@/lib/teamCourseMemberApi";
import { searchCatalogSongs } from "@/services/teamCourses";

const querySchema = z.object({
  q: z.string().trim().min(1).max(150),
  limit: z.coerce.number().int().min(1).max(25).default(20),
});

export async function GET(request: Request) {
  const authorization = await requireMemberApi(request);
  if (!authorization.ok) return authorization.response;
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    q: params.get("q") ?? "",
    limit: params.get("limit") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "請提供有效的歌曲搜尋關鍵字。" },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json({
      success: true,
      data: await searchCatalogSongs(parsed.data.q, parsed.data.limit),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
