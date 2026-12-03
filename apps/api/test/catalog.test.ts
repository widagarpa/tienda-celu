/** API-03 / API-04 / API-10: catálogo, búsqueda, compatibilidad y seed. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import {
  PhoneModel,
  PhoneModelListResponse,
  Product,
  ProductListResponse,
  SearchMissListResponse,
  VariantSummary,
  fitsPhoneModel,
} from "@tienda-celu/contracts";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { pgAdapter } from "../src/db.ts";
import { loadConfig } from "../src/config.ts";
import { buildSearchText, findPhoneModel, searchWords } from "../src/modules/catalog/search.ts";
import { STAFF, auth, call, closeAll, loginAs, makeApp, resetDb, testDb } from "./helpers.ts";

/** App con un cliente de Prisma propio (por ejemplo, uno que cuenta consultas). */
const makeAppWith = async (db: PrismaClient) => {
  const a = await buildApp({ db, config: loadConfig(), logger: false });
  await a.ready();
  return a;
};

let app: FastifyInstance;

before(async () => {
  await resetDb();
  app = await makeApp();
});
after(() => closeAll(app));

const list = async (query: string) => {
  const res = await call(app, `/v1/products?pageSize=60&${query}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return ProductListResponse.parse(res.body);
};
const slugs = async (query: string) => (await list(query)).items.map((p) => p.slug);

describe("seed (API-10)", () => {
  test("≈40 productos de todas las categorías y ≥10 modelos", async () => {
    const all = await list("");
    assert.ok(all.total >= 40, `total ${all.total}`);
    const categories = new Set(all.items.map((p) => p.category));
    for (const c of ["celulares", "forros", "vidrios", "cargadores", "audio", "gaming", "accesorios"]) {
      assert.ok(categories.has(c as never), `falta ${c}`);
    }
    const models = PhoneModelListResponse.parse((await call(app, "/v1/phone-models")).body);
    assert.ok(models.items.length >= 10);
    for (const name of ["iPhone 11", "iPhone 16", "Galaxy A15", "Galaxy S24", "Redmi Note 13", "Moto G54"]) {
      assert.ok(models.items.some((m) => m.name === name), `falta ${name}`);
    }
  });

  test("conserva los ids de los fixtures (carritos del mock siguen sirviendo)", async () => {
    const p = Product.parse((await call(app, "/v1/products/iphone-13-reacondicionado")).body);
    assert.equal(p.id, "prd_iphone13_reac");
    assert.deepEqual(
      p.variants.map((v) => v.id),
      ["var_ip13_128_negro_a", "var_ip13_128_azul_b"],
    );
  });

  test("descripciones: cada una corresponde a un producto del seed y la ficha la muestra", async () => {
    const { productDescriptions } = await import("../src/seed/descriptions.ts");
    const { seedProducts } = await import("../src/seed/data.ts");
    const seeded = new Set(seedProducts.map((p) => p.slug));
    for (const slug of Object.keys(productDescriptions)) assert.ok(seeded.has(slug), `slug inexistente: ${slug}`);
    for (const p of seedProducts) assert.ok((p.description ?? "").trim().length > 0, `sin descripción: ${p.slug}`);
    const p = Product.parse((await call(app, "/v1/products/control-ps5-dualsense")).body);
    assert.equal(p.description, productDescriptions["control-ps5-dualsense"]);
  });

  test("db:descriptions actualiza solo la descripción de lo que ya existe y reindexa la búsqueda", async () => {
    const { applyProductDescriptions } = await import("../src/seed/index.ts");
    const db = testDb();
    const before = await db.product.findUniqueOrThrow({ where: { slug: "control-ps5-dualsense" }, include: { variants: true } });
    await db.product.update({ where: { id: before.id }, data: { description: "vieja", searchText: "vieja" } });

    const first = await applyProductDescriptions(db);
    assert.ok(first.updated >= 1);
    assert.deepEqual(first.missing, []);
    const after = await db.product.findUniqueOrThrow({ where: { id: before.id }, include: { variants: true } });
    assert.match(after.description, /gatillos adaptativos/);
    assert.match(after.searchText, /gatillos/); // la búsqueda la ve
    assert.equal(after.name, before.name);
    assert.deepEqual(after.variants.map((v) => [v.id, v.priceCop, v.stock]), before.variants.map((v) => [v.id, v.priceCop, v.stock]));

    assert.equal((await applyProductDescriptions(db)).updated, 0); // idempotente
  });
});

describe("listado y filtros (API-03)", () => {
  test("pagina con total", async () => {
    const page1 = (await call(app, "/v1/products?pageSize=10&page=1")).body;
    const page2 = (await call(app, "/v1/products?pageSize=10&page=2")).body;
    assert.equal(page1.items.length, 10);
    assert.equal(page1.total, page2.total);
    assert.equal(page2.page, 2);
    const overlap = page1.items.filter((a: { id: string }) => page2.items.some((b: { id: string }) => b.id === a.id));
    assert.equal(overlap.length, 0);
  });

  /** Los agotados van al final y cada grupo conserva su orden (ej. destacados primero). */
  const assertSoldOutLast = <T extends { inStock: boolean }>(items: T[]) => {
    const firstSoldOut = items.findIndex((p) => !p.inStock);
    assert.ok(firstSoldOut > 0, "el seed debe tener agotados y disponibles");
    assert.ok(items.slice(firstSoldOut).every((p) => !p.inStock), "hay un disponible después de un agotado");
    return [items.slice(0, firstSoldOut), items.slice(firstSoldOut)] as const;
  };

  test("relevancia: disponibles primero y destacados en cada grupo; con búsqueda manda el nombre", async () => {
    // Caso real de la home: se agota un destacado (el iPhone 13 reacondicionado).
    const db = testDb();
    const ids = ["var_ip13_128_negro_a", "var_ip13_128_azul_b"];
    const before = await db.variant.findMany({ where: { id: { in: ids } }, select: { id: true, stock: true } });
    await db.variant.updateMany({ where: { id: { in: ids } }, data: { stock: 0 } });
    try {
      const { items } = await list("");
      for (const group of assertSoldOutLast(items)) {
        const firstNotFeatured = group.findIndex((p) => !p.isFeatured);
        if (firstNotFeatured >= 0) assert.ok(group.slice(firstNotFeatured).every((p) => !p.isFeatured));
      }
      const ip13 = items.findIndex((p) => p.slug === "iphone-13-reacondicionado");
      assert.deepEqual([items[ip13]!.isFeatured, items[ip13]!.inStock], [true, false]);
      assert.ok(items.slice(0, ip13).every((p) => p.inStock), "un agotado no sale antes que lo disponible");
      // Quien lo busca por nombre lo sigue viendo arriba (y puede preguntar por WhatsApp).
      assert.equal((await slugs("q=iphone 13 reacondicionado"))[0], "iphone-13-reacondicionado");
    } finally {
      for (const v of before) await db.variant.update({ where: { id: v.id }, data: { stock: v.stock } });
    }
  });

  test("ordenar por precio o recientes también deja los agotados al final", async () => {
    for (const sort of ["precio_asc", "precio_desc", "recientes"]) {
      const [inStock, soldOut] = assertSoldOutLast((await list(`sort=${sort}`)).items);
      if (sort === "recientes") continue;
      for (const group of [inStock, soldOut]) {
        const prices = group.map((p) => p.minPriceCop);
        assert.deepEqual(prices, prices.toSorted((a, b) => (sort === "precio_asc" ? a - b : b - a)), sort);
      }
    }
  });

  test("categoría, marca (sin importar mayúsculas), calidad y condición", async () => {
    assert.ok((await list("category=forros")).items.every((p) => p.category === "forros"));
    assert.ok((await list("brand=samsung")).items.every((p) => p.brand === "Samsung"));
    assert.ok((await list("quality=original")).items.every((p) => p.quality === "original"));
    const reac = await list("condition=reacondicionado");
    assert.ok(reac.items.length >= 5);
    assert.ok(reac.items.every((p) => p.conditions.includes("reacondicionado")));
    // El S24 tiene una variante nueva y una reacondicionada: aparece en los dos filtros.
    assert.ok(reac.items.some((p) => p.slug === "samsung-galaxy-s24"));
    assert.ok((await slugs("condition=nuevo")).includes("samsung-galaxy-s24"));
  });

  test("rango de precio sobre el precio 'desde' y orden por precio", async () => {
    const r = await list("minPriceCop=20000&maxPriceCop=30000&sort=precio_asc&inStockOnly=true");
    assert.ok(r.items.length > 0);
    const prices = r.items.map((p) => p.minPriceCop);
    assert.ok(prices.every((x) => x >= 20000 && x <= 30000));
    assert.deepEqual(prices, prices.toSorted((a, b) => a - b));
    const desc = (await list("sort=precio_desc&inStockOnly=true")).items.map((p) => p.minPriceCop);
    assert.deepEqual(desc, desc.toSorted((a, b) => b - a));
  });

  test("inStockOnly=true oculta agotados; inStockOnly=false no filtra", async () => {
    const all = await list("");
    const inStock = await list("inStockOnly=true");
    const notFiltered = await list("inStockOnly=false");
    assert.ok(inStock.items.every((p) => p.inStock));
    assert.ok(!inStock.items.some((p) => p.slug === "motorola-moto-g24-nuevo")); // stock 0
    assert.ok(all.items.some((p) => p.slug === "motorola-moto-g24-nuevo"));
    assert.equal(notFiltered.total, all.total);
  });

  test("query inválida → 400 VALIDATION_ERROR en español", async () => {
    const res = await call(app, "/v1/products?category=televisores");
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
    assert.match(res.body.error.message, /Revisa/);
  });

  test("detalle cumple el contrato y no expone IMEI ni datos internos", async () => {
    const res = await call(app, "/v1/products/iphone-11-reacondicionado");
    assert.equal(res.status, 200);
    const p = Product.parse(res.body);
    assert.equal(p.variants.length, 3);
    assert.deepEqual(p.variants[0]!.condition, { type: "reacondicionado", grade: "B", batteryHealth: 82 });
    const raw = JSON.stringify(res.body);
    assert.doesNotMatch(raw, /imei|serial|lowStockThreshold|356789/i);
  });

  test("producto inexistente → 404 con ApiError", async () => {
    const res = await call(app, "/v1/products/no-existe");
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, "NOT_FOUND");
    assert.equal((await call(app, "/v1/products/MAL_SLUG")).status, 404);
  });

  test("modelos de celular: detalle por slug y 404", async () => {
    const res = await call(app, "/v1/phone-models/galaxy-a55");
    assert.equal(res.status, 200);
    assert.equal(PhoneModel.parse(res.body).name, "Galaxy A55");
    assert.equal((await call(app, "/v1/phone-models/nokia-1100")).status, 404);
  });

  test("ProductSummary trae phoneModelId y compatibleModelIds (0.2.0)", async () => {
    const { items } = await list("category=vidrios");
    const ceramico = items.find((p) => p.slug === "vidrio-ceramico-iphone-15-16")!;
    assert.deepEqual(ceramico.compatibleModelIds?.toSorted(), ["pm_iphone15", "pm_iphone16"]);
    const phone = (await list("category=celulares")).items.find((p) => p.slug === "iphone-15-nuevo")!;
    assert.equal(phone.phoneModelId, "pm_iphone15");
  });

  test("(0.9.0) el resumen trae las variantes del detalle: la tarjeta no necesita pedirlo", async () => {
    const all = await list("");
    const ip13 = all.items.find((p) => p.slug === "iphone-13-reacondicionado")!;
    assert.deepEqual(
      ip13.variants?.map((v) => v.id),
      ["var_ip13_128_negro_a", "var_ip13_128_azul_b"],
    );
    assert.equal(ip13.variants?.[0]?.condition.type, "reacondicionado");
    for (const s of all.items) {
      const detail = Product.parse((await call(app, `/v1/products/${s.slug}`)).body);
      assert.deepEqual(s.variants, detail.variants.map((v) => VariantSummary.parse(v)), s.slug);
      assert.deepEqual(s.compatibleModelIds, detail.compatibleModelIds, s.slug);
    }
  });

  test("sin N+1: las consultas SQL del listado no crecen con la cantidad de productos", async () => {
    const db = new PrismaClient({ adapter: pgAdapter(), log: [{ emit: "event", level: "query" }] });
    let queries = 0;
    db.$on("query", () => void queries++);
    const counted = await makeAppWith(db);
    try {
      const sqlFor = async (url: string) => {
        queries = 0;
        const res = await counted.inject(url);
        assert.equal(res.statusCode, 200, res.body);
        await setTimeout(20); // los eventos de log de Prisma llegan por el event loop
        return { url, queries, items: (JSON.parse(res.body) as { items: unknown[] }).items.length };
      };
      const one = await sqlFor("/v1/products?pageSize=1");
      const gaming = await sqlFor("/v1/products?pageSize=60&category=gaming");
      const all = await sqlFor("/v1/products?pageSize=60");
      assert.ok(one.queries > 0, "no se contaron consultas");
      assert.ok(all.items >= 40 && gaming.items < all.items, JSON.stringify({ gaming, all }));
      assert.deepEqual([gaming.queries, all.queries], [one.queries, one.queries], JSON.stringify({ one, gaming, all }));
    } finally {
      await counted.close();
      await db.$disconnect();
    }
  });
});

describe("búsqueda (q)", () => {
  test("sinónimos de cómo busca la gente", async () => {
    assert.ok((await slugs("q=funda iphone 13")).includes("forro-silicona-iphone-13"));
    assert.ok((await slugs("q=estuche")).every((s) => s.startsWith("forro")));
    // estuche / case = forro (también en plural)
    for (const q of ["case iphone 13", "cases iphone 13", "estuches iphone 13"]) {
      assert.ok((await slugs(`q=${q}`)).includes("forro-silicona-iphone-13"), q);
    }
    assert.ok((await slugs("q=carcasa a15")).includes("forro-antichoque-galaxy-a15"));
    assert.ok((await slugs("q=mica a15")).includes("vidrio-templado-9d-galaxy-a15-a25"));
    assert.ok((await slugs("q=protector iphone 11")).includes("vidrio-templado-9d-iphone-11"));
    assert.ok((await slugs("q=control play 5")).includes("control-ps5-dualsense"));
    assert.ok((await slugs("q=mando play 4")).includes("control-ps4-inalambrico"));
    assert.ok((await slugs("q=joystick")).includes("control-xbox-series-inalambrico"));
    const usados = await slugs("q=iphone usado");
    assert.ok(usados.includes("iphone-11-reacondicionado"));
    assert.ok(!usados.includes("iphone-15-nuevo"));
    assert.ok((await slugs("q=celular de segunda")).includes("samsung-galaxy-s24"));
    assert.ok((await slugs("q=audífonos")).includes("audifonos-inalambricos-bluetooth"));
    assert.ok((await slugs("q=cargador tipo c")).includes("cargador-carga-rapida-25w-tipo-c"));
  });

  test("ignora tildes y mayúsculas", async () => {
    assert.deepEqual(await slugs("q=VIDRIO CERÁMICO"), ["vidrio-ceramico-iphone-15-16"]);
    assert.deepEqual(await slugs("q=vidrio ceramico"), ["vidrio-ceramico-iphone-15-16"]);
  });

  test("todas las palabras deben coincidir", async () => {
    const r = await slugs("q=forro iphone 15");
    assert.ok(r.includes("forro-silicona-iphone-15"));
    assert.ok(!r.includes("forro-silicona-iphone-13"));
    assert.deepEqual(await slugs("q=forro nokia"), []);
  });

  test("busca por aliases de modelos compatibles (ip 13, a55, ps 5 / ps5)", async () => {
    assert.ok((await slugs("q=vidrio ip 13")).includes("vidrio-templado-9d-iphone-13-14"));
    assert.ok((await slugs("q=forro a55")).includes("forro-silicona-galaxy-a55"));
    assert.ok((await slugs("q=ps 5")).includes("control-ps5-dualsense"));
    assert.ok((await slugs("q=ps5")).includes("base-carga-doble-control-ps5"));
  });

  test("relevancia: lo que tiene las palabras en el nombre va primero", async () => {
    const r = await slugs("q=iphone 15");
    assert.equal(r[0], "iphone-15-nuevo");
  });

  test("si nombra un modelo, trae lo que le sirve aunque su texto no lo nombre", async () => {
    const a05s = await slugs("q=cargador samsung a05s");
    for (const s of ["cargador-carga-rapida-25w-tipo-c", "cable-usb-c-a-usb-c-trenzado", "cargador-carro-doble-puerto", "power-bank-10000-mah"]) {
      assert.ok(a05s.includes(s), s);
    }
    assert.ok(!a05s.includes("cargador-iphone-20w-cable-lightning"));
    // El conector manda también aquí: al iPhone 14 (Lightning) no le sale el cable tipo C
    const ip14 = await slugs("q=cable iphone 14");
    assert.ok(ip14.includes("cargador-iphone-20w-cable-lightning"));
    assert.ok(!ip14.includes("cable-usb-c-a-usb-c-trenzado"));
    assert.ok((await slugs("q=audífonos para iphone 13")).includes("audifonos-inalambricos-bluetooth"));
    // "iphone 13 pro" es otro modelo: no trae el forro del 13, ni siquiera como sugerencia
    const pro = await list("q=forro iphone 13 pro");
    assert.ok(![...pro.items, ...(pro.suggestions ?? [])].some((p) => p.slug === "forro-silicona-iphone-13"));
    // Solo el modelo se sigue buscando como texto: el celular y lo que lo nombra, no todos los universales
    const solo = await slugs("q=iphone 13");
    assert.equal(solo[0], "iphone-13-reacondicionado");
    assert.ok(!solo.includes("parlante-bluetooth-portatil"));
  });

  test("funciones puras: reconoce el modelo en la búsqueda (y el 13 Pro no es el 13)", () => {
    const models = [
      { id: "pm_iphone13", name: "iPhone 13", aliases: ["ip 13", "iphone13"] },
      { id: "pm_galaxya05s", name: "Galaxy A05s", aliases: ["a05s", "a05", "samsung a05s"] },
      { id: "pm_redminote13", name: "Redmi Note 13", aliases: ["note 13", "redmi 13"] },
      { id: "pm_redmi13c", name: "Redmi 13C", aliases: ["13c", "redmi13c"] },
    ];
    const find = (q: string) => {
      const r = findPhoneModel(searchWords(q), models);
      return r && [r.model.id, r.rest];
    };
    assert.deepEqual(find("cargador samsung a05s"), ["pm_galaxya05s", ["cargador"]]);
    assert.deepEqual(find("Fundas para el iPhone 13"), ["pm_iphone13", ["forro"]]);
    assert.deepEqual(find("vidrio ip 13"), ["pm_iphone13", ["vidrio"]]);
    assert.deepEqual(find("iphone13 vidrio"), ["pm_iphone13", ["vidrio"]]);
    assert.deepEqual(find("forro redmi note 13"), ["pm_redminote13", ["forro"]]); // el nombre largo gana a "note 13"
    assert.deepEqual(find("cable redmi 13c"), ["pm_redmi13c", ["cable"]]); // "13c" no es "13"
    assert.deepEqual(find("iphone 13"), ["pm_iphone13", []]);
    assert.equal(find("forro iphone 13 pro"), null);
    assert.equal(find("galaxy a05s ultra"), null);
    assert.equal(find("cargador tipo c"), null);
  });

  test("funciones puras: palabras y texto de búsqueda", () => {
    assert.deepEqual(searchWords("Fundas para el iPhone 13"), ["forro", "iphone", "13"]);
    assert.deepEqual(searchWords("  "), []);
    const text = buildSearchText({
      name: "Vidrio Cerámico",
      brand: "Genérico",
      category: "vidrios",
      description: "",
      tags: [],
      variants: [{ label: "Mate", conditionType: "nuevo" }],
      models: [{ name: "Galaxy A15", aliases: ["a15"] }],
    });
    assert.match(text, /vidrio ceramico/);
    assert.match(text, /a15 a 15/);
    assert.match(text, /generico/);
  });
});

describe("compatibilidad '¿Cuál es tu celular?' (API-04)", () => {
  test("iPhone 13: su celular, sus accesorios y los universales; nada de otros modelos ni gaming", async () => {
    const r = await slugs("phoneModelId=pm_iphone13");
    for (const s of [
      "iphone-13-reacondicionado",
      "forro-silicona-iphone-13",
      "vidrio-templado-9d-iphone-13-14",
      "cargador-iphone-20w-cable-lightning", // lista iPhone 11–14
      "power-bank-10000-mah", // universal sin conector
      "audifonos-inalambricos-bluetooth", // universal
      "soporte-celular-carro-magnetico", // universal
    ]) {
      assert.ok(r.includes(s), `debería incluir ${s}`);
    }
    for (const s of [
      "forro-silicona-iphone-15",
      "iphone-15-nuevo",
      "control-ps5-dualsense",
      "vidrio-templado-9d-iphone-11",
      "cargador-carga-rapida-25w-tipo-c", // (0.10.0) universal pero tipo C: el iPhone 13 es Lightning
    ]) {
      assert.ok(!r.includes(s), `no debería incluir ${s}`);
    }
  });

  test("acepta el slug del modelo y combina con categoría y búsqueda", async () => {
    assert.deepEqual(await slugs("phoneModelId=iphone-13"), await slugs("phoneModelId=pm_iphone13"));
    const forros = await slugs("phoneModelId=pm_galaxya15&category=vidrios");
    assert.deepEqual(forros, ["vidrio-templado-9d-galaxy-a15-a25"]);
    assert.deepEqual(await slugs("phoneModelId=pm_galaxya25&q=mica"), ["vidrio-templado-9d-galaxy-a15-a25"]);
  });

  test("un modelo sin accesorios propios ve solo su celular y universales", async () => {
    const r = await list("phoneModelId=pm_galaxya05s");
    assert.ok(r.items.some((p) => p.slug === "samsung-galaxy-a05s-nuevo"));
    assert.ok(r.items.every((p) => p.slug === "samsung-galaxy-a05s-nuevo" || ["cargadores", "audio", "accesorios"].includes(p.category)));
  });

  test("(0.10.0) conector: al iPhone 14 (Lightning) no le aparecen cables ni cargadores tipo C", async () => {
    const ip14 = await slugs("phoneModelId=pm_iphone14");
    for (const tipoC of ["cable-usb-c-a-usb-c-trenzado", "cargador-carga-rapida-25w-tipo-c"]) assert.ok(!ip14.includes(tipoC), tipoC);
    // Sí: el cargador Lightning (lo lista) y los universales que no dependen de un conector
    for (const ok of ["cargador-iphone-20w-cable-lightning", "cargador-carro-doble-puerto", "power-bank-10000-mah"]) {
      assert.ok(ip14.includes(ok), ok);
    }
    const ip15 = await slugs("phoneModelId=iphone-15");
    assert.ok(ip15.includes("cable-usb-c-a-usb-c-trenzado") && ip15.includes("cargador-carga-rapida-25w-tipo-c"));
    assert.ok(!ip15.includes("cargador-iphone-20w-cable-lightning"));
    // El resumen trae el conector para que la web aplique la misma regla
    const cable = (await list("q=cable trenzado")).items.find((p) => p.slug === "cable-usb-c-a-usb-c-trenzado");
    assert.equal(cable?.connector, "usb_c");
  });

  test("(0.10.0) la regla del contrato (fitsPhoneModel) y la API dan lo mismo en cada modelo", async () => {
    const all = (await list("")).items;
    assert.equal(all.length, (await list("")).total, "el listado completo cabe en una página");
    const models = PhoneModelListResponse.parse((await call(app, "/v1/phone-models")).body).items;
    assert.ok(models.every((m) => m.connector), "el seed trae el conector de cada modelo");
    for (const m of models) {
      const api = (await slugs(`phoneModelId=${m.id}`)).toSorted();
      const rule = all.filter((p) => fitsPhoneModel(p, m)).map((p) => p.slug).toSorted();
      assert.deepEqual(api, rule, m.name);
    }
  });
});

describe("búsquedas sin resultados (API-03, contrato 0.10.0)", () => {
  let staffToken: string;
  before(async () => {
    staffToken = await loginAs(app, STAFF);
  });
  const misses = async (query = "") => {
    const res = await call(app, { url: `/v1/admin/search-misses${query}`, headers: auth(staffToken) });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return SearchMissListResponse.parse(res.body).items;
  };

  test("'forro iphone 14' no existe: sugiere disponibles con todas las palabras menos una", async () => {
    const r = await list("q=forro iphone 14");
    assert.deepEqual([r.total, r.items.length], [0, 0]);
    const s = r.suggestions ?? [];
    assert.ok(s.length > 0 && s.length <= 8, `${s.length} sugerencias`);
    assert.ok(s.every((p) => p.inStock), "solo disponibles");
    assert.equal(s[0]!.slug, "iphone-14-reacondicionado", "el que más palabras tiene en el nombre va primero");
    assert.ok(s.some((p) => p.category === "forros"), "forros de otros iPhone ('forro iphone')");
  });

  test("sin sugerencias si hay resultados o si la búsqueda es de una sola palabra", async () => {
    assert.equal((await list("q=forro")).suggestions, undefined);
    const one = await list("q=xyzzy");
    assert.deepEqual([one.total, one.suggestions], [0, undefined]);
  });

  test("las sugerencias respetan los filtros elegidos: solo relajan las palabras", async () => {
    const r = await list("q=forro iphone 14&category=forros");
    assert.equal(r.total, 0);
    assert.ok((r.suggestions ?? []).length > 0);
    assert.ok(r.suggestions!.every((p) => p.category === "forros"));
  });

  test("registro: agrupa sinónimos y el modelo (escrito o del selector); no cuenta filtradas ni con resultados", async () => {
    await testDb().searchMiss.deleteMany();
    for (const q of ["funda iPhone 14", "forro iphone 14", "FORRO   iphone 14"]) await list(`q=${encodeURIComponent(q)}`);
    await list("q=forro&phoneModelId=iphone-14"); // con el selector "Mi celu": la misma fila
    await list("q=funda nokia 3310"); // sin un modelo conocido: tal cual
    await list("q=forro iphone 14&maxPriceCop=1000"); // con precio, el cero puede ser por el filtro
    await list("q=forro iphone 14&page=2");
    await list("q=forro"); // con resultados

    const items = await misses();
    assert.equal(items.length, 2, JSON.stringify(items));
    const forIphone14 = items.find((m) => m.query === "forro" && m.phoneModelId === "pm_iphone14");
    assert.deepEqual([forIphone14?.count, forIphone14?.phoneModelName, forIphone14?.example], [4, "iPhone 14", "forro"]);
    const nokia = items.find((m) => m.query === "forro nokia 3310");
    assert.deepEqual([nokia?.count, nokia?.phoneModelId, nokia?.example], [1, undefined, "funda nokia 3310"]);
    assert.equal(items[0]!.query, "forro", "más buscadas primero");
  });

  test("el panel filtra por días y exige sesión", async () => {
    await testDb().searchMiss.updateMany({ where: { query: "forro" }, data: { lastSearchedAt: new Date(Date.now() - 40 * 86_400_000) } });
    assert.ok((await misses("?days=30")).every((m) => m.query !== "forro"));
    assert.ok((await misses("?days=60")).some((m) => m.query === "forro"));
    assert.equal((await call(app, "/v1/admin/search-misses")).status, 401);
  });
});
