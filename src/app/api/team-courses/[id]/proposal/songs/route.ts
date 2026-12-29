import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, teamCourseApiError } from "@/lib/teamCourseApi";
import { requireMemberApi } from "@/lib/teamCourseMemberApi";
import { getMemberProposalResponse } from "@/lib/teamCourseMemberResponse";
import { submitSongBallot } from "@/services/teamCourses";

const bodySchema = z
  .object({
    songs: z
      .array(
        z
          .object({
            chunirecId: z.string().trim().min(1),
            difficulty: z.enum(["BAS", "ADV", "EXP", "MAS", "ULT"]),
          })
          .strict(),
      )
      .min(1)
      .max(3),
  })
  .strict();

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  const authorization = await requireMemberApi(request);
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "歌曲提案格式無效。" },
      { status: 400 },
    );
  }
  try {
    await submitSongBallot({
      courseId: id,
      proposerDiscordId: authorization.userId,
      songs: parsed.data.songs,
    });
    return NextResponse.json({
      success: true,
      data: await getMemberProposalResponse(id, authorization.userId),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
