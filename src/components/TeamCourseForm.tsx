"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { TeamCourseFormValues } from "@/app/admin/courses/form-types";
import type { TeamCoursePhase } from "@/generated/prisma/client";
import { adminApi } from "@/lib/adminApiClient";
import type { DiscordChannelOption } from "@/services/discord/botApi";

type Field = keyof TeamCourseFormValues;

const EDITABLE_BY_PHASE: Record<TeamCoursePhase, Set<Field>> = {
  SCHEDULED: new Set([
    "name",
    "announcementChannelId",
    "startsAt",
    "topicDeadline",
    "songDeadline",
    "endsAt",
  ]),
  TOPIC_PROPOSALS: new Set([
    "name",
    "announcementChannelId",
    "topicDeadline",
    "songDeadline",
    "endsAt",
  ]),
  SONG_PROPOSALS: new Set([
    "name",
    "announcementChannelId",
    "songDeadline",
    "endsAt",
  ]),
  ACTIVE: new Set(["name", "announcementChannelId", "endsAt"]),
  COMPLETED: new Set(),
  CANCELLED: new Set(),
};

const FIELD_LABELS: Record<Field, string> = {
  name: "課題名稱",
  announcementChannelId: "公告頻道 ID",
  startsAt: "開始時間",
  topicDeadline: "主題提案截止",
  songDeadline: "課題曲提案截止",
  endsAt: "課題結束時間",
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalInput(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

export function TeamCourseForm({
  mode,
  courseId,
  phase,
  initial,
}: {
  mode: "create" | "edit";
  courseId?: string;
  phase?: TeamCoursePhase;
  initial: TeamCourseFormValues;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<Field, string>>({
    name: initial.name,
    announcementChannelId: initial.announcementChannelId,
    startsAt: toLocalInput(initial.startsAt),
    topicDeadline: toLocalInput(initial.topicDeadline),
    songDeadline: toLocalInput(initial.songDeadline),
    endsAt: toLocalInput(initial.endsAt),
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [channels, setChannels] = useState<DiscordChannelOption[] | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    adminApi<DiscordChannelOption[]>("/api/v1/admin/discord/channels")
      .then((items) => {
        if (active) setChannels(items);
      })
      .catch((caught) => {
        if (active) {
          setChannelError(
            caught instanceof Error ? caught.message : "無法取得頻道列表。",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const editable = phase
    ? EDITABLE_BY_PHASE[phase]
    : new Set<Field>(Object.keys(values) as Field[]);
  const isEditable = (field: Field) => editable.has(field);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const payload: Partial<TeamCourseFormValues> = {};
    for (const field of Object.keys(values) as Field[]) {
      if (!isEditable(field)) continue;
      if (field === "name" || field === "announcementChannelId") {
        payload[field] = values[field];
      } else {
        const iso = fromLocalInput(values[field]);
        if (!iso) {
          setError(`${FIELD_LABELS[field]} 不是有效的時間。`);
          return;
        }
        payload[field] = iso;
      }
    }

    setPending(true);
    try {
      if (mode === "create") {
        const course = await adminApi<{ id: string }>(
          "/api/v1/admin/team-courses",
          { method: "POST", body: payload },
        );
        router.push(`/admin/courses/${course.id}`);
        router.refresh();
      } else {
        if (!courseId) {
          setError("缺少課題 ID。");
          return;
        }
        await adminApi<{ id: string }>(
          `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}`,
          { method: "PATCH", body: payload },
        );
        router.push(`/admin/courses/${courseId}`);
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "儲存失敗。");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card card-border bg-base-100" onSubmit={submit}>
      <div className="card-body gap-5">
        {error ? (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <label className="form-control w-full">
            <span className="label-text mb-1">課題名稱</span>
            <input
              className="input input-bordered w-full"
              value={values.name}
              maxLength={100}
              required
              disabled={!isEditable("name")}
              onChange={(event) =>
                setValues({ ...values, name: event.target.value })
              }
            />
          </label>

          <div className="form-control w-full">
            <span className="label-text mb-1">公告頻道</span>
            {channels !== null ? (
              <select
                className="select select-bordered w-full"
                value={values.announcementChannelId}
                required
                disabled={!isEditable("announcementChannelId")}
                onChange={(event) =>
                  setValues({
                    ...values,
                    announcementChannelId: event.target.value,
                  })
                }
              >
                <option value="">請選擇公告頻道</option>
                {values.announcementChannelId &&
                !channels.some(
                  (channel) => channel.id === values.announcementChannelId,
                ) ? (
                  <option value={values.announcementChannelId}>
                    目前頻道（{values.announcementChannelId}）
                  </option>
                ) : null}
                {channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    #{channel.name}
                    {channel.category ? `（${channel.category}）` : ""}
                  </option>
                ))}
              </select>
            ) : channelError ? (
              <>
                <input
                  className="input input-bordered w-full font-mono"
                  value={values.announcementChannelId}
                  required
                  disabled={!isEditable("announcementChannelId")}
                  placeholder="無法載入列表，請手動輸入頻道 ID"
                  onChange={(event) =>
                    setValues({
                      ...values,
                      announcementChannelId: event.target.value,
                    })
                  }
                />
                <span className="mt-1 text-xs text-warning">
                  {channelError} 可手動輸入頻道 ID。
                </span>
              </>
            ) : (
              <div className="input input-bordered flex items-center gap-2 opacity-70">
                <span className="loading loading-spinner loading-sm" />
                正在載入頻道…
              </div>
            )}
          </div>
        </div>

        <p className="text-sm opacity-60">
          時間以電腦所在時區顯示。你的電腦時區為{" "}
          {Intl.DateTimeFormat().resolvedOptions().timeZone}。
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          {(
            ["startsAt", "topicDeadline", "songDeadline", "endsAt"] as const
          ).map((field) => (
            <label className="form-control w-full" key={field}>
              <span className="label-text mb-1">{FIELD_LABELS[field]}</span>
              <input
                type="datetime-local"
                step={60}
                className="input input-bordered w-full"
                value={values[field]}
                required={isEditable(field)}
                disabled={!isEditable(field)}
                suppressHydrationWarning
                onChange={(event) =>
                  setValues({ ...values, [field]: event.target.value })
                }
              />
            </label>
          ))}
        </div>

        <div className="card-actions justify-end">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "儲存中…" : mode === "create" ? "建立課題" : "儲存變更"}
          </button>
        </div>
      </div>
    </form>
  );
}
