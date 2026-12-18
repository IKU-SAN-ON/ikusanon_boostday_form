-- Split the chart-level "chunithmSong" table into a song-level "chunithmSong"
-- table and a chart-level "chunithmSongDiff" table.
-- Song data is re-synced from the external source after deploy.
DROP TABLE "chunithmSong";

-- CreateTable
CREATE TABLE "chunithmSong" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "artist" TEXT NOT NULL,
    "genre" TEXT NOT NULL,
    "img_name" TEXT,
    "chunirec_id" TEXT NOT NULL,
    "search_terms" TEXT NOT NULL,

    CONSTRAINT "chunithmSong_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chunithmSongDiff" (
    "id" SERIAL NOT NULL,
    "songId" INTEGER NOT NULL,
    "const" DOUBLE PRECISION NOT NULL,
    "difficulty" "chunithmDifficulty" NOT NULL,
    "notes" INTEGER NOT NULL,
    "unknown" BOOLEAN NOT NULL,

    CONSTRAINT "chunithmSongDiff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chunithmSong_chunirec_id_key" ON "chunithmSong"("chunirec_id");

-- CreateIndex
CREATE INDEX "chunithmSongDiff_difficulty_idx" ON "chunithmSongDiff"("difficulty");

-- CreateIndex
CREATE UNIQUE INDEX "chunithmSongDiff_songId_difficulty_key" ON "chunithmSongDiff"("songId", "difficulty");

-- AddForeignKey
ALTER TABLE "chunithmSongDiff" ADD CONSTRAINT "chunithmSongDiff_songId_fkey" FOREIGN KEY ("songId") REFERENCES "chunithmSong"("id") ON DELETE CASCADE ON UPDATE CASCADE;
