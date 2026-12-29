import { NextResponse } from "next/server";
import { requireAdminApi, teamCourseApiError } from "@/lib/teamCourseApi";
import { forceAdvanceTeamCourseWithScores } from "@/services/teamCourses";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  try {
    const result = await forceAdvanceTeamCourseWithScores(id);
    if (!result.transitioned) {
      return NextResponse.json(
        { success: false, error: "課題已是最新階段，無法再推進。" },
        { status: 409 },
      );
    }
    return NextResponse.json({
      success: true,
      data: {
        course: result.course,
        blockedReason: result.course.blockedReason,
      },
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
