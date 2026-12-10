/**
 * Asistente (IA-01..04) sin red ni base: un modelo falso con guion y datos fijos de la tienda.
 * Prueba que los precios salgan de las herramientas, el aviso cuando no, las tarjetas, el paso a
 * WhatsApp y los límites. La prueba con el modelo real y la base es scripts/chat-eval.ts del módulo.
 */
import { strict as assert } from "node:assert";
import { test } from "node:test";
import Fastify from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import type { ChatStreamEvent, Product, ProductSummary, StoreInfo } from "@tienda-celu/contracts";
import { loadConfig } from "../src/config.ts";
import { ChatLimits, loadChatConfig, type SpendStore } from "../src/modules/chat/limits.ts";
import { chatRoutes } from "../src/modules/chat/routes.ts";
import { amountsSaid, PRICE_WARNING, runChat, unbackedPrices, type ChatClient } from "../src/modules/chat/service.ts";
import type { ChatData } from "../src/modules/chat/tools.ts";

const STORE: StoreInfo = {
  name: "Tienda Celu",
  whatsappNumber: "573001112233",
  address: "CC Mediterrane, Local 1 y 2, Carrera 7ma #17-60",
  city: "Pereira",
  department: "Risaralda",
  hours: "Lun a sáb 9 a. m. – 7 p. m.",
  pickupEnabled: true,
  tradeInEnabled: true,
  shipping: { flatCop: 5_000, freeFromCop: 200_000 },
  shippingZones: [
    { id: "pereira", name: "Pereira (perímetro urbano) y Cuba", priceCop: 5_000 },
    { id: "dosquebradas", name: "Dosquebradas y Parque Industrial", priceCop: 10_000 },
    { id: "cercanias", name: "Galicia, Cerritos y Santa Rosa", priceCop: 15_000 },
  ],
  paymentMethods: ["transferencia", "contraentrega"],
};

const ESTUCHE: ProductSummary = {
  id: "p1",
  slug: "estuche-silicona-iphone-13",
  name: "Estuche silicona iPhone 13",
  category: "forros",
  brand: "Genérico",
  imageUrl: "https://res.cloudinary.com/x/estuche.webp",
  minPriceCop: 35_000,
  inStock: true,
  conditions: ["nuevo"],
  isFeatured: false,
  compatibleModelIds: ["m13"],
  variants: [{ id: "v1", label: "Negro", priceCop: 35_000, stock: 4, condition: { type: "nuevo" } }],
};

const DATA: ChatData = {
  searchProducts: async (q) => ({ items: /iphone 13/.test(q.q ?? "") ? [ESTUCHE] : [], total: 0, page: 1, pageSize: 8, totalPages: 1 }) as never,
  getProduct: async () => null as Product | null,
  phoneModelNames: async () => ["iPhone 13"],
  tradeInModels: async () => [{ phoneModelId: "m12", slug: "iphone-12", brand: "Apple", name: "iPhone 12", storages: [{ storageGb: 128, maxValueCop: 700_000 }] }],
};

type Step = { text?: string; tool?: { name: string; input: unknown } };

/** Modelo falso: cada llamada a stream() reproduce el siguiente paso del guion. */
function fakeClient(steps: Step[], seen: unknown[] = []): ChatClient {
  let i = 0;
  return {
    messages: {
      stream: ((params: unknown) => {
        seen.push(structuredClone(params));
        const step = steps[i++] ?? { text: "" };
        const listeners: ((d: string) => void)[] = [];
        return {
          on(_: "text", cb: (d: string) => void) {
            listeners.push(cb);
            return this;
          },
          async finalMessage() {
            if (step.text) for (const part of step.text.match(/.{1,12}/gs) ?? []) listeners.forEach((l) => l(part));
            const content = [
              ...(step.text ? [{ type: "text", text: step.text }] : []),
              ...(step.tool ? [{ type: "tool_use", id: `t${i}`, name: step.tool.name, input: step.tool.input }] : []),
            ];
            return { content, stop_reason: step.tool ? "tool_use" : "end_turn", usage: { input_tokens: 1000, output_tokens: 100 } };
          },
        };
      }) as never,
    },
  };
}

async function chat(steps: Step[], question = "¿Tienen estuche para iPhone 13?") {
  const events: ChatStreamEvent[] = [];
  const seen: unknown[] = [];
  const result = await runChat({
    client: fakeClient(steps, seen),
    model: "claude-haiku-5-5",
    data: DATA,
    store: STORE,
    messages: [{ role: "user", content: question }],
    send: (e) => events.push(e),
  });
  const text = events.flatMap((e) => (e.type === "text" ? e.delta : [])).join("");
  return { events, text, result, seen };
}

