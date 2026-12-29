import type {
  chunithmDifficulty,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { searchSongs } from "@/services/songs/getsong";

type Db = PrismaClient | Prisma.TransactionClient;

const DIFFICULTY_ORDER: chunithmDifficulty[] = [
  "BAS",
  "ADV",
  "EXP",
  "MAS",
  "ULT",
];

export type CatalogSongSummary = {
  chunirecId: string;
  title: string;
  artist: string;
  difficulties: chunithmDifficulty[];
};

/** Resolve canonical song IDs and their available difficulties. */
export async function lookupCatalogSongs(
  ids: string[],
  db: Db = prisma,
): Promise<CatalogSongSummary[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];
  const songs = await db.chunithmSong.findMany({
    where: { chunirec_id: { in: unique } },
    select: {
      chunirec_id: true,
      title: true,
      artist: true,
      diffs: { select: { difficulty: true } },
    },
  });
  return songs.map((song) => ({
    chunirecId: song.chunirec_id,
    title: song.title,
    artist: song.artist,
    difficulties: DIFFICULTY_ORDER.filter((difficulty) =>
      song.diffs.some((diff) => diff.difficulty === difficulty),
    ),
  }));
}

/** Song-level fuzzy search for member song proposal forms. */
export async function searchCatalogSongs(query: string, limit = 20) {
  const songs = await searchSongs(query, limit);
  return songs.map((song) => ({
    chunirecId: song.chunirec_id,
    title: song.title,
    artist: song.artist,
    difficulties: song.difficulties,
  }));
}
