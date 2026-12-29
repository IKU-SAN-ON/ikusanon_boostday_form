"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SongBallotEditor } from "@/components/SongBallotEditor";
import { TopicProposalEditor } from "@/components/TopicProposalEditor";
import { memberApi } from "@/lib/memberApiClient";
import type { MemberProposalState } from "@/types/teamCourseMemberApi";
import { DIFFICULTY_LABELS, formatDateTime } from "@/utils/teamCourseFormat";

const KIND_LABELS: Record<string, string> = {
  TOPIC: "主題提案",
  SONGS: "課題曲提案",
};

export function MemberProposalForm({
  token,
  courseId,
}: {
  token: string;
  courseId: string;
}) {
  const [state, setState] = useState<MemberProposalState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setState(
        await memberApi<MemberProposalState>(
          token,
          `/api/team-courses/${encodeURIComponent(courseId)}/proposal`,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "載入失敗。");
    }
  }, [token, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-5 p-5 sm:p-8">
        <Link
          className="link text-sm"
          href={`/team-courses/propose/${encodeURIComponent(token)}`}
        >
          ← 返回提案列表
        </Link>
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      </main>
    );
  }
  if (!state) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center justify-center p-5">
        <span className="loading loading-spinner loading-lg" />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-5 p-5 sm:p-8">
      <div>
        <Link
          className="link text-sm"
          href={`/team-courses/propose/${encodeURIComponent(token)}`}
        >
          ← 返回提案列表
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-3xl font-bold">{state.course.name}</h1>
          {state.kind ? (
            <span className="badge badge-lg badge-info">
              {KIND_LABELS[state.kind]}
            </span>
          ) : null}
        </div>
        {state.deadline ? (
          <p className="mt-2 text-sm opacity-70">
            截止時間：{formatDateTime(new Date(state.deadline))}
          </p>
        ) : null}
      </div>

      {state.course.blockedReason ? (
        <div className="alert alert-warning" role="alert">
          <span>此課題目前暫停提案：{state.course.blockedReason}</span>
        </div>
      ) : null}
      {!state.canEdit ? (
        <div className="alert" role="status">
          <span>
            {state.kind
              ? "此階段已截止或目前無法修改提案。以下是你已提交的內容。"
              : "此課題目前不在提案階段。"}
          </span>
        </div>
      ) : null}

      {state.kind === "TOPIC" ? (
        <TopicProposalEditor
          token={token}
          courseId={courseId}
          initialText={state.topic}
          canEdit={state.canEdit}
          onSaved={setState}
        />
      ) : null}
      {state.kind === "SONGS" ? (
        <SongBallotEditor
          token={token}
          courseId={courseId}
          initialSongs={state.songs}
          canEdit={state.canEdit}
          onSaved={setState}
        />
      ) : null}
      {state.kind === null ? (
        <section className="card card-border bg-base-100">
          <div className="card-body">
            <h2 className="card-title">目前已提交的提案</h2>
            {state.topic ? <p>主題：{state.topic}</p> : null}
            {state.songs.length > 0 ? (
              <ol className="list-decimal space-y-1 pl-5">
                {state.songs.map((song) => (
                  <li key={song.slot}>
                    {song.title} — {song.artist}（
                    {DIFFICULTY_LABELS[song.difficulty] ?? song.difficulty}）
                  </li>
                ))}
              </ol>
            ) : null}
            {!state.topic && state.songs.length === 0 ? (
              <p className="opacity-60">沒有已提交的提案。</p>
            ) : null}
          </div>
        </section>
      ) : null}
    </main>
  );
}
