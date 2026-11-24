/** API-08 (contrato 0.11.0): fotos de producto a Cloudinary. Sin red: subidor y fetch falsos. */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Product, UploadStatus, UploadedImage, type ProductImageMime } from "@tienda-celu/contracts";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { cloudinarySignature, cloudinaryUploader, parseCloudinaryUrl, type ImageUploader } from "../src/lib/cloudinary.ts";
import { ADMIN, STAFF, auth, call, closeAll, loginAs, makeApp, resetDb, testDb } from "./helpers.ts";

/** PNG de 1×1 px. */
const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
    "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);
/** "JPEG" del tamaño pedido: los primeros bytes son los de un JPEG (así lo reconoce la API). */
const jpegOf = (bytes: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes - 4)]);

/** Cuerpo multipart/form-data como lo arma el navegador. */
function multipart(file?: { data: Buffer; name?: string; field?: string }) {
  const boundary = "----tiendacelu" + Math.random().toString(16).slice(2);
  const chunks: Buffer[] = [];
  if (file) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field ?? "file"}"; filename="${file.name ?? "foto.png"}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ),
      file.data,
      Buffer.from("\r\n"),
    );
  } else {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="nota"\r\n\r\nsin archivo\r\n`));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(chunks), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

const PATH = "/v1/admin/uploads/product-image";
const upload = (app: FastifyInstance, token: string | null, file?: Parameters<typeof multipart>[0]) => {
  const { payload, headers } = multipart(file);
  return call(app, { method: "POST", url: PATH, payload, headers: { ...headers, ...(token ? auth(token) : {}) } });
};

let plain: FastifyInstance; // sin Cloudinary
let withPhotos: FastifyInstance; // con un subidor falso
const calls: { bytes: number; type: ProductImageMime }[] = [];
let failNext = false;
const fakeUploader: ImageUploader = async (file, type) => {
  calls.push({ bytes: file.length, type });
  if (failNext) {
    failNext = false;
    throw new Error("Cloudinary respondió 500: prueba");
  }
  return {
    url: `https://res.cloudinary.com/demo/image/upload/v1/tienda-celu/productos/foto-${calls.length}.png`,
    width: 1,
    height: 1,
    bytes: file.length,
  };
};

before(async () => {
  await resetDb();
  plain = await makeApp();
  withPhotos = await buildApp({ db: testDb(), config: { ...loadConfig(), cloudinary: null }, logger: false, imageUploader: fakeUploader });
  await withPhotos.ready();
});
after(async () => {
  await withPhotos.close();
  await closeAll(plain);
});

describe("fotos de producto (API-08, contrato 0.11.0)", () => {
  test("sin Cloudinary: el estado dice false y subir responde 409 con un mensaje claro", async () => {
    const token = await loginAs(plain, ADMIN);
    const status = await call(plain, { url: "/v1/admin/uploads/status", headers: auth(token) });
    assert.deepEqual(UploadStatus.parse(status.body), { productImages: false });
    const res = await upload(plain, token, { data: PNG });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.reason, "fotos_sin_configurar");
    assert.match(res.body.error.message, /pega el link/);
  });

  test("con Cloudinary: el admin sube la foto, recibe el link y lo guarda en el producto", async () => {
    const admin = await loginAs(withPhotos, ADMIN);
    const staff = await loginAs(withPhotos, STAFF);
    assert.deepEqual((await call(withPhotos, { url: "/v1/admin/uploads/status", headers: auth(staff) })).body, { productImages: true });
    assert.equal((await upload(withPhotos, null, { data: PNG })).status, 401);
    assert.equal((await upload(withPhotos, staff, { data: PNG })).status, 403); // staff no edita productos

    const before = calls.length;
    const res = await upload(withPhotos, admin, { data: PNG });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const image = UploadedImage.parse(res.body);
    assert.deepEqual(calls.slice(before), [{ bytes: PNG.length, type: "image/png" }]);

    // El link se usa con el CRUD de siempre y la tienda lo muestra
    const patch = await call(withPhotos, {
      method: "PATCH",
      url: "/v1/admin/products/prd_cargador_25w_tipoc",
      headers: auth(admin),
      payload: { images: [{ url: image.url, alt: "Cargador 25W" }] },
    });
    assert.equal(patch.status, 200, JSON.stringify(patch.body));
    const pub = Product.parse((await call(withPhotos, "/v1/products/cargador-carga-rapida-25w-tipo-c")).body);
    assert.equal(pub.images[0]!.url, image.url);
  });

  test("valida el archivo por su contenido, su peso y el campo", async () => {
    const admin = await loginAs(withPhotos, ADMIN);
    const texto = await upload(withPhotos, admin, { data: Buffer.from("no soy una foto"), name: "foto.png" });
    assert.equal(texto.status, 400);
    assert.match(texto.body.error.message, /JPG, PNG o WEBP/);
    // 6 MB pasa: el límite de las fotos (10 MB) es mayor que el de los comprobantes (5 MB)
    assert.equal((await upload(withPhotos, admin, { data: jpegOf(6 * 1024 * 1024), name: "foto.jpg" })).status, 201);
    const grande = await upload(withPhotos, admin, { data: jpegOf(11 * 1024 * 1024), name: "foto.jpg" });
    assert.equal(grande.status, 400);
    assert.match(grande.body.error.message, /10 MB/);
    const sinArchivo = await upload(withPhotos, admin);
    assert.equal(sinArchivo.status, 400);
    assert.match(sinArchivo.body.error.message, /Adjunta la foto/);
    const json = await call(withPhotos, { method: "POST", url: PATH, headers: auth(admin), payload: { url: "x" } });
    assert.equal(json.status, 400);
  });

  test("si Cloudinary falla: 500 con un mensaje claro (el detalle queda en el log)", async () => {
    const admin = await loginAs(withPhotos, ADMIN);
    failNext = true;
    const res = await upload(withPhotos, admin, { data: PNG });
    assert.equal(res.status, 500);
    assert.equal(res.body.error.code, "INTERNAL_ERROR");
    assert.match(res.body.error.message, /No pudimos subir la foto/);
  });
});

