import { NextResponse } from "next/server";
import { requireAdminApi, teamCourseApiError } from "@/lib/teamCourseApi";
import { cancelTeamCourse } from "@/services/teamCourses";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  try {
    return NextResponse.json({
      success: true,
      data: await cancelTeamCourse(id),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
