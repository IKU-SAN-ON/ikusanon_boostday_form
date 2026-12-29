"use client";

import { useEffect, useState } from "react";
import { memberApi } from "@/lib/memberApiClient";
import type { SongChoice } from "@/types/teamCourseMemberApi";
import { DIFFICULTY_LABELS } from "@/utils/teamCourseFormat";

export function SongSearchInput({
  token,
  excludedIds,
  disabled,
  onSelect,
}: {
  token: string;
  excludedIds: string[];
  disabled?: boolean;
  onSelect: (song: SongChoice) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SongChoice[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const songs = await memberApi<SongChoice[]>(
          token,
          `/api/team-courses/songs/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        setResults(songs);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError")
          return;
        setResults([]);
        setError(caught instanceof Error ? caught.message : "搜尋失敗。");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, token]);

  const visible = results.filter(
    (song) => !excludedIds.includes(song.chunirecId),
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <input
          className="input input-bordered w-full"
          value={query}
          disabled={disabled}
          placeholder="輸入歌名或歌手搜尋資料庫歌曲…"
          aria-label="搜尋歌曲"
          onChange={(event) => setQuery(event.target.value)}
        />
        {searching ? (
          <span className="loading loading-spinner loading-sm absolute right-3 top-3" />
        ) : null}
      </div>
      {error ? <p className="text-error text-sm">{error}</p> : null}
      {query.trim() && !searching && !error && visible.length === 0 ? (
        <p className="text-sm opacity-60">
          找不到符合的歌曲，或歌曲已在選票中。
        </p>
      ) : null}
      {visible.length > 0 ? (
        <div className="max-h-72 overflow-y-auto rounded-box border border-base-300 bg-base-100 shadow">
          {visible.map((song) => (
            <button
              key={song.chunirecId}
              type="button"
              className="flex w-full flex-col gap-1 border-b border-base-200 p-3 text-left last:border-0 hover:bg-base-200"
              onClick={() => {
                onSelect(song);
                setQuery("");
                setResults([]);
              }}
            >
              <span className="font-semibold">{song.title}</span>
              <span className="text-sm opacity-70">{song.artist}</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {song.difficulties.map((difficulty) => (
                  <span key={difficulty} className="badge badge-ghost badge-xs">
                    {DIFFICULTY_LABELS[difficulty] ?? difficulty}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
