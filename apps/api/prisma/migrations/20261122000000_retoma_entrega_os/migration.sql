-- CreateEnum
CREATE TYPE "OperatingSystem" AS ENUM ('ios', 'android');

-- CreateEnum
CREATE TYPE "FulfillmentMethod" AS ENUM ('domicilio', 'recoger_en_tienda');

-- CreateEnum
CREATE TYPE "TradeInStatus" AS ENUM ('recibida', 'en_revision', 'oferta_enviada', 'aceptada', 'rechazada', 'completada', 'cancelada');

-- CreateEnum
CREATE TYPE "TradeInValuationMode" AS ENUM ('en_linea', 'en_tienda');

-- CreateEnum
CREATE TYPE "TradeInHandover" AS ENUM ('en_tienda', 'domicilio');

-- CreateEnum
CREATE TYPE "TimeSlot" AS ENUM ('manana', 'tarde');

-- AlterTable
ALTER TABLE "PhoneModel" ADD COLUMN     "os" "OperatingSystem";

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "fulfillmentMethod" "FulfillmentMethod" NOT NULL DEFAULT 'domicilio';

-- CreateTable
CREATE TABLE "TradeInPrice" (
    "id" TEXT NOT NULL,
    "phoneModelId" TEXT NOT NULL,
    "storageGb" INTEGER NOT NULL,
    "baseValueCop" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeInPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeInSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeInSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeInRequest" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "TradeInStatus" NOT NULL DEFAULT 'recibida',
    "valuationMode" "TradeInValuationMode" NOT NULL,
    "handover" "TradeInHandover" NOT NULL,
    "phoneModelId" TEXT NOT NULL,
    "storageGb" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "adjustments" JSONB NOT NULL,
    "baseValueCop" INTEGER NOT NULL,
    "estimateCop" INTEGER NOT NULL,
    "minEstimateCop" INTEGER NOT NULL,
    "finalOfferCop" INTEGER,
    "targetVariantId" TEXT,
    "imei" TEXT,
    "notes" TEXT,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerWhatsapp" TEXT NOT NULL,
    "customerEmail" TEXT,
    "pickupAddress" JSONB,
    "preferredDate" TEXT,
    "preferredTimeSlot" "TimeSlot",
    "orderId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeInRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeInStatusChange" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" "TradeInStatus" NOT NULL,
    "note" TEXT,
    "userId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradeInStatusChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TradeInPrice_phoneModelId_storageGb_key" ON "TradeInPrice"("phoneModelId", "storageGb");

-- CreateIndex
CREATE UNIQUE INDEX "TradeInRequest_code_key" ON "TradeInRequest"("code");

-- CreateIndex
CREATE UNIQUE INDEX "TradeInRequest_orderId_key" ON "TradeInRequest"("orderId");

-- CreateIndex
CREATE INDEX "TradeInRequest_status_createdAt_idx" ON "TradeInRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "TradeInRequest_customerId_idx" ON "TradeInRequest"("customerId");

-- CreateIndex
CREATE INDEX "TradeInStatusChange_requestId_at_idx" ON "TradeInStatusChange"("requestId", "at");

-- AddForeignKey
ALTER TABLE "TradeInPrice" ADD CONSTRAINT "TradeInPrice_phoneModelId_fkey" FOREIGN KEY ("phoneModelId") REFERENCES "PhoneModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeInRequest" ADD CONSTRAINT "TradeInRequest_phoneModelId_fkey" FOREIGN KEY ("phoneModelId") REFERENCES "PhoneModel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeInRequest" ADD CONSTRAINT "TradeInRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeInRequest" ADD CONSTRAINT "TradeInRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeInStatusChange" ADD CONSTRAINT "TradeInStatusChange_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TradeInRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

