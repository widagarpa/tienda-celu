-- (IA-04) Gasto diario del asistente: sobrevive a los deploys.

-- CreateTable
CREATE TABLE "ChatDailySpend" (
    "day" TEXT NOT NULL,
    "usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatDailySpend_pkey" PRIMARY KEY ("day")
);

