-- (0.17.0) Subcategorías administradas desde el panel. Product.subcategory sigue siendo texto: guarda la key.

-- CreateTable
CREATE TABLE "Subcategory" (
    "id" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subcategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Subcategory_category_position_idx" ON "Subcategory"("category", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Subcategory_category_key_key" ON "Subcategory"("category", "key");

-- Siembra: SUBCATEGORIES del contrato 0.16.0, en el mismo orden (forros y vidrios no tenían).
INSERT INTO "Subcategory" ("id", "category", "key", "label", "position", "updatedAt")
SELECT v.id, v.category::"Category", v.key, v.label, v.position, CURRENT_TIMESTAMP
FROM (VALUES
    ('sc_celulares_smartphones', 'celulares', 'smartphones', 'Smartphones', 0),
    ('sc_celulares_telefonos-basicos', 'celulares', 'telefonos-basicos', 'Teléfonos básicos', 1),
    ('sc_cargadores_cargadores', 'cargadores', 'cargadores', 'Cargadores', 0),
    ('sc_cargadores_cables', 'cargadores', 'cables', 'Cables', 1),
    ('sc_cargadores_adaptadores', 'cargadores', 'adaptadores', 'Adaptadores', 2),
    ('sc_cargadores_power-banks', 'cargadores', 'power-banks', 'Power banks', 3),
    ('sc_audio_audifonos', 'audio', 'audifonos', 'Audífonos', 0),
    ('sc_audio_parlantes', 'audio', 'parlantes', 'Parlantes', 1),
    ('sc_audio_asistentes-de-voz', 'audio', 'asistentes-de-voz', 'Asistentes de voz', 2),
    ('sc_gaming_consolas', 'gaming', 'consolas', 'Consolas', 0),
    ('sc_accesorios_para-ipad', 'accesorios', 'para-ipad', 'Para iPad', 0),
    ('sc_tablets_ipad', 'tablets', 'ipad', 'iPad', 0),
    ('sc_tablets_tablets-android', 'tablets', 'tablets-android', 'Tablets Android', 1),
    ('sc_computadores_macbook', 'computadores', 'macbook', 'MacBook', 0),
    ('sc_computadores_portatiles', 'computadores', 'portatiles', 'Portátiles', 1),
    ('sc_relojes_smartwatch', 'relojes', 'smartwatch', 'Smartwatch', 0),
    ('sc_relojes_bandas', 'relojes', 'bandas', 'Bandas', 1),
    ('sc_movilidad_scooters', 'movilidad', 'scooters', 'Scooters', 0),
    ('sc_otros_drones', 'otros', 'drones', 'Drones', 0),
    ('sc_otros_internet-satelital', 'otros', 'internet-satelital', 'Internet satelital', 1)
) AS v(id, category, key, label, position);
