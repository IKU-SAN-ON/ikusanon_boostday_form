import { NextResponse } from "next/server";
import { teamCourseApiError } from "@/lib/teamCourseApi";
import { requireMemberApi } from "@/lib/teamCourseMemberApi";
import { getMemberProposalState } from "@/services/teamCourses";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const authorization = await requireMemberApi(request);
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  try {
    return NextResponse.json({
      success: true,
      data: await getMemberProposalState(id, authorization.userId),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
