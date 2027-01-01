"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/lib/adminApiClient";
import type { TeamCourseSummaryDto } from "@/types/teamCourseApi";
import {
  formatDateTime,
  PHASE_BADGE_CLASSES,
  PHASE_LABELS,
} from "@/utils/teamCourseFormat";

export function TeamCourseList() {
  const [courses, setCourses] = useState<TeamCourseSummaryDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCourses(
        await adminApi<TeamCourseSummaryDto[]>("/api/v1/admin/team-courses"),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "載入失敗。");
      setCourses([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">課題管理</h1>
          <p className="text-sm opacity-70">建立及管理團隊課題流程。</p>
        </div>
        <Link className="btn btn-primary" href="/admin/courses/new">
          建立課題
        </Link>
      </div>

      {error ? (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      {courses === null ? (
        <div className="flex justify-center py-12">
          <span className="loading loading-spinner loading-lg" />
        </div>
      ) : courses.length === 0 && !error ? (
        <div className="card card-border bg-base-100">
          <div className="card-body items-center py-12 text-center">
            <h2 className="card-title">尚未建立課題</h2>
            <p className="opacity-70">建立第一個課題後，就會顯示在這裡。</p>
            <Link className="btn btn-primary mt-2" href="/admin/courses/new">
              建立課題
            </Link>
          </div>
        </div>
      ) : courses.length > 0 ? (
        <div className="card card-border overflow-x-auto bg-base-100">
          <table className="table">
            <thead>
              <tr>
                <th>課題</th>
                <th>階段</th>
                <th>主題截止時間</th>
                <th>課題曲截止時間</th>
                <th>課題結束時間</th>
                <th>提案數量</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => (
                <tr key={course.id} className="hover">
                  <td>
                    <Link
                      className="link link-hover whitespace-nowrap font-bold"
                      href={`/admin/courses/${course.id}`}
                    >
                      {course.name}
                    </Link>
                    {course.blockedReason ? (
                      <div className="mt-1 text-xs text-warning">
                        需要處理：{course.blockedReason}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <span
                      className={`badge badge-sm whitespace-nowrap ${PHASE_BADGE_CLASSES[course.phase]}`}
                    >
                      {PHASE_LABELS[course.phase]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-sm">
                    {formatDateTime(new Date(course.topicDeadline))}
                  </td>
                  <td className="whitespace-nowrap text-sm">
                    {formatDateTime(new Date(course.songDeadline))}
                  </td>
                  <td className="whitespace-nowrap text-sm">
                    {formatDateTime(new Date(course.endsAt))}
                  </td>
                  <td className="whitespace-nowrap text-sm">
                    主題 {course._count.topicProposals}｜歌曲{" "}
                    {course._count.songProposals}
                  </td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <Link
                        className="btn btn-ghost btn-xs"
                        href={`/admin/courses/${course.id}`}
                      >
                        查看
                      </Link>
                      {course.phase !== "COMPLETED" &&
                      course.phase !== "CANCELLED" ? (
                        <Link
                          className="btn btn-ghost btn-xs"
                          href={`/admin/courses/${course.id}/edit`}
                        >
                          編輯
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