test("precio que viene de la herramienta: sin aviso y con tarjeta del producto", async () => {
  const { text, events, result, seen } = await chat([
    { tool: { name: "buscar_productos", input: { texto: "estuche iphone 13" } } },
    { text: "Sí, tenemos el [Estuche silicona iPhone 13](/p/estuche-silicona-iphone-13) a $ 35.000. Con domicilio a Dosquebradas queda en $ 45.000." },
  ]);
  assert.deepEqual(result.unbackedPrices, []);
  assert.ok(!text.includes(PRICE_WARNING));
  const cards = events.find((e) => e.type === "products");
  assert.equal(cards?.type === "products" && cards.products[0]?.slug, ESTUCHE.slug);
  assert.equal(events.at(-1)?.type, "products");
  // El resultado de la herramienta vuelve al modelo con el precio de la base.
  assert.match(JSON.stringify(seen[1]), /35000/);
});

test("precio inventado (sin herramienta): se marca y el cliente ve el aviso", async () => {
  const { text, result } = await chat([{ text: "El iPhone 13 te sale en $ 1.990.000." }], "¿Cuánto vale el iPhone 13?");
  assert.deepEqual(result.unbackedPrices, [1_990_000]);
  assert.ok(text.endsWith(PRICE_WARNING));
});

test("un enlace a un producto que no salió de la búsqueda no genera tarjeta", async () => {
  const { events } = await chat([{ text: "Mira el [iPhone 99](/p/iphone-99)." }]);
  assert.equal(events.some((e) => e.type === "products"), false);
});

test("pasar a humano: botón de WhatsApp con el número de la tienda y el resumen", async () => {
  const { events, result } = await chat(
    [
      { tool: { name: "pasar_a_humano", input: { motivo: "Pedido ya hecho", resumen: "Pregunta por el pedido TC-ABC123" } } },
      { text: "Te paso con una persona de la tienda." },
    ],
    "¿Dónde va mi pedido TC-ABC123?",
  );
  const h = events.find((e) => e.type === "handoff");
  assert.ok(h && h.type === "handoff");
  assert.ok(h.whatsappUrl.startsWith("https://wa.me/573001112233?text="));
  assert.match(decodeURIComponent(h.whatsappUrl), /TC-ABC123/);
  assert.equal(result.handoff, true);
});

test("retoma y zonas: los valores de la tienda cuentan como respaldo", async () => {
  const { result } = await chat(
    [
      { tool: { name: "valores_retoma", input: { modelo: "iPhone 12" } } },
      { text: "Por un iPhone 12 de 128 GB damos hasta $ 700.000; el domicilio en Pereira vale $ 5.000 y es gratis desde $ 200.000." },
    ],
    "¿Cuánto me dan por mi iPhone 12?",
  );
  assert.deepEqual(result.unbackedPrices, []);
});

test("si se enreda buscando, para y pasa a WhatsApp", async () => {
  const loop = Array.from({ length: 10 }, () => ({ tool: { name: "buscar_productos", input: { texto: "x" } } }));
  const { events, seen } = await chat(loop);
  assert.equal(seen.length, 4);
  assert.ok(events.some((e) => e.type === "handoff"));
});

test("entradas raras de la herramienta no llegan a la base", async () => {
  const { seen } = await chat([{ tool: { name: "buscar_productos", input: { precio_max: "mucho" } } }, { text: "No encontré." }]);
  assert.match(JSON.stringify(seen[1]), /Entrada inválida/);
});

test("repetir el monto que dijo el cliente no es inventar; el texto de cada ronda va en párrafo aparte", async () => {
  const { text, result } = await chat(
    [
      { text: "No puedo cambiar el precio.", tool: { name: "pasar_a_humano", input: { motivo: "Negociar" } } },
      { text: "Una persona revisa tu oferta de $ 500.000." },
    ],
    "me lo dejas en 500 mil?",
  );
  assert.deepEqual(result.unbackedPrices, []);
  assert.match(text, /precio\.\n\nUna persona/);
  assert.deepEqual(amountsSaid("te doy 1,5 millones o 800.000"), [1_500_000, 800_000]);
});

