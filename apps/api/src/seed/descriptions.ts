/**
 * Descripciones cortas de los productos del catálogo inicial (API-10).
 *
 * - Productos de marca: redacción propia a partir de las fichas técnicas OFICIALES (nov. 2026):
 *   support.apple.com (especificaciones técnicas de cada iPhone), samsung.com, mi.com (Xiaomi),
 *   motorola.com y su centro de soporte, playstation.com y xbox.com. No se copian textos de las marcas.
 * - Genéricos (sin sitio oficial): describen el tipo de producto, sin inventar datos técnicos.
 * - Lo propio de la tienda (revisado, garantía, qué incluye) va al final de la frase.
 *
 * Tienen prioridad sobre la `description` de cada producto en data.ts y de los fixtures.
 * Para aplicarlas en una base que ya tiene catálogo, sin tocar precios ni stock:
 *   npm run db:descriptions -w apps/api
 */
export const productDescriptions: Record<string, string> = {
  // --- Apple ----------------------------------------------------------------
  "iphone-11-reacondicionado":
    'Pantalla Liquid Retina de 6,1", chip A13 Bionic y doble cámara de 12 MP (gran angular y ultra gran angular) con modo Noche. Revisado en 30 puntos, con batería medida y garantía de tienda.',
  "iphone-12-reacondicionado":
    'Pantalla OLED Super Retina XDR de 6,1" con frente Ceramic Shield, chip A14 Bionic y 5G. Unidad revisada, con cable y garantía de tienda.',
  "iphone-13-reacondicionado":
    'Pantalla Super Retina XDR de 6,1", chip A15 Bionic y doble cámara de 12 MP con modo Cine y modo Noche. Revisado y probado, con cable y garantía de tienda.',
  "iphone-14-reacondicionado":
    'Pantalla Super Retina XDR de 6,1", chip A15 Bionic, modo Acción para video estable y Detección de Choques. Batería por encima del 90 % e incluye cable USB-C a Lightning.',
  "iphone-15-nuevo":
    "Dynamic Island, cámara principal de 48 MP con zoom óptico 2x, chip A16 Bionic y puerto USB-C. Nuevo, sellado, con garantía de 12 meses.",
  "iphone-16-nuevo":
    'Chip A18, cámara Fusion de 48 MP, Control de Cámara y botón de Acción en una pantalla de 6,1". Nuevo, sellado, con garantía de 12 meses.',

  // --- Samsung --------------------------------------------------------------
  "samsung-galaxy-a55-nuevo":
    'Pantalla Super AMOLED de 6,6", procesador Exynos 1480, cámara principal de 50 MP, 5G y batería de 5.000 mAh. Resistente al agua y al polvo (IP67).',
  "samsung-galaxy-a15-nuevo":
    'Pantalla Super AMOLED de 6,5" a 90 Hz con brillo de hasta 800 nits, cámara triple con principal de 50 MP y batería de 5.000 mAh. Ideal como primer celular.',
  "samsung-galaxy-a25-5g-nuevo":
    'Pantalla Super AMOLED de 6,5", procesador Exynos 1280 y 5G. Cámara principal de 50 MP con estabilizador óptico (OIS) y batería de 5.000 mAh con carga rápida de 25 W.',
  "samsung-galaxy-s24":
    'Gama alta con Galaxy AI: pantalla Dynamic AMOLED de 6,2", cámara principal de 50 MP con teleobjetivo 3x y resistencia IP68. Nuevo sellado o reacondicionado grado A.',
  "samsung-galaxy-a05s-nuevo":
    'Pantalla de 6,7", procesador Snapdragon 680, cámara principal de 50 MP y batería de 5.000 mAh con carga rápida de 25 W. El Samsung más económico, con 128 GB.',
  "cargador-carga-rapida-25w-tipo-c":
    "Cargador Samsung original de 25 W con Carga Súper Rápida y salida USB-C. Sirve para Samsung y para cualquier celular con USB-C.",
  "forro-silicona-galaxy-a55":
    "Estuche original Samsung de silicona suave, hecho a la medida del Galaxy A55: protege sin abultar y deja libres los botones y las cámaras.",

  // --- Xiaomi ---------------------------------------------------------------
  "xiaomi-redmi-note-13-nuevo":
    "Pantalla AMOLED FHD+ de 120 Hz, cámara triple de 108 MP, procesador Snapdragon y batería de 5.000 mAh con carga rápida de 33 W.",
  "xiaomi-redmi-13c-nuevo":
    'Pantalla de 6,74" a 90 Hz, cámara de 50 MP y batería de 5.000 mAh. Mucho celular a precio bajo.',
  "power-bank-10000-mah":
    "Batería externa Xiaomi de 10.000 mAh con potencia de hasta 22,5 W. Su puerto USB-C carga rápido en los dos sentidos: carga tu celular y se recarga por el mismo puerto.",

  // --- Motorola -------------------------------------------------------------
  "motorola-moto-g54-5g-nuevo":
    'Pantalla de 6,5" a 120 Hz, 5G, cámara de 50 MP, sonido Dolby Atmos, 256 GB y batería de 5.000 mAh. Android casi puro.',
  "motorola-moto-g24-nuevo":
    'Pantalla de 6,56" a 90 Hz, cámara de 50 MP, parlantes estéreo con Dolby Atmos y batería de 5.000 mAh. 128 GB y lector de huella.',

  // --- Gaming (marca) -------------------------------------------------------
  "control-ps5-dualsense":
    "Control inalámbrico original de PS5 con retroalimentación háptica, gatillos adaptativos y micrófono integrado. Se carga por USB-C.",
  "control-xbox-series-inalambrico":
    "Control inalámbrico Xbox original con cruceta híbrida, botón Compartir y agarre texturizado. Funciona con Xbox Series X|S, Xbox One, PC con Windows, Android e iOS.",

  // --- Audio (marca sin modelo definido) --------------------------------------
  "audifonos-diadema-bluetooth":
    "Audífonos de diadema JBL inalámbricos por Bluetooth. Escríbenos por WhatsApp para confirmar el modelo exacto y la duración de la batería.",

  // --- Genéricos -----------------------------------------------------------------
  // "Estuche" (o funda, case) es la cubierta del celular, del control o de los audífonos; "forro" no se usa
  // en la tienda (decisión del usuario, 2026-12-02). La caja que carga los audífonos es la "cajita de carga".
  "audifonos-inalambricos-bluetooth":
    "Audífonos tipo botón que se guardan y se cargan en su cajita. Hasta 20 horas de uso con las recargas de la cajita.",
  "forro-silicona-iphone-13":
    "Estuche de silicona suave al tacto, hecho a la medida del iPhone 13. Cuida el celular de rayones y golpes leves.",
  "forro-antichoque-galaxy-a15":
    "Estuche antichoque con esquinas reforzadas, hecho a la medida del Galaxy A15.",
  "forro-antichoque-moto-g54":
    "Estuche antichoque con esquinas reforzadas, hecho a la medida del Moto g54 5G.",
  "vidrio-templado-redmi-note-13":
    "Vidrio templado para la pantalla del Redmi Note 13: la cuida de rayones y golpes.",
  "parlante-bluetooth-portatil":
    "Parlante portátil Bluetooth y recargable, para la música en la casa o de paseo.",
  "base-carga-doble-control-ps5":
    "Base para cargar dos controles DualSense al mismo tiempo, sin ocupar los puertos de la consola.",
  "agarradera-popsocket":
    "Agarradera adhesiva para la parte de atrás del celular: se abre para sostenerlo con un dedo y sirve de soporte para ver videos.",
};
