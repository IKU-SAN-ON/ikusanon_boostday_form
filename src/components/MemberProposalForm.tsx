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
          返回提案列表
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

  const displayName = (discordId: string) =>
    state.discordDisplayNames[discordId] ?? discordId;
  const songVotes = new Map<
    string,
    {
      chunirecId: string;
      title: string;
      artist: string;
      voters: Set<string>;
      difficulties: Map<string, number>;
    }
  >();
  for (const proposal of state.allSongs) {
    const entry = songVotes.get(proposal.chunirecId) ?? {
      chunirecId: proposal.chunirecId,
      title: proposal.title,
      artist: proposal.artist,
      voters: new Set<string>(),
      difficulties: new Map<string, number>(),
    };
    entry.voters.add(proposal.proposerDiscordId);
    entry.difficulties.set(
      proposal.difficulty,
      (entry.difficulties.get(proposal.difficulty) ?? 0) + 1,
    );
    songVotes.set(proposal.chunirecId, entry);
  }
  const rankedSongVotes = [...songVotes.values()].sort(
    (a, b) => b.voters.size - a.voters.size || a.title.localeCompare(b.title),
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 p-5 sm:p-8">
      <div>
        <Link
          className="link text-sm"
          href={`/team-courses/propose/${encodeURIComponent(token)}`}
        >
          返回提案列表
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
          <span>此課題目前不允許提案：{state.course.blockedReason}</span>
        </div>
      ) : null}
      {!state.canEdit ? (
        <div className="alert" role="status">
          <span>
            {state.kind
              ? "目前無法修改提案。以下是你已提交的內容。"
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

      {state.topic ? (
        <section className="card card-border bg-base-100">
          <div className="card-body">
            <div className="flex items-center justify-between gap-3">
              <h2 className="card-title">所有主題提案</h2>
              <span className="badge badge-ghost">
                {state.allTopics.length}項
              </span>
            </div>
            {state.allTopics.length === 0 ? (
              <p className="text-sm opacity-60">尚未有主題提案。</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>提案者</th>
                      <th>主題</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.allTopics.map((proposal) => (
                      <tr key={proposal.id}>
                        <td title={proposal.proposerDiscordId}>
                          {displayName(proposal.proposerDiscordId)}
                        </td>
                        <td>{proposal.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {state.songs.length > 0 ? (
        <section className="card card-border bg-base-100">
          <div className="card-body">
            <div className="flex items-center justify-between gap-3">
              <h2 className="card-title">所有課題曲提案</h2>
              <span className="badge badge-ghost">
                {state.allSongs.length} 個歌曲項目
              </span>
            </div>
            {state.allSongs.length === 0 ? (
              <p className="text-sm opacity-60">尚未有課題曲提案。</p>
            ) : (
              <>
                <h3 className="mt-2 font-semibold">票數統計</h3>
                <div className="overflow-x-auto">
                  <table className="table table-sm">
                    <thead>
                      <tr>
                        <th>歌曲</th>
                        <th>藝人</th>
                        <th>票數</th>
                        <th>難度分佈</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rankedSongVotes.map((song) => (
                        <tr key={song.chunirecId}>
                          <td>{song.title}</td>
                          <td className="text-sm opacity-75">{song.artist}</td>
                          <td>{song.voters.size}</td>
                          <td className="text-xs">
                            {[...song.difficulties.entries()]
                              .map(
                                ([difficulty, count]) =>
                                  `${DIFFICULTY_LABELS[difficulty] ?? difficulty} × ${count}`,
                              )
                              .join("、")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-4 font-semibold">成員選票</h3>
                <div className="overflow-x-auto">
                  <table className="table table-sm">
                    <thead>
                      <tr>
                        <th>提案者</th>
                        <th>歌曲</th>
                        <th>曲師</th>
                        <th>難度</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.allSongs.map((proposal) => (
                        <tr key={proposal.id}>
                          <td title={proposal.proposerDiscordId}>
                            {displayName(proposal.proposerDiscordId)}
                          </td>
                          <td>{proposal.title}</td>
                          <td className="text-sm opacity-75">
                            {proposal.artist}
                          </td>
                          <td>
                            {DIFFICULTY_LABELS[proposal.difficulty] ??
                              proposal.difficulty}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>
      ) : null}
    </main>
  );
}
