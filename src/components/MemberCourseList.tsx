"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { memberApi } from "@/lib/memberApiClient";
import type { AvailableTeamCourse } from "@/types/teamCourseMemberApi";
import { formatDateTime } from "@/utils/teamCourseFormat";

export function MemberCourseList({ token }: { token: string }) {
  const [courses, setCourses] = useState<AvailableTeamCourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCourses(
        await memberApi<AvailableTeamCourse[]>(
          token,
          "/api/v1/team-courses/available",
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "載入失敗。");
      setCourses([]);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 p-5 sm:p-8">
      <header>
        <p className="text-sm opacity-60">IKUSANON 團隊課題</p>
        <h1 className="mt-1 text-3xl font-bold">提案列表</h1>
        <p className="mt-2 opacity-70">
          選擇目前開放的課題，提交或修改你的主題及課題曲提案。
        </p>
      </header>

      {error ? (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      {courses === null ? (
        <div className="flex justify-center py-16">
          <span className="loading loading-spinner loading-lg" />
        </div>
      ) : courses.length === 0 && !error ? (
        <div className="card card-border bg-base-100">
          <div className="card-body items-center py-12 text-center">
            <h2 className="card-title">目前沒有開放的提案</h2>
            <p className="opacity-70">請在提案期間再回來查看。</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {courses.map((course) => (
            <Link
              key={course.id}
              className="card card-border bg-base-100 transition hover:border-primary"
              href={`/team-courses/propose/${encodeURIComponent(token)}/${encodeURIComponent(course.id)}`}
            >
              <div className="card-body gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="card-title">{course.name}</h2>
                  <span
                    className={`badge ${
                      course.kind === "TOPIC" ? "badge-info" : "badge-secondary"
                    }`}
                  >
                    {course.kind === "TOPIC" ? "主題提案" : "課題曲提案"}
                  </span>
                </div>
                <p className="text-sm opacity-70">
                  截止時間：{formatDateTime(new Date(course.deadline))}
                </p>
                <p className="text-sm">
                  {course.submission ? (
                    <span className="text-success">已提交，點擊查看或修改</span>
                  ) : (
                    <span className="opacity-60">尚未提交</span>
                  )}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
