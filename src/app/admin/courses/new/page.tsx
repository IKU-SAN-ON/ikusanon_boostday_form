import type { Metadata } from "next";
import Link from "next/link";
import { TeamCourseForm } from "@/components/TeamCourseForm";

export const metadata: Metadata = {
  title: "建立課題 | 幾三音",
};

function addDays(now: Date, days: number): string {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export default function NewTeamCoursePage() {
  const now = new Date();
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link className="link text-sm" href="/admin">
          ← 返回課題列表
        </Link>
        <h1 className="mt-2 text-2xl font-bold">建立課題</h1>
      </div>
      <TeamCourseForm
        mode="create"
        initial={{
          name: "",
          announcementChannelId: "",
          startsAt: addDays(now, 0),
          topicDeadline: addDays(now, 7),
          songDeadline: addDays(now, 14),
          endsAt: addDays(now, 90),
        }}
      />
    </div>
  );
}
