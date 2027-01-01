"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { TeamCourseActionButtons } from "@/components/TeamCourseActionButtons";
import { adminApi } from "@/lib/adminApiClient";
import type { TeamCourseDetailDto } from "@/types/teamCourseApi";
import {
  DIFFICULTY_LABELS,
  formatDateTime,
  PHASE_BADGE_CLASSES,
  PHASE_LABELS,
} from "@/utils/teamCourseFormat";

const JOB_LABELS: Record<string, string> = {
  START: "開始公告",
  TOPIC_RESULT: "主題抽選結果公告",
  SONGS_SELECTED: "課題曲抽選結果公告",
  FINISHED: "課題結束與得獎者公告",
};

const JOB_STATUS_LABELS: Record<string, string> = {
  PENDING: "等待發送",
  SENT: "已發送",
  CANCELLED: "已取消",
};

export function TeamCourseDetail({ courseId }: { courseId: string }) {
  const [course, setCourse] = useState<TeamCourseDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCourse(
        await adminApi<TeamCourseDetailDto>(
          `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}`,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "載入失敗。");
    }
  }, [courseId]);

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

  const terminal = course.phase === "COMPLETED" || course.phase === "CANCELLED";
  const songStats = new Map<
    string,
    {
      chunirecId: string;
      title: string;
      artist: string;
      supporters: Set<string>;
      difficulties: Map<string, number>;
    }
  >();
  for (const proposal of course.songProposals) {
    const entry = songStats.get(proposal.chunirecId) ?? {
      chunirecId: proposal.chunirecId,
      title: proposal.title,
      artist: proposal.artist,
      supporters: new Set<string>(),
      difficulties: new Map<string, number>(),
    };
    entry.supporters.add(proposal.proposerDiscordId);
    entry.difficulties.set(
      proposal.difficulty,
      (entry.difficulties.get(proposal.difficulty) ?? 0) + 1,
    );
    songStats.set(proposal.chunirecId, entry);
  }
  const rankedSongs = [...songStats.values()].sort(
    (a, b) =>
      b.supporters.size - a.supporters.size || a.title.localeCompare(b.title),
  );

  async function removeProposal(
    kind: "topics" | "songs",
    proposalId: string,
    label: string,
  ) {
    if (!window.confirm(`確定要移除「${label}」嗎？此操作無法復原。`)) return;
    setProposalError(null);
    setDeletingId(proposalId);
    try {
      await adminApi(
        `/api/v1/admin/team-courses/${encodeURIComponent(courseId)}/${kind}/${encodeURIComponent(proposalId)}`,
        { method: "DELETE" },
      );
      await load();
    } catch (caught) {
      setProposalError(
        caught instanceof Error ? caught.message : "移除提案失敗。",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link className="link text-sm" href="/admin">
          返回課題列表
        </Link>
        <div className="mt-2 flex flex-wrap items-start gap-4">
          <div>
            <h1 className="text-2xl font-bold">{course.name}</h1>
            <span className={`badge mt-2 ${PHASE_BADGE_CLASSES[course.phase]}`}>
              {PHASE_LABELS[course.phase]}
            </span>
          </div>
          <div className="ml-auto flex flex-col items-end gap-2">
            {!terminal ? (
              <Link
                className="btn btn-outline btn-sm"
                href={`/admin/courses/${course.id}/edit`}
              >
                編輯
              </Link>
            ) : null}
            <TeamCourseActionButtons
              courseId={course.id}
              phase={course.phase}
              onChanged={load}
            />
          </div>
        </div>
      </div>

      {course.blockedReason ? (
        <div className="alert alert-warning" role="alert">
          <span>
            <strong>需要處理：</strong>
            {course.blockedReason}
          </span>
        </div>
      ) : null}

      {proposalError ? (
        <div className="alert alert-error" role="alert">
          <span>{proposalError}</span>
        </div>
      ) : null}

      <section className="card card-border bg-base-100">
        <div className="card-body grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <div className="opacity-60">開始時間</div>
            <div>{formatDateTime(new Date(course.startsAt))}</div>
          </div>
          <div>
            <div className="opacity-60">主題提案截止</div>
            <div>{formatDateTime(new Date(course.topicDeadline))}</div>
          </div>
          <div>
            <div className="opacity-60">課題曲提案截止</div>
            <div>{formatDateTime(new Date(course.songDeadline))}</div>
          </div>
          <div>
            <div className="opacity-60">課題結束時間</div>
            <div>{formatDateTime(new Date(course.endsAt))}</div>
          </div>
          <div>
            <div className="opacity-60">公告頻道 ID</div>
            <div className="font-mono">{course.announcementChannelId}</div>
          </div>
          {course.completedAt ? (
            <div>
              <div className="opacity-60">實際完成時間</div>
              <div>{formatDateTime(new Date(course.completedAt))}</div>
            </div>
          ) : null}
          {course.winnerName ? (
            <div>
              <div className="opacity-60">得獎者</div>
              <div className="font-bold">
                {course.winnerName}（{course.winnerPoints ?? 0} 分）
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="card card-border bg-base-100">
        <div className="card-body">
          <div className="flex items-center justify-between gap-3">
            <h2 className="card-title">主題提案</h2>
            <span className="badge badge-ghost">
              {course.topicProposals.length} 項
            </span>
          </div>
          {course.selectedTopic ? (
            <div className="alert alert-success mt-2">
              <span>已選主題：{course.selectedTopic.text}</span>
            </div>
          ) : null}
          {course.topicProposals.length === 0 ? (
            <p className="text-sm opacity-60">尚未有主題提案。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>提案者</th>
                    <th>主題</th>
                    <th>最後更新</th>
                    {course.phase === "TOPIC_PROPOSALS" ? <th>操作</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {course.topicProposals.map((proposal) => (
                    <tr key={proposal.id}>
                      <td title={proposal.proposerDiscordId}>
                        {course.discordDisplayNames[
                          proposal.proposerDiscordId
                        ] ?? proposal.proposerDiscordId}
                      </td>
                      <td>{proposal.text}</td>
                      <td className="whitespace-nowrap text-xs">
                        {formatDateTime(new Date(proposal.updatedAt))}
                      </td>
                      {course.phase === "TOPIC_PROPOSALS" ? (
                        <td className="whitespace-nowrap">
                          <button
                            type="button"
                            className="btn btn-error btn-outline btn-xs"
                            disabled={deletingId === proposal.id}
                            onClick={() =>
                              void removeProposal(
                                "topics",
                                proposal.id,
                                proposal.text,
                              )
                            }
                          >
                            移除
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="card card-border bg-base-100">
        <div className="card-body">
          <div className="flex items-center justify-between gap-3">
            <h2 className="card-title">課題曲提案</h2>
            <span className="badge badge-ghost">
              {course.songProposals.length} 個歌曲項目
            </span>
          </div>

          {rankedSongs.length === 0 ? (
            <p className="text-sm opacity-60">尚未有課題曲提案。</p>
          ) : (
            <>
              <h3 className="mt-2 font-semibold">票數統計</h3>
              <div className="overflow-x-auto">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th>歌曲</th>
                      <th>曲師</th>
                      <th>票數</th>
                      <th>難度分佈</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankedSongs.map((song) => (
                      <tr key={song.chunirecId}>
                        <td>{song.title}</td>
                        <td className="text-sm opacity-75">{song.artist}</td>
                        <td>{song.supporters.size}</td>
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
                      <th>順位</th>
                      <th>歌曲</th>
                      <th>曲師</th>
                      <th>難度</th>
                      {course.phase === "SONG_PROPOSALS" ? <th>操作</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {course.songProposals.map((proposal) => (
                      <tr key={proposal.id}>
                        <td title={proposal.proposerDiscordId}>
                          {course.discordDisplayNames[
                            proposal.proposerDiscordId
                          ] ?? proposal.proposerDiscordId}
                        </td>
                        <td>{proposal.slot}</td>
                        <td>{proposal.title}</td>
                        <td className="text-sm opacity-75">
                          {proposal.artist}
                        </td>
                        <td>
                          {DIFFICULTY_LABELS[proposal.difficulty] ??
                            proposal.difficulty}
                        </td>
                        {course.phase === "SONG_PROPOSALS" ? (
                          <td>
                            <button
                              type="button"
                              className="btn btn-error btn-outline btn-xs"
                              disabled={deletingId === proposal.id}
                              onClick={() =>
                                void removeProposal(
                                  "songs",
                                  proposal.id,
                                  `${proposal.title}（${proposal.artist}）`,
                                )
                              }
                            >
                              移除
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {course.selectedSongs.length > 0 ? (
            <>
              <h3 className="mt-4 font-semibold">已選課題曲</h3>
              <ol className="list-decimal space-y-1 pl-5">
                {course.selectedSongs.map((song) => (
                  <li key={song.position}>
                    <strong>{song.title}</strong> — {song.artist}（
                    {DIFFICULTY_LABELS[song.difficulty] ?? song.difficulty}，
                    {song.voteCount} 票）
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </div>
      </section>

      {course.playerResults.length > 0 ? (
        <section className="card card-border bg-base-100">
          <div className="card-body">
            <h2 className="card-title">課題結果</h2>
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>玩家</th>
                    <th>分數</th>
                    <th>得獎</th>
                  </tr>
                </thead>
                <tbody>
                  {course.playerResults.map((result) => (
                    <tr key={result.id}>
                      <td>{result.playerName}</td>
                      <td>{result.score}</td>
                      <td>{result.isWinner ? "🏆" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {course.announcementJobs.length > 0 ? (
        <section className="card card-border bg-base-100">
          <div className="card-body">
            <h2 className="card-title">公告狀態</h2>
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>公告</th>
                    <th>狀態</th>
                    <th>嘗試次數</th>
                    <th>錯誤</th>
                  </tr>
                </thead>
                <tbody>
                  {course.announcementJobs.map((job) => (
                    <tr key={job.id}>
                      <td>{JOB_LABELS[job.kind] ?? job.kind}</td>
                      <td>{JOB_STATUS_LABELS[job.status] ?? job.status}</td>
                      <td>{job.attempts}</td>
                      <td className="max-w-md truncate text-xs text-error">
                        {job.lastError ?? ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
