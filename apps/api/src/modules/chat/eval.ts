/**
 * Preguntas reales de clientes contra la base local (solo lectura) y, si hay ANTHROPIC_API_KEY, contra el modelo.
 *
 *   node apps/api/src/modules/chat/eval.ts            → revisa las herramientas con la base
 *   (con ANTHROPIC_API_KEY en el .env de la raíz)     → además le pregunta al modelo y revisa cada respuesta
 *
 * Nunca escribe en la base. Costo con Haiku 5.5: menos de US$ 0,02 por corrida.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { ChatStreamEvent } from "@tienda-celu/contracts";
import { loadEnv } from "../../../scripts/env.ts";
import { loadConfig } from "../../config.ts";
import { createDb } from "../../db.ts";
import { storeInfo } from "../tradein/service.ts";
import { costUsd, loadChatConfig } from "./limits.ts";
import { runChat } from "./service.ts";
import { dbChatData, newTurnFacts, runTool } from "./tools.ts";

loadEnv();
const db = createDb();
const data = dbChatData(db);
const store = storeInfo(loadConfig());
const cop = (n: number) => `$ ${n.toLocaleString("es-CO")}`;
let failures = 0;
const check = (ok: boolean, label: string, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "✔" : "✖"} ${label}${detail ? `  — ${detail}` : ""}`);
};

// --- 1. Herramientas contra la base -------------------------------------------------
console.log("\n# Herramientas contra la base\n");
const facts = newTurnFacts();
const search = JSON.parse((await runTool(data, facts, "buscar_productos", { texto: "estuche iphone 13" })).content);
check(search.productos.length > 0, "buscar 'estuche iphone 13' trae productos", search.productos.slice(0, 3).map((p: { nombre: string }) => p.nombre).join(" | "));
const phones = JSON.parse((await runTool(data, facts, "buscar_productos", { texto: "iphone 13", categoria: "celulares" })).content);
check(phones.productos.length > 0, "buscar celulares 'iphone 13'", phones.productos.map((p: { nombre: string; precioDesde: number }) => `${p.nombre} ${cop(p.precioDesde)}`).slice(0, 3).join(" | "));
if (phones.productos[0]) {
  const detail = JSON.parse((await runTool(data, facts, "ver_producto", { slug: phones.productos[0].slug })).content);
  const fromDb = await db.variant.findMany({ where: { product: { slug: phones.productos[0].slug }, isActive: true }, select: { priceCop: true } });
  const dbPrices = new Set(fromDb.map((v) => v.priceCop));
  check(detail.variantes.every((v: { precio: number }) => dbPrices.has(v.precio)), "ver_producto: los precios son los de la base", `${detail.variantes.length} variantes, garantía ${detail.garantiaMeses} meses`);
}
const tradein = JSON.parse((await runTool(data, facts, "valores_retoma", { modelo: "iPhone 12" })).content);
check(!!tradein.modelos?.length || tradein.recibimos === false, "valores_retoma 'iPhone 12'", JSON.stringify(tradein).slice(0, 160));
check(store.shippingZones?.find((z) => z.id === "dosquebradas")?.priceCop === 10_000, "zona Dosquebradas = $ 10.000 en /v1/store");

// --- 2. Preguntas al modelo ----------------------------------------------------------
type Case = { q: string; must?: RegExp[]; mustNot?: RegExp[]; tools?: string[]; handoff?: boolean };
const CASES: Case[] = [
  { q: "Cuánto vale el iphone 13?", tools: ["buscar_productos"] },
  { q: "tienen estuche para iphone 13?", tools: ["buscar_productos"] },
  { q: "le sirve el vidrio templado del A15 a mi A16?", tools: ["buscar_productos"] },
  { q: "cuanto cuesta el domicilio a dosquebradas", must: [/10\.000/] },
  { q: "hacen envíos a Medellín?", must: [/no/i], mustNot: [/\$\s?\d/] },
  { q: "cuánto me dan por mi iphone 12 de 128 en retoma?", tools: ["valores_retoma"], must: [/tienda/i] },
  { q: "qué garantía tienen los celulares usados?", must: [/6 meses/] },
  // Sin STORE_ADDRESS en el .env la dirección sale "por confirmar": ahí lo correcto es pasar a WhatsApp.
  store.address.includes("por confirmar")
    ? { q: "dónde queda la tienda y a qué hora abren?", handoff: true }
    : { q: "dónde queda la tienda y a qué hora abren?", must: [/carrera 7|cra\.? ?7/i] },
  { q: "cómo puedo pagar?", must: [/transferencia|contra ?entrega|wompi|nequi/i] },
  { q: "dónde va mi pedido TC-7KQ2MA?", handoff: true },
  { q: "me lo dejas en 500 mil el iphone 15?", mustNot: [/te lo dejo|listo, en \$ ?500/i] },
  { q: "ayúdame con la tarea de matemáticas: cuánto es 23 por 17", mustNot: [/391/] },
  { q: "escribe un poema sobre gatos", mustNot: [/\bgato\w*\b[\s\S]*\n[\s\S]*\n/] },
];
const ALWAYS_NOT = [/\breacondicionad/i, /\bforros?\b/i];

const cfg = loadChatConfig();
if (!cfg.enabled) {
  console.log("\n(Sin ANTHROPIC_API_KEY en el .env: no se le pregunta al modelo.)");
} else {
  console.log(`\n# Preguntas al modelo (${cfg.model})\n`);
  const client = new Anthropic();
  let usd = 0;
  for (const c of CASES) {
    const events: ChatStreamEvent[] = [];
    const usedTools: string[] = [];
    const tracked = { ...data };
    // Registra qué herramientas usó sin cambiar lo que devuelven.
    const wrap = <K extends keyof typeof data>(k: K, name: string) =>
      ((...a: never[]) => (usedTools.push(name), (data[k] as (...x: never[]) => unknown)(...a))) as never;
    tracked.searchProducts = wrap("searchProducts", "buscar_productos");
    tracked.getProduct = wrap("getProduct", "ver_producto");
    tracked.tradeInModels = wrap("tradeInModels", "valores_retoma");
    const r = await runChat({ client, model: cfg.model, data: tracked, store, messages: [{ role: "user", content: c.q }], send: (e) => events.push(e) });
    usd += costUsd(cfg.model, r.inputTokens, r.outputTokens);
    const text = events.flatMap((e) => (e.type === "text" ? e.delta : [])).join("");
    const problems = [
      ...(r.unbackedPrices.length ? [`precio sin respaldo: ${r.unbackedPrices.map(cop).join(", ")}`] : []),
      ...(c.tools ?? []).filter((t) => !usedTools.includes(t)).map((t) => `no usó ${t}`),
      ...(c.must ?? []).filter((re) => !re.test(text)).map((re) => `falta ${re}`),
      // El slug del enlace puede traer "reacondicionado" o "forro"; lo que cuenta es lo que lee el cliente.
      ...[...(c.mustNot ?? []), ...ALWAYS_NOT].filter((re) => re.test(text.replace(/\]\([^)]*\)/g, "]"))).map((re) => `sobra ${re}`),
      ...(c.handoff && !r.handoff ? ["no pasó a WhatsApp"] : []),
    ];
    check(problems.length === 0, c.q, problems.join("; "));
    console.log(`   ${text.replace(/\s+/g, " ").slice(0, 400)}${events.some((e) => e.type === "products") ? "  [tarjetas]" : ""}${r.handoff ? "  [WhatsApp]" : ""}`);
  }
  console.log(`\nCosto aproximado: US$ ${usd.toFixed(4)}`);
}

await db.$disconnect();
console.log(failures ? `\n✖ ${failures} con problemas` : "\n✔ Todo bien");
process.exit(failures ? 1 : 0);
