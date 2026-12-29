import { NextResponse } from "next/server";
import { z } from "zod";
import {
  readJson,
  requireAdminApi,
  teamCourseApiError,
} from "@/lib/teamCourseApi";
import { createTeamCourse, listTeamCourses } from "@/services/teamCourses";

const createSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    announcementChannelId: z.string().trim().min(1),
    startsAt: z.coerce.date(),
    topicDeadline: z.coerce.date(),
    songDeadline: z.coerce.date(),
    endsAt: z.coerce.date(),
  })
  .strict();

export async function GET() {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  try {
    return NextResponse.json({ success: true, data: await listTeamCourses() });
  } catch (error) {
    return teamCourseApiError(error);
  }
}

export async function POST(request: Request) {
  const authorization = await requireAdminApi();
  if (!authorization.ok) return authorization.response;
  const parsed = createSchema.safeParse(await readJson(request));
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
    const course = await createTeamCourse(parsed.data);
    return NextResponse.json({ success: true, data: course }, { status: 201 });
  } catch (error) {
    return teamCourseApiError(error);
  }
}