test("unbackedPrices: acepta precio, suma y resta conocidas; marca lo demás", () => {
  const ok = new Set([35_000, 10_000, 700_000, 2_500_000]);
  assert.deepEqual(unbackedPrices("$ 35.000 + $10.000 = $ 45.000; con retoma $ 1.800.000", ok), []);
  assert.deepEqual(unbackedPrices("unos 12.000 mAh y $ 99.000, o 1.250.000 pesos", ok), [99_000, 1_250_000]);
});

test("límites: por sesión, por IP y presupuesto diario", async () => {
  const limits = new ChatLimits({ ...loadChatConfig(), perSessionPerDay: 2, perIpPerDay: 3, dailyBudgetUsd: 0.01 });
  const now = new Date("2026-12-03T15:00:00Z");
  assert.equal(limits.take("s1", "ip", now), null);
  assert.equal(limits.take("s1", "ip", now), null);
  assert.equal(limits.take("s1", "ip", now), "quota");
  assert.equal(limits.take("s2", "ip", now), null);
  assert.equal(limits.take("s3", "ip", now), "quota");
  await limits.spend(0.02, now);
  assert.equal(limits.take("s4", "otra", now), "budget");
  // Al día siguiente vuelve a empezar.
  assert.equal(limits.take("s1", "ip", new Date("2026-12-04T15:00:00Z")), null);
});

/** Gasto guardado en memoria, como la tabla ChatDailySpend. */
function memSpend(): SpendStore {
  const days = new Map<string, number>();
  return { spent: async (d) => days.get(d) ?? 0, add: async (d, usd) => void days.set(d, (days.get(d) ?? 0) + usd) };
}

test("límites: el gasto del día sobrevive a un reinicio de la API", async () => {
  const cfg = { ...loadChatConfig(), dailyBudgetUsd: 0.01 };
  const store = memSpend();
  const now = new Date("2026-12-10T15:00:00Z");
  const antes = new ChatLimits(cfg, store);
  await antes.load(now);
  await antes.spend(0.02, now);
  // Deploy: contadores nuevos, mismo gasto guardado.
  const despues = new ChatLimits(cfg, store);
  await despues.load(now);
  assert.equal(despues.take("s1", "ip", now), "budget");
  await despues.load(new Date("2026-12-11T15:00:00Z"));
  assert.equal(despues.take("s1", "ip", new Date("2026-12-11T15:00:00Z")), null);
});

async function chatApp(opts: Parameters<typeof chatRoutes>[1]) {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorate("config", { ...loadConfig(), store: { ...loadConfig().store, whatsappNumber: "573001112233" } });
  app.decorate("db", {} as never);
  await app.register(chatRoutes, { spendStore: memSpend(), ...opts });
  return app;
}

const sse = (body: string) => body.split("\n\n").filter(Boolean).map((l) => JSON.parse(l.replace(/^data: /, "")) as ChatStreamEvent);

test("POST /v1/chat sin llave: responde por SSE con el botón de WhatsApp", async () => {
  const app = await chatApp({ data: DATA, chatConfig: { ...loadChatConfig(), enabled: false } });
  const res = await app.inject({ method: "POST", url: "/v1/chat", payload: { sessionId: "sesion-123", messages: [{ role: "user", content: "hola" }] } });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-type"] as string, /text\/event-stream/);
  const events = sse(res.body);
  assert.deepEqual(events.map((e) => e.type), ["text", "handoff", "done"]);
  await app.close();
});

test("POST /v1/chat con el modelo: texto en partes, tarjetas y done", async () => {
  const client = fakeClient([
    { tool: { name: "buscar_productos", input: { texto: "estuche iphone 13" } } },
    { text: "Tenemos el [Estuche silicona iPhone 13](/p/estuche-silicona-iphone-13) a $ 35.000." },
  ]);
  const app = await chatApp({ client, data: DATA });
  const res = await app.inject({ method: "POST", url: "/v1/chat", payload: { sessionId: "sesion-123", messages: [{ role: "user", content: "estuche iphone 13" }] } });
  const types = sse(res.body).map((e) => e.type);
  assert.ok(types.filter((t) => t === "text").length > 1);
  assert.deepEqual(types.slice(-2), ["products", "done"]);
  await app.close();
});

test("POST /v1/chat valida el cuerpo con el contrato", async () => {
  const app = await chatApp({ data: DATA, chatConfig: { ...loadChatConfig(), enabled: false } });
  const res = await app.inject({ method: "POST", url: "/v1/chat", payload: { sessionId: "x", messages: [] } });
  assert.equal(res.statusCode, 400);
  await app.close();
});
