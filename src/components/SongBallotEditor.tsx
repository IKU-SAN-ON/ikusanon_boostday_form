"use client";

import { useEffect, useState } from "react";
import { SongSearchInput } from "@/components/SongSearchInput";
import { memberApi } from "@/lib/memberApiClient";
import type {
  MemberProposalState,
  MemberSongProposal,
  SongChoice,
} from "@/types/teamCourseMemberApi";
import { DIFFICULTY_LABELS } from "@/utils/teamCourseFormat";

type Entry = {
  song: (SongChoice & { difficulty: string }) | null;
};

function toEntries(songs: MemberSongProposal[]): Entry[] {
  if (songs.length === 0) return [{ song: null }];
  return songs.map((song) => ({
    song: {
      chunirecId: song.chunirecId,
      title: song.title,
      artist: song.artist,
      difficulties: song.difficulties,
      difficulty: song.difficulty,
    },
  }));
}

export function SongBallotEditor({
  token,
  courseId,
  initialSongs,
  canEdit,
  onSaved,
}: {
  token: string;
  courseId: string;
  initialSongs: MemberSongProposal[];
  canEdit: boolean;
  onSaved: (state: MemberProposalState) => void;
}) {
  const [entries, setEntries] = useState<Entry[]>(() =>
    toEntries(initialSongs),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    setEntries(toEntries(initialSongs));
  }, [initialSongs]);

  function selectSong(index: number, song: SongChoice) {
    setEntries((current) =>
      current.map((entry, entryIndex) => {
        if (entryIndex !== index) return entry;
        const previousDifficulty = entry.song?.difficulty;
        const difficulty =
          previousDifficulty && song.difficulties.includes(previousDifficulty)
            ? previousDifficulty
            : song.difficulties[0];
        return { song: { ...song, difficulty } };
      }),
    );
    setSuccess(false);
  }

  function setDifficulty(index: number, difficulty: string) {
    setEntries((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index && entry.song
          ? { song: { ...entry.song, difficulty } }
          : entry,
      ),
    );
    setSuccess(false);
  }

  function removeSong(index: number) {
    setEntries((current) => {
      const next = current.filter((_, entryIndex) => entryIndex !== index);
      return next.length > 0 ? next : [{ song: null }];
    });
    setSuccess(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const songs = entries.flatMap((entry) => (entry.song ? [entry.song] : []));
    if (songs.length === 0) {
      setError("請至少選擇一首歌曲。");
      return;
    }
    setPending(true);
    setError(null);
    setSuccess(false);
    try {
      const state = await memberApi<MemberProposalState>(
        token,
        `/api/team-courses/${encodeURIComponent(courseId)}/proposal/songs`,
        {
          method: "PUT",
          body: {
            songs: songs.map((song) => ({
              chunirecId: song.chunirecId,
              difficulty: song.difficulty,
            })),
          },
        },
      );
      setEntries(toEntries(state.songs));
      onSaved(state);
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "儲存失敗。");
    } finally {
      setPending(false);
    }
  }

  if (!canEdit) {
    return (
      <section className="card card-border bg-base-100">
        <div className="card-body gap-3">
          <h2 className="card-title">你的課題曲提案</h2>
          {initialSongs.length === 0 ? (
            <p className="opacity-60">尚未提交課題曲。</p>
          ) : (
            <ol className="list-decimal space-y-2 pl-5">
              {initialSongs.map((song) => (
                <li key={song.slot}>
                  <strong>{song.title}</strong> — {song.artist}（
                  {DIFFICULTY_LABELS[song.difficulty] ?? song.difficulty}）
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    );
  }

  const selectedIds = entries.flatMap((entry) =>
    entry.song ? [entry.song.chunirecId] : [],
  );

  return (
    <form className="card card-border bg-base-100" onSubmit={submit}>
      <div className="card-body gap-4">
        <div>
          <h2 className="card-title">課題曲提案</h2>
          <p className="text-sm opacity-70">
            最多選擇 3 首不重複的歌曲，每首歌選擇一個資料庫中存在的難度。
          </p>
        </div>
        {error ? (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        ) : null}
        {success ? (
          <div className="alert alert-success" role="status">
            <span>課題曲提案已儲存。</span>
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          {entries.map((entry, index) => (
            <div
              key={entry.song?.chunirecId ?? `empty-${index}`}
              className="rounded-box border border-base-300 p-3"
            >
              {entry.song ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold">{entry.song.title}</div>
                      <div className="text-sm opacity-70">
                        {entry.song.artist}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={pending}
                      onClick={() => removeSong(index)}
                    >
                      移除
                    </button>
                  </div>
                  <label className="form-control max-w-xs">
                    <span className="label-text mb-1">難度</span>
                    <select
                      className="select select-bordered select-sm"
                      value={entry.song.difficulty}
                      disabled={pending}
                      onChange={(event) =>
                        setDifficulty(index, event.target.value)
                      }
                    >
                      {entry.song.difficulties.map((difficulty) => (
                        <option key={difficulty} value={difficulty}>
                          {DIFFICULTY_LABELS[difficulty] ?? difficulty}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : (
                <SongSearchInput
                  token={token}
                  disabled={pending}
                  excludedIds={selectedIds}
                  onSelect={(song) => selectSong(index, song)}
                />
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={pending || entries.length >= 3}
            onClick={() =>
              setEntries((current) => [...current, { song: null }])
            }
          >
            增加歌曲
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "儲存中…" : "提交課題曲提案"}
          </button>
        </div>
      </div>
    </form>
  );
}
