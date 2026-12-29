import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, teamCourseApiError } from "@/lib/teamCourseApi";
import { requireMemberApi } from "@/lib/teamCourseMemberApi";
import { getMemberProposalResponse } from "@/lib/teamCourseMemberResponse";
import { submitTopicProposal } from "@/services/teamCourses";

const bodySchema = z.object({ text: z.string() }).strict();
type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  const authorization = await requireMemberApi(request);
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "主題提案格式無效。" },
      { status: 400 },
    );
  }
  try {
    await submitTopicProposal({
      courseId: id,
      proposerDiscordId: authorization.userId,
      text: parsed.data.text,
    });
    return NextResponse.json({
      success: true,
      data: await getMemberProposalResponse(id, authorization.userId),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
