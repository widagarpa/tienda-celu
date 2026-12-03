"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, X } from "lucide-react";
import type { ChatStreamEvent, ProductSummary } from "@tienda-celu/contracts";
import { ProductThumb } from "@/components/catalog/product-thumb";
import { formatCop } from "@/lib/format";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; content: string; products?: ProductSummary[]; whatsappUrl?: string };

/** Rutas donde el botón estorba (pago y seguimiento). */
const HIDDEN_ON = ["/checkout", "/pedido/"];
const STARTERS = ["¿Tienen estuche para mi celular?", "¿Cuánto vale el domicilio?", "¿Cómo funciona la retoma?"];
const STORAGE = "tc-chat";

function sessionId(): string {
  let id = localStorage.getItem(`${STORAGE}-id`);
  if (!id) localStorage.setItem(`${STORAGE}-id`, (id = crypto.randomUUID()));
  return id;
}

/** Asistente de la tienda (IA-01): responde con el catálogo en vivo y pasa a WhatsApp cuando no sabe. */
export function ChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // La conversación sigue al cambiar de página (dura lo que la pestaña). Cerrado no se pinta, así que leerla
  // aquí no cambia el HTML del servidor.
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(sessionStorage.getItem(STORAGE) ?? "[]") as Msg[];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!busy) sessionStorage.setItem(STORAGE, JSON.stringify(msgs.slice(-30)));
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs, busy]);

  if (!open && HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;

  const patchLast = (f: (m: Msg) => Msg) => setMsgs((all) => [...all.slice(0, -1), f(all.at(-1)!)]);

  async function ask(text: string) {
    const question = text.trim().slice(0, 2000);
    if (!question || busy) return;
    const history = [...msgs, { role: "user" as const, content: question }];
    setMsgs([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId(),
          messages: history.filter((m) => m.content.trim()).slice(-20).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) })),
          context: { page: pathname.slice(0, 200) },
        }),
      });
      if (res.status === 429) throw new Error("Vas muy rápido. Espera un momento y vuelve a preguntar.");
      if (!res.ok || !res.body) throw new Error("No pude responder ahora. Inténtalo de nuevo o escríbenos por WhatsApp.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const parts = buffer.split("\n\n");
        buffer = parts.pop()!;
        for (const part of parts) {
          if (!part.startsWith("data: ")) continue;
          const e = JSON.parse(part.slice(6)) as ChatStreamEvent;
          if (e.type === "text") patchLast((m) => ({ ...m, content: m.content + e.delta }));
          else if (e.type === "products") patchLast((m) => ({ ...m, products: e.products }));
          else if (e.type === "handoff") patchLast((m) => ({ ...m, whatsappUrl: e.whatsappUrl }));
          else if (e.type === "error") patchLast((m) => ({ ...m, content: m.content || e.message }));
        }
      }
    } catch (err) {
      patchLast((m) => ({ ...m, content: err instanceof Error && !(err instanceof TypeError) ? err.message : "Se cortó la conexión. Inténtalo de nuevo." }));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Pregúntale al asistente de la tienda"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 z-40 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-black/15 transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:left-6"
      >
        <MessageCircle className="size-7" aria-hidden />
      </button>
    );
  }

  return (
    <section
      role="dialog"
      aria-label="Asistente de Tienda Celu"
      className="fixed inset-0 z-50 flex flex-col bg-background md:inset-auto md:bottom-6 md:left-6 md:h-[min(600px,80vh)] md:w-[380px] md:rounded-2xl md:border md:shadow-2xl"
    >
      <header className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <p className="font-bold">Asistente de Tienda Celu</p>
          <p className="text-xs text-muted-foreground">Precios y existencias en vivo · si no sé, te paso a WhatsApp</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar el chat" className="grid size-10 place-items-center rounded-full hover:bg-muted">
          <X className="size-5" aria-hidden />
        </button>
      </header>

      <div ref={listRef} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {msgs.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">¡Hola! Pregúntame por precios, si algo le sirve a tu celular, domicilios, pagos, garantía o retoma.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex flex-col gap-2", m.role === "user" ? "items-end" : "items-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap",
                m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {m.content ? <RichText text={m.content} onNavigate={() => setOpen(false)} /> : <span className="animate-pulse">Revisando…</span>}
            </div>
            {m.products && (
              <div className="flex w-full gap-2 overflow-x-auto pb-1">
                {m.products.map((p) => (
                  <Link key={p.id} href={`/p/${p.slug}`} onClick={() => setOpen(false)} className="flex w-40 shrink-0 flex-col rounded-xl border p-2 hover:bg-muted">
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-muted">
                      <ProductThumb category={p.category} src={p.imageUrl} alt={p.name} sizes="160px" />
                    </div>
                    <span className="mt-1.5 line-clamp-2 text-xs">{p.name}</span>
                    <span className="text-sm font-bold">{p.inStock ? `Desde ${formatCop(p.minPriceCop)}` : "Agotado"}</span>
                  </Link>
                ))}
              </div>
            )}
            {m.whatsappUrl && (
              <a href={m.whatsappUrl} target="_blank" rel="noopener noreferrer" className="rounded-full bg-whatsapp px-4 py-2 text-sm font-semibold text-whatsapp-foreground">
                Seguir por WhatsApp
              </a>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex gap-2 border-t p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={2000}
          placeholder="Escribe tu pregunta"
          aria-label="Tu pregunta"
          className="min-w-0 flex-1 rounded-full border bg-background px-4 py-2.5 text-base md:text-sm"
        />
        <button type="submit" disabled={busy || !input.trim()} aria-label="Enviar" className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
          <Send className="size-5" aria-hidden />
        </button>
      </form>
    </section>
  );
}

/** Texto del asistente: enlaces internos [texto](/ruta), **negrita** y _cursiva_. Nada de HTML. */
function RichText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const parts = text.split(/(\[[^\]]+\]\(\/[\w\-/]*\)|\*\*[^*]+\*\*|_[^_\n]+_)/g);
  return parts.map((p, i) => {
    const link = /^\[([^\]]+)\]\((\/[\w\-/]*)\)$/.exec(p);
    if (link)
      return (
        <Link key={i} href={link[2]!} onClick={onNavigate} className="font-semibold underline underline-offset-2">
          {link[1]}
        </Link>
      );
    if (/^\*\*.+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (/^_.+_$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}
