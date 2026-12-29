import { NextResponse } from "next/server";
import { teamCourseApiError } from "@/lib/teamCourseApi";
import { requireMemberApi } from "@/lib/teamCourseMemberApi";
import { listAvailableTeamCourses } from "@/services/teamCourses";

export async function GET(request: Request) {
  const authorization = await requireMemberApi(request);
  if (!authorization.ok) return authorization.response;
  try {
    return NextResponse.json({
      success: true,
      data: await listAvailableTeamCourses(authorization.userId),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
