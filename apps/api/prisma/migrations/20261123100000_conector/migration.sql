-- (0.10.0) Compatibilidad por conector: un cable USB-C a USB-C no le sirve a un iPhone 14 (Lightning).
-- Columnas opcionales: lo existente sigue igual hasta que se carguen los conectores (seed o panel).

-- CreateEnum
CREATE TYPE "Connector" AS ENUM ('lightning', 'usb_c', 'micro_usb');

-- AlterTable
ALTER TABLE "PhoneModel" ADD COLUMN     "connector" "Connector";

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "connector" "Connector";