describe("cliente de Cloudinary (sin red)", () => {
  test("la firma coincide con el ejemplo de la documentación de Cloudinary", () => {
    const params = { eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 };
    assert.equal(cloudinarySignature(params, "abcd"), "bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  test("CLOUDINARY_URL: se lee bien; si viene mal la API no arranca, sin mostrar el secreto", () => {
    assert.deepEqual(parseCloudinaryUrl("cloudinary://123456:abc-DEF_9@tienda-celu", "tienda-celu/productos"), {
      cloudName: "tienda-celu",
      apiKey: "123456",
      apiSecret: "abc-DEF_9",
      folder: "tienda-celu/productos",
    });
    assert.equal(parseCloudinaryUrl(undefined, "x"), null);
    assert.equal(parseCloudinaryUrl("  ", "x"), null);
    for (const bad of ["https://api.cloudinary.com", "cloudinary://solo-la-llave@demo", "secreto-xyz"]) {
      assert.throws(
        () => parseCloudinaryUrl(bad, "x"),
        (e: Error) => /CLOUDINARY_URL inválida/.test(e.message) && !e.message.includes("secreto") && !e.message.includes("solo-la-llave"),
      );
    }
  });

  test("arma la subida firmada y lee la respuesta; si Cloudinary rechaza, falla con el motivo", async () => {
    let sent: { url: string; form: FormData } | undefined;
    const reply = (status: number, body: unknown) =>
      (async (url: string | URL | Request, init?: RequestInit) => {
        sent = { url: String(url), form: init!.body as FormData };
        return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      }) as typeof fetch;
    const cfg = { cloudName: "demo", apiKey: "123", apiSecret: "abc", folder: "tienda-celu/productos" };
    const ok = cloudinaryUploader(cfg, {
      fetch: reply(200, { secure_url: "https://res.cloudinary.com/demo/image/upload/v1/x.png", width: 800, height: 600, bytes: 1234 }),
      now: () => 1_700_000_000_000,
    });
    assert.deepEqual(await ok(PNG, "image/png"), { url: "https://res.cloudinary.com/demo/image/upload/v1/x.png", width: 800, height: 600, bytes: 1234 });
    assert.equal(sent!.url, "https://api.cloudinary.com/v1_1/demo/image/upload");
    const f = sent!.form;
    assert.deepEqual([f.get("api_key"), f.get("timestamp"), f.get("folder")], ["123", "1700000000", "tienda-celu/productos"]);
    assert.equal(f.get("signature"), cloudinarySignature({ folder: "tienda-celu/productos", timestamp: 1700000000 }, "abc"));
    const file = f.get("file") as File;
    assert.deepEqual([file.type, file.size], ["image/png", PNG.length]);
    assert.equal(f.get("api_secret"), null, "el secreto nunca viaja");

    const rejected = cloudinaryUploader(cfg, { fetch: reply(401, { error: { message: "Invalid Signature" } }) });
    await assert.rejects(rejected(PNG, "image/png"), /401: Invalid Signature/);
  });
});
