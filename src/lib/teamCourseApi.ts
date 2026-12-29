import { NextResponse } from "next/server";
import { type AdminAccess, getAdminAccess } from "@/lib/authz";
import { TeamCourseError } from "@/services/teamCourses";

export async function requireAdminApi(): Promise<
  { ok: true; access: AdminAccess } | { ok: false; response: NextResponse }
> {
  const access = await getAdminAccess();
  if (access.status === "authenticated") return { ok: true, access };
  if (access.status === "unauthenticated") {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "請先登入。" },
        { status: 401 },
      ),
    };
  }
  if (access.status === "forbidden") {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "你沒有管理課題的權限。" },
        { status: 403 },
      ),
    };
  }
  return {
    ok: false,
    response: NextResponse.json(
      { success: false, error: access.message },
      { status: 503 },
    ),
  };
}

const ERROR_STATUS: Record<TeamCourseError["code"], number> = {
  NOT_FOUND: 404,
  VALIDATION: 400,
  PROPOSAL_CLOSED: 409,
  COURSE_NOT_EDITABLE: 409,
  COURSE_FINISHED: 409,
  CONFLICT: 409,
  SONG_NOT_FOUND: 422,
  SONG_DIFFICULTY_UNAVAILABLE: 422,
  CATALOG_UNAVAILABLE: 503,
  BOT_API_UNAVAILABLE: 503,
};

export function teamCourseApiError(error: unknown): NextResponse {
  if (error instanceof TeamCourseError) {
    return NextResponse.json(
      {
        success: false,
        error: error.details
          ? `${error.message} (${error.details})`
          : error.message,
      },
      { status: ERROR_STATUS[error.code] },
    );
  }
  console.error("Team course API error:", error);
  return NextResponse.json(
    { success: false, error: "伺服器發生錯誤。" },
    { status: 500 },
  );
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
