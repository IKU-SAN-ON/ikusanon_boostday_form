import { NextResponse } from "next/server";
import { requireAdminApi, teamCourseApiError } from "@/lib/teamCourseApi";
import { deleteTopicProposal } from "@/services/teamCourses";

type RouteContext = { params: Promise<{ id: string; topicId: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id, topicId } = await context.params;
  try {
    await deleteTopicProposal(id, topicId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
