"use client";

import { useState } from "react";
import { memberApi } from "@/lib/memberApiClient";
import type { MemberProposalState } from "@/types/teamCourseMemberApi";

export function TopicProposalEditor({
  token,
  courseId,
  initialText,
  canEdit,
  onSaved,
}: {
  token: string;
  courseId: string;
  initialText: string | null;
  canEdit: boolean;
  onSaved: (state: MemberProposalState) => void;
}) {
  const [text, setText] = useState(initialText ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(false);
    try {
      const state = await memberApi<MemberProposalState>(
        token,
        `/api/v1/team-courses/${encodeURIComponent(courseId)}/proposal/topic`,
        { method: "PUT", body: { text } },
      );
      setText(state.topic ?? "");
      onSaved(state);
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "儲存失敗。");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card card-border bg-base-100" onSubmit={submit}>
      <div className="card-body gap-4">
        <h2 className="card-title">主題提案</h2>
        {error ? (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        ) : null}
        {success ? (
          <div className="alert alert-success" role="status">
            <span>主題提案已儲存。</span>
          </div>
        ) : null}
        <label className="form-control">
          <span className="label-text mb-1">你想提出的主題</span>
          <textarea
            className="textarea textarea-bordered min-h-28 w-full"
            value={text}
            maxLength={200}
            required
            disabled={!canEdit || pending}
            placeholder="例如：速度較快的歌曲"
            onChange={(event) => {
              setText(event.target.value);
              setSuccess(false);
            }}
          />
          <span className="label-text-alt mt-1 self-end opacity-60">
            {text.length} / 200
          </span>
        </label>
        {canEdit ? (
          <div className="card-actions justify-end">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={pending}
            >
              {pending
                ? "儲存中…"
                : initialText
                  ? "更新主題提案"
                  : "提交主題提案"}
            </button>
          </div>
        ) : null}
      </div>
    </form>
  );
}
