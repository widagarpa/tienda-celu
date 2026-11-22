-- CreateEnum
CREATE TYPE "TradeInVerdict" AS ENUM ('comprable', 'revision_en_tienda', 'no_comprable');

-- CreateEnum
CREATE TYPE "ImeiCheckStatus" AS ENUM ('pendiente', 'sin_reporte', 'reportado');

-- AlterTable
ALTER TABLE "TradeInPrice" ADD COLUMN     "newPriceCop" INTEGER;

-- AlterTable
ALTER TABLE "TradeInRequest" ADD COLUMN     "imeiCheckStatus" "ImeiCheckStatus",
ADD COLUMN     "imeiCheckedAt" TIMESTAMP(3),
ADD COLUMN     "imeiCheckedBy" TEXT,
ADD COLUMN     "newPriceCop" INTEGER,
ADD COLUMN     "percentOfNew" DOUBLE PRECISION,
ADD COLUMN     "verdict" "TradeInVerdict";

