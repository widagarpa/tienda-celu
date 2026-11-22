/** WEB-14 / API-11: comprobante de transferencia (subir, reemplazar, validar y verlo en el panel). */
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { AdminOrder, OrderTracking, PaymentProofReceipt } from "@tienda-celu/contracts";
import type { FastifyInstance } from "fastify";
import { ADMIN, auth, call, closeAll, loginAs, makeApp, resetDb, validCheckout } from "./helpers.ts";

let app: FastifyInstance;
let uploads: string;
let token: string;

before(async () => {
  await resetDb();
  uploads = await mkdtemp(join(tmpdir(), "tiendacelu-comprobantes-"));
  app = await makeApp((c) => ({ ...c, uploadsDir: uploads }));
  token = await loginAs(app, ADMIN);
});
after(async () => {
  await closeAll(app);
  await rm(uploads, { recursive: true, force: true });
});

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(500, 1)]);
const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
const GIF = Buffer.from("GIF89a\x01\x00\x01\x00");

/** Cuerpo multipart/form-data como lo arma el navegador. */
function multipart(fields: Record<string, string>, file?: { data: Buffer; type: string; name?: string; field?: string }) {
  const boundary = "----tiendacelu" + Math.random().toString(16).slice(2);
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  if (file) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field ?? "file"}"; filename="${file.name ?? "comprobante"}"\r\nContent-Type: ${file.type}\r\n\r\n`,
      ),
      file.data,
      Buffer.from("\r\n"),
    );
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(chunks), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

const upload = (code: string, fields: Record<string, string>, file?: Parameters<typeof multipart>[1]) => {
  const { payload, headers } = multipart(fields, file);
  return call(app, { method: "POST", url: `/v1/orders/${code}/payment-proof`, payload, headers });
};

async function order(paymentMethod: "transferencia" | "contraentrega" = "transferencia") {
  const res = await call(app, { method: "POST", url: "/v1/checkout", payload: validCheckout([{ variantId: "var_carg25w", quantity: 1 }], paymentMethod) });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.order.code as string;
}

describe("comprobante de transferencia (WEB-14)", () => {
  let code: string;

  test("subir una foto: el pedido pasa a 'pago en revisión' y el rastreo lo sabe", async () => {
    code = await order();
    const res = await upload(code, { whatsapp: "+57 300 123 4567", note: "Pagué desde Nequi de mi esposo" }, { data: JPEG, type: "image/jpeg", name: "pago.jpg" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const receipt = PaymentProofReceipt.parse(res.body);
    assert.equal(receipt.status, "pago_en_revision");
    const t = OrderTracking.parse((await call(app, `/v1/orders/track/${code}`)).body);
    assert.equal(t.status, "pago_en_revision");
    assert.equal(t.paymentMethod, "transferencia");
    assert.equal(t.hasPaymentProof, true);
    assert.equal(t.statusHistory.at(-1)!.note, "Recibimos tu comprobante; lo estamos revisando.");
    assert.equal((await readdir(join(uploads, "payment-proofs"))).length, 1);
  });

  test("subir otro lo reemplaza (sin dejar archivos viejos) mientras está en revisión", async () => {
    const res = await upload(code, { whatsapp: "3001234567" }, { data: PNG, type: "image/png" });
    assert.equal(res.status, 201);
    const files = await readdir(join(uploads, "payment-proofs"));
    assert.equal(files.length, 1);
    assert.match(files[0]!, /\.png$/);
  });

  test("el panel ve los datos y descarga el archivo solo con sesión", async () => {
    const detail = AdminOrder.parse((await call(app, { url: `/v1/admin/orders/${code}`, headers: auth(token) })).body);
    assert.equal(detail.paymentProof?.contentType, "image/png");
    assert.equal(detail.paymentProof?.sizeBytes, PNG.length);
    assert.equal(detail.paymentProof?.note, undefined); // el segundo no traía nota

    assert.equal((await call(app, `/v1/admin/orders/${code}/payment-proof`)).status, 401);
    const file = await app.inject({ url: `/v1/admin/orders/${code}/payment-proof`, headers: auth(token) });
    assert.equal(file.statusCode, 200);
    assert.equal(file.headers["content-type"], "image/png");
    assert.equal(file.headers["cache-control"], "no-store");
    assert.match(String(file.headers["content-disposition"]), new RegExp(`comprobante-${code}\\.png`));
    assert.ok(file.rawPayload.equals(PNG));

    const other = await order();
    assert.equal((await call(app, { url: `/v1/admin/orders/${other}/payment-proof`, headers: auth(token) })).status, 404);
  });

  test("el WhatsApp equivocado da el mismo 404 que un código que no existe", async () => {
    const wrong = await upload(code, { whatsapp: "3109998877" }, { data: PDF, type: "application/pdf" });
    const missing = await upload("TC-ZZZZZZ", { whatsapp: "3001234567" }, { data: PDF, type: "application/pdf" });
    assert.equal(wrong.status, 404);
    assert.equal(missing.status, 404);
    assert.equal(wrong.body.error.message, missing.body.error.message);
  });

  test("tipo y tamaño: se valida el contenido real del archivo, no lo que diga el navegador", async () => {
    const fresh = await order();
    const gif = await upload(fresh, { whatsapp: "3001234567" }, { data: GIF, type: "image/gif" });
    assert.equal(gif.status, 400);
    assert.match(gif.body.error.message, /JPG, PNG, WEBP\) o PDF/);
    const disguised = await upload(fresh, { whatsapp: "3001234567" }, { data: Buffer.from("<script>alert(1)</script>"), type: "image/jpeg", name: "foto.jpg" });
    assert.equal(disguised.status, 400);
    const big = await upload(fresh, { whatsapp: "3001234567" }, { data: Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]), type: "image/jpeg" });
    assert.equal(big.status, 400);
    assert.match(big.body.error.message, /5 MB/);
    assert.equal((await upload(fresh, { whatsapp: "3001234567" })).status, 400); // sin archivo
    assert.equal((await upload(fresh, { whatsapp: "123" }, { data: PDF, type: "application/pdf" })).status, 400);
    const json = await call(app, { method: "POST", url: `/v1/orders/${fresh}/payment-proof`, payload: { whatsapp: "3001234567" } });
    assert.equal(json.status, 400);
    // Nada de esto cambió el pedido.
    assert.equal((await call(app, `/v1/orders/track/${fresh}`)).body.status, "pendiente");
  });

  test("solo pedidos por transferencia que esperan pago", async () => {
    const cod = await order("contraentrega");
    assert.equal((await upload(cod, { whatsapp: "3001234567" }, { data: PDF, type: "application/pdf" })).status, 409);
    const paid = await order();
    await call(app, { method: "PATCH", url: `/v1/admin/orders/${paid}/status`, headers: auth(token), payload: { status: "pagado" } });
    const late = await upload(paid, { whatsapp: "3001234567" }, { data: PDF, type: "application/pdf" });
    assert.equal(late.status, 409);
    assert.match(late.body.error.message, /ya no está esperando/);
  });
});
