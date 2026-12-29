"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { TeamCourseForm } from "@/components/TeamCourseForm";
import { adminApi } from "@/lib/adminApiClient";
import type { TeamCourseDetailDto } from "@/types/teamCourseApi";
import { PHASE_LABELS } from "@/utils/teamCourseFormat";

export function TeamCourseEditForm({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [course, setCourse] = useState<TeamCourseDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const loaded = await adminApi<TeamCourseDetailDto>(
        `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}`,
      );
      if (loaded.phase === "COMPLETED" || loaded.phase === "CANCELLED") {
        router.replace(`/admin/courses/${courseId}`);
        return;
      }
      setCourse(loaded);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "載入失敗。");
    }
  }, [courseId, router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="alert alert-error" role="alert">
        <span>{error}</span>
      </div>
    );
  }
  if (!course) {
    return (
      <div className="flex justify-center py-16">
        <span className="loading loading-spinner loading-lg" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link className="link text-sm" href={`/admin/courses/${course.id}`}>
          返回課題詳情
        </Link>
        <h1 className="mt-2 text-2xl font-bold">編輯課題</h1>
        <p className="text-sm opacity-70">
          目前階段：{PHASE_LABELS[course.phase]}
        </p>
      </div>
      <TeamCourseForm
        mode="edit"
        courseId={course.id}
        phase={course.phase}
        initial={{
          name: course.name,
          announcementChannelId: course.announcementChannelId,
          startsAt: course.startsAt,
          topicDeadline: course.topicDeadline,
          songDeadline: course.songDeadline,
          endsAt: course.endsAt,
        }}
      />
    </div>
  );
}
