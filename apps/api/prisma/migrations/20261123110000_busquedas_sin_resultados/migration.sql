-- (0.10.0) Búsquedas sin resultados, agrupadas: lo que la gente pide y la tienda no tiene. Sin datos personales.

-- CreateTable
CREATE TABLE "SearchMiss" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "example" TEXT NOT NULL,
    "category" "Category",
    "phoneModelId" TEXT,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstSearchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSearchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchMiss_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SearchMiss_key_key" ON "SearchMiss"("key");

-- CreateIndex
CREATE INDEX "SearchMiss_lastSearchedAt_idx" ON "SearchMiss"("lastSearchedAt");

