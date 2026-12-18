import type { ChunithmSong, ChunithmSongDifficulty } from "@/lib/definitions";
import { prisma } from "@/lib/prisma";
import { buildSearchText } from "@/utils/buildSearchText";
import { invalidateSongCache } from "./getsong";

type IncomingDiff = {
  const: number;
  difficulty: ChunithmSongDifficulty;
  notes: number;
  unknown: boolean;
};

/**
 * Upserts a list of Chunithm songs into the database. Song-level metadata is
 * stored once per `chunirec_id`, chart-level data (difficulty, const, notes,
 * unknown) in `chunithmSongDiff`. Songs/charts that are no longer present in
 * the incoming data are deleted.
 * @param incomingSongs - An array of ChunithmSong objects to be upserted.
 * @returns A promise that resolves when the operation is complete.
 * @throws Will throw an error if the database operation fails.
 */
export async function upsertChuSongs(
  incomingSongs: ChunithmSong[],
): Promise<void> {
  try {
    const existingSongs = await prisma.chunithmSong.findMany({
      select: {
        id: true,
        title: true,
        artist: true,
        genre: true,
        img_name: true,
        chunirec_id: true,
        search_terms: true,
        diffs: {
          select: {
            id: true,
            const: true,
            difficulty: true,
            notes: true,
            unknown: true,
          },
        },
      },
    });

    const existingSongMap = new Map(
      existingSongs.map((song) => [song.chunirec_id, song]),
    );

    // Group incoming chart rows by song.
    const incomingBySong = new Map<string, ChunithmSong[]>();
    for (const song of incomingSongs) {
      const group = incomingBySong.get(song.chunirec_id);
      if (group) group.push(song);
      else incomingBySong.set(song.chunirec_id, [song]);
    }

    const toCreate: {
      chunirec_id: string;
      title: string;
      artist: string;
      genre: string;
      img_name: string;
      search_terms: string;
      diffs: IncomingDiff[];
    }[] = [];
    const toUpdateSongs: {
      id: number;
      data: {
        title: string;
        artist: string;
        genre: string;
        img_name: string;
        search_terms: string;
      };
    }[] = [];
    const toCreateDiffs: (IncomingDiff & { songId: number })[] = [];
    const toUpdateDiffs: {
      id: number;
      data: { const: number; notes: number; unknown: boolean };
    }[] = [];
    const toDeleteDiffs: number[] = [];

    for (const [chunirecId, songs] of incomingBySong) {
      const first = songs[0];
      const songMetadata = {
        title: first.title,
        artist: first.artist,
        genre: first.genre,
        img_name: first.img,
        search_terms: buildSearchText(first),
      };

      const incomingDiffs = new Map<ChunithmSongDifficulty, IncomingDiff>();
      for (const song of songs) {
        incomingDiffs.set(song.diff, {
          const: song.const,
          difficulty: song.diff,
          notes: song.notes,
          unknown: song.unknown,
        });
      }

      const existingSong = existingSongMap.get(chunirecId);
      if (!existingSong) {
        toCreate.push({
          chunirec_id: chunirecId,
          ...songMetadata,
          diffs: [...incomingDiffs.values()],
        });
        continue;
      }

      const isSongChanged =
        existingSong.title !== songMetadata.title ||
        existingSong.artist !== songMetadata.artist ||
        existingSong.genre !== songMetadata.genre ||
        existingSong.img_name !== songMetadata.img_name ||
        existingSong.search_terms !== songMetadata.search_terms;

      if (isSongChanged) {
        toUpdateSongs.push({ id: existingSong.id, data: songMetadata });
      }

      const existingDiffs = new Map(
        existingSong.diffs.map((diff) => [diff.difficulty, diff]),
      );

      for (const diff of incomingDiffs.values()) {
        const existingDiff = existingDiffs.get(diff.difficulty);
        if (!existingDiff) {
          toCreateDiffs.push({ songId: existingSong.id, ...diff });
        } else if (
          existingDiff.const !== diff.const ||
          existingDiff.notes !== diff.notes ||
          existingDiff.unknown !== diff.unknown
        ) {
          toUpdateDiffs.push({
            id: existingDiff.id,
            data: {
              const: diff.const,
              notes: diff.notes,
              unknown: diff.unknown,
            },
          });
        }
      }

      for (const [difficulty, existingDiff] of existingDiffs) {
        if (!incomingDiffs.has(difficulty)) {
          toDeleteDiffs.push(existingDiff.id);
        }
      }
    }

    // Songs that exist in the database but not in the incoming data.
    const toDeleteSongs = existingSongs
      .filter((song) => !incomingBySong.has(song.chunirec_id))
      .map((song) => song.id);

    // Perform the database operations in a transaction
    await prisma.$transaction(
      async (tx) => {
        if (toDeleteSongs.length > 0) {
          await tx.chunithmSong.deleteMany({
            where: { id: { in: toDeleteSongs } },
          });
        }

        for (const update of toUpdateSongs) {
          await tx.chunithmSong.update({
            where: { id: update.id },
            data: update.data,
          });
        }

        if (toCreate.length > 0) {
          const createdSongs = await tx.chunithmSong.createManyAndReturn({
            data: toCreate.map((song) => ({
              chunirec_id: song.chunirec_id,
              title: song.title,
              artist: song.artist,
              genre: song.genre,
              img_name: song.img_name,
              search_terms: song.search_terms,
            })),
            select: { id: true, chunirec_id: true },
          });

          const createdIdByChunirec = new Map(
            createdSongs.map((song) => [song.chunirec_id, song.id]),
          );

          const createdDiffs = toCreate.flatMap((song) => {
            const songId = createdIdByChunirec.get(song.chunirec_id);
            if (songId === undefined) {
              throw new Error(
                `Failed to create song "${song.chunirec_id}": id not returned`,
              );
            }
            return song.diffs.map((diff) => ({ songId, ...diff }));
          });

          if (createdDiffs.length > 0) {
            await tx.chunithmSongDiff.createMany({ data: createdDiffs });
          }
        }

        if (toCreateDiffs.length > 0) {
          await tx.chunithmSongDiff.createMany({ data: toCreateDiffs });
        }

        for (const update of toUpdateDiffs) {
          await tx.chunithmSongDiff.update({
            where: { id: update.id },
            data: update.data,
          });
        }

        if (toDeleteDiffs.length > 0) {
          await tx.chunithmSongDiff.deleteMany({
            where: { id: { in: toDeleteDiffs } },
          });
        }
      },
      {
        maxWait: 15000, // 15 seconds
        timeout: 30000, // 30 seconds
      },
    );

    invalidateSongCache();
  } catch (error) {
    console.error("Error in upsertChuSongs:", error);
    throw error;
  }
}
