import { NextResponse } from "next/server";
import { requireAdminApi, teamCourseApiError } from "@/lib/teamCourseApi";
import { deleteSongProposal } from "@/services/teamCourses";

type RouteContext = { params: Promise<{ id: string; songId: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id, songId } = await context.params;
  try {
    await deleteSongProposal(id, songId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
