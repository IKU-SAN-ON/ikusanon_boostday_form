import { NextResponse } from "next/server";

/** Protected entry point for the internal cron worker. */
export function requireWorkerApi(request: Request): NextResponse | null {
  const expected = process.env.TEAM_COURSE_WORKER_KEY;
  const supplied = request.headers.get("x-worker-key");
  if (!expected) {
    return NextResponse.json(
      { success: false, error: "Worker key is not configured." },
      { status: 503 },
    );
  }
  if (!supplied || supplied !== expected) {
    return NextResponse.json(
      { success: false, error: "Invalid worker key." },
      { status: 401 },
    );
  }
  return null;
}
