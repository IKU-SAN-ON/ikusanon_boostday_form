import { NextResponse } from "next/server";
import { teamCourseApiError } from "@/lib/teamCourseApi";
import { requireMemberApi } from "@/lib/teamCourseMemberApi";
import { getMemberProposalResponse } from "@/lib/teamCourseMemberResponse";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const authorization = await requireMemberApi(request);
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  try {
    return NextResponse.json({
      success: true,
      data: await getMemberProposalResponse(id, authorization.userId),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
