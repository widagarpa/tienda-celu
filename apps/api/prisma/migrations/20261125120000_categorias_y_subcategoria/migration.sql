-- (0.14.0) Categorías nuevas del catálogo real y subcategoría opcional del producto.
-- Solo agrega: los productos existentes quedan igual (sin subcategoría).

-- AlterEnum
ALTER TYPE "Category" ADD VALUE 'tablets';
ALTER TYPE "Category" ADD VALUE 'computadores';
ALTER TYPE "Category" ADD VALUE 'relojes';
ALTER TYPE "Category" ADD VALUE 'movilidad';
ALTER TYPE "Category" ADD VALUE 'otros';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "subcategory" TEXT;
