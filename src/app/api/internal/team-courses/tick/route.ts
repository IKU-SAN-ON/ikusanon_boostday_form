import { NextResponse } from "next/server";
import { requireWorkerApi } from "@/lib/teamCourseWorkerApi";
import { runTeamCourseWorker } from "@/services/teamCourses";

export async function POST(request: Request) {
  const unauthorized = requireWorkerApi(request);
  if (unauthorized) return unauthorized;
  try {
    return NextResponse.json({
      success: true,
      data: await runTeamCourseWorker(),
    });
  } catch (error) {
    console.error("Team course worker tick failed:", error);
    return NextResponse.json(
      { success: false, error: "Worker tick failed." },
      { status: 500 },
    );
  }
}
