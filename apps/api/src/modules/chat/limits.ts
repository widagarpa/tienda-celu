/** Límites de uso y costo del asistente (IA-04). */
import type { PrismaClient } from "@prisma/client";

const num = (name: string, fallback: number): number => {
  const n = Number(process.env[name]);
  return process.env[name]?.trim() && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export type ChatConfig = ReturnType<typeof loadChatConfig>;

export function loadChatConfig() {
  return {
    /** Sin ANTHROPIC_API_KEY, o con CHAT_ENABLED=false, el chat responde con el botón de WhatsApp. */
    enabled: process.env.CHAT_ENABLED?.trim() !== "false" && !!process.env.ANTHROPIC_API_KEY?.trim(),
    model: process.env.CHAT_MODEL?.trim() || "claude-haiku-5-5",
    /** Dólares por día para toda la tienda. Al pasarlo, el chat manda a WhatsApp hasta mañana (hora UTC). */
    dailyBudgetUsd: num("CHAT_DAILY_BUDGET_USD", 3),
    perSessionPerDay: num("CHAT_MAX_PER_SESSION_DAY", 40),
    perIpPerDay: num("CHAT_MAX_PER_IP_DAY", 150),
    perIpPerMinute: num("CHAT_RATE_PER_MIN", 8),
  };
}

/** Dólares por millón de tokens (entrada, salida). Si el modelo no está aquí se cobra como Sonnet, para no quedarse corto. */
const PRICES: Record<string, [number, number]> = { "claude-haiku-5-5": [0.1, 0.5] };
export const costUsd = (model: string, input: number, output: number) => {
  const [i, o] = PRICES[model] ?? [2, 10];
  return (input * i + output * o) / 1_000_000;
};

/** Dónde se guarda el gasto del día, para que un deploy no reinicie el presupuesto. */
export type SpendStore = { spent(day: string): Promise<number>; add(day: string, usd: number): Promise<void> };

export const dbSpendStore = (db: PrismaClient): SpendStore => ({
  spent: async (day) => (await db.chatDailySpend.findUnique({ where: { day } }))?.usd ?? 0,
  add: async (day, usd) => {
    await db.chatDailySpend.upsert({ where: { day }, create: { day, usd }, update: { usd: { increment: usd } } });
  },
});

/**
 * Contadores del día. El gasto se guarda en la base; sesiones e IPs quedan en memoria.
 * shortcut: sesiones e IPs se reinician con cada deploy, y cada réplica lee el gasto guardado una vez al día;
 * con más de una réplica, leer el gasto en cada mensaje.
 */
export class ChatLimits {
  private day = "";
  private loadedDay = "";
  private sessions = new Map<string, number>();
  private ips = new Map<string, number>();
  spentUsd = 0;

  private readonly cfg: ChatConfig;
  private readonly store?: SpendStore;
  constructor(cfg: ChatConfig, store?: SpendStore) {
    this.cfg = cfg;
    this.store = store;
  }

  /** Trae el gasto ya guardado del día (una vez por día). */
  async load(now = new Date()) {
    this.roll(now);
    if (!this.store || this.loadedDay === this.day) return;
    const saved = await this.store.spent(this.day);
    this.spentUsd = Math.max(this.spentUsd, saved);
    this.loadedDay = this.day;
  }

  private roll(now: Date) {
    const day = now.toISOString().slice(0, 10);
    if (day === this.day) return;
    this.day = day;
    this.sessions.clear();
    this.ips.clear();
    this.spentUsd = 0;
  }

  /** Cuenta el mensaje si cabe. Devuelve el motivo si no. */
  take(sessionId: string, ip: string, now = new Date()): string | null {
    this.roll(now);
    if (this.spentUsd >= this.cfg.dailyBudgetUsd) return "budget";
    const s = this.sessions.get(sessionId) ?? 0;
    const i = this.ips.get(ip) ?? 0;
    if (s >= this.cfg.perSessionPerDay || i >= this.cfg.perIpPerDay) return "quota";
    this.sessions.set(sessionId, s + 1);
    this.ips.set(ip, i + 1);
    return null;
  }

  async spend(usd: number, now = new Date()) {
    this.roll(now);
    this.spentUsd += usd;
    await this.store?.add(this.day, usd);
  }
}
