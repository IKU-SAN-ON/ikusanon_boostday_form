import { NextResponse } from "next/server";
import { z } from "zod";
import {
  readJson,
  requireAdminApi,
  teamCourseApiError,
} from "@/lib/teamCourseApi";
import { resolveDiscordDisplayNames } from "@/services/discord/displayNames";
import {
  deleteTeamCourse,
  getTeamCourse,
  updateTeamCourse,
} from "@/services/teamCourses";

const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    announcementChannelId: z.string().trim().min(1).optional(),
    startsAt: z.coerce.date().optional(),
    topicDeadline: z.coerce.date().optional(),
    songDeadline: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
  })
  .strict();

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  try {
    const course = await getTeamCourse(id);
    const userIds = [
      ...course.topicProposals.map((proposal) => proposal.proposerDiscordId),
      ...course.songProposals.map((proposal) => proposal.proposerDiscordId),
    ];
    return NextResponse.json({
      success: true,
      data: {
        ...course,
        discordDisplayNames: await resolveDiscordDisplayNames(userIds),
      },
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  const parsed = updateSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "課題資料格式無效。",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json({
      success: true,
      data: await updateTeamCourse(id, parsed.data),
    });
  } catch (error) {
    return teamCourseApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const { id } = await context.params;
  try {
    await deleteTeamCourse(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
