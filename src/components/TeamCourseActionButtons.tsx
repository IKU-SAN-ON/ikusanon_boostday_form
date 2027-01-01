"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { TeamCoursePhase } from "@/generated/prisma/client";
import { adminApi } from "@/lib/adminApiClient";

const NEXT_PHASE: Partial<Record<TeamCoursePhase, string>> = {
  SCHEDULED: "主題提案階段",
  TOPIC_PROPOSALS: "課題曲提案階段",
  SONG_PROPOSALS: "課題進行階段",
  ACTIVE: "課題完成階段",
};

export function TeamCourseActionButtons({
  courseId,
  phase,
  onChanged,
}: {
  courseId: string;
  phase: TeamCoursePhase;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const terminal = phase === "COMPLETED" || phase === "CANCELLED";
  const nextPhase = NEXT_PHASE[phase];

  async function forceAdvance() {
    if (!nextPhase) return;
    if (!window.confirm(`確定要強制推進至「${nextPhase}」嗎？`)) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await adminApi<{ blockedReason: string | null }>(
        `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}/force-advance`,
        { method: "POST" },
      );
      if (result.blockedReason) setError(result.blockedReason);
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "推進失敗。");
    } finally {
      setPending(false);
    }
  }

  async function cancelCourse() {
    if (
      !window.confirm(
        "確定要取消這個課題嗎？取消課題會直接結束本次課題，並且不會抽獎。但仍能在管理面板查看詳情。",
      )
    )
      return;
    setPending(true);
    setError(null);
    try {
      await adminApi(
        `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}/cancel`,
        { method: "POST" },
      );
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "取消失敗。");
    } finally {
      setPending(false);
    }
  }

  async function removeCourse() {
    if (
      !window.confirm(
        "確定要刪除這個課題嗎？提案、抽選、結果與公告工作都會被永久刪除。",
      )
    ) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      await adminApi(
        `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}`,
        { method: "DELETE" },
      );
      router.push("/admin");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "刪除失敗。");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2 w-full">
      <div className="flex gap-2">
        {nextPhase ? (
          <button
            type="button"
            className="btn btn-warning btn-sm"
            disabled={pending}
            onClick={forceAdvance}
          >
            強制推進至{nextPhase}
          </button>
        ) : null}
        {!terminal ? (
          <button
            type="button"
            className="btn btn-error btn-sm"
            disabled={pending}
            onClick={cancelCourse}
          >
            取消
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-error btn-sm"
          disabled={pending}
          onClick={removeCourse}
        >
          刪除
        </button>
      </div>
      {error ? (
        <div className="alert alert-error max-w-xl py-2 text-sm" role="alert">
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}
