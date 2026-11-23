"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, ImageUp, Loader2, X } from "lucide-react";
import { uploadPaymentProofAction } from "@/actions/order";
import { FieldError, Label, inputClass } from "@/components/form/fields";
import { useSavedCustomer } from "@/lib/saved-customer";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

/**
 * Las fotos del celular pesan varios MB: se reducen en el navegador (máx. 1600 px, JPEG)
 * antes de subirlas. Así sube rápido con datos móviles y el comprobante se sigue leyendo.
 */
async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 700_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** WEB-14: subir el comprobante de la transferencia. Pide el WhatsApp del pedido para confirmar que es el cliente. */
export function PaymentProofUpload({ code, alreadySent, maxBytes }: { code: string; alreadySent: boolean; maxBytes: number }) {
  const maxMb = Math.floor(maxBytes / (1024 * 1024));
  const router = useRouter();
  const hydrated = useHydrated();
  const saved = useSavedCustomer();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(!alreadySent);
  const [pending, start] = useTransition();

  async function pick(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!ACCEPT.split(",").includes(f.type)) return setError("Sube una foto (JPG, PNG) o un PDF.");
    const ready = await shrinkImage(f);
    if (ready.size > maxBytes) return setError(`El archivo pesa más de ${maxMb} MB. Toma una captura de pantalla del comprobante.`);
    setFile(ready);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(ready.type.startsWith("image/") ? URL.createObjectURL(ready) : null);
  }

  function clear() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  if (done) {
    return (
      <div role="status" className="flex gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
        <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
        <div className="text-sm">
          <p className="font-bold">¡Recibimos tu comprobante!</p>
          <p>Lo revisamos y te confirmamos por WhatsApp. Cuando el pago esté confirmado, despachamos tu pedido.</p>
        </div>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm">
        <p>
          <span className="font-bold">Ya recibimos tu comprobante.</span> Lo estamos revisando.
        </p>
        <button type="button" onClick={() => setOpen(true)} className="shrink-0 text-[13px] font-semibold text-primary underline">
          Enviar otro
        </button>
      </div>
    );
  }

  return (
    <form
      method="post"
      className="space-y-3 rounded-xl border bg-card p-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!file) return setError("Elige la foto o el PDF del comprobante.");
        const fd = new FormData(ev.currentTarget);
        fd.set("file", file, file.name);
        setError(null);
        start(async () => {
          try {
            const r = await uploadPaymentProofAction(code, fd);
            if (!r.ok) return setError(r.error.message);
            clear();
            setDone(true);
            router.refresh();
          } catch {
            setError("No pudimos subir el archivo. Revisa tu conexión e inténtalo de nuevo.");
          }
        });
      }}
    >
      <div>
        <p className="font-bold">{alreadySent ? "Enviar otro comprobante" : "¿Ya hiciste la transferencia?"}</p>
        <p className="text-[13px] text-muted-foreground">Sube la captura o el PDF del comprobante y lo revisamos.</p>
      </div>

      <input
        ref={inputRef}
        id="proof-file"
        type="file"
        accept={ACCEPT}
        className="sr-only"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-lg border bg-background p-2.5">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no pasa por next/image
            <img src={preview} alt="Vista previa del comprobante" className="size-14 shrink-0 rounded-md object-cover" />
          ) : (
            <span className="grid size-14 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
              <FileText className="size-6" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1 text-[13px]">
            <p className="truncate font-semibold">{file.name}</p>
            <p className="text-muted-foreground">{Math.max(1, Math.round(file.size / 1024))} KB</p>
          </div>
          <button type="button" onClick={clear} aria-label="Quitar archivo" className="grid size-9 place-items-center rounded-full hover:bg-accent">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <label
          htmlFor="proof-file"
          className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-primary/40 bg-accent/40 p-4 text-center text-sm font-semibold text-primary hover:bg-accent"
        >
          <ImageUp className="size-6" aria-hidden />
          Elegir foto o PDF
          <span className="text-[12px] font-normal text-muted-foreground">Captura de Nequi o Bre-B, hasta {maxMb} MB</span>
        </label>
      )}

      <div>
        <Label htmlFor="proof-whatsapp">WhatsApp con el que hiciste el pedido</Label>
        <input
          id="proof-whatsapp"
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          defaultValue={saved?.whatsapp}
          key={saved?.whatsapp ?? "vacio"}
          placeholder="300 123 4567"
          className={inputClass}
        />
      </div>
      <div>
        <Label htmlFor="proof-note" optional>
          Nota
        </Label>
        <input id="proof-note" name="note" maxLength={200} placeholder="Ej.: pagué desde la cuenta de mi hermana" className={inputClass} />
      </div>

      <FieldError id="proof-error" message={error ?? undefined} />
      <button
        type="submit"
        disabled={!hydrated || pending}
        className={cn(
          "flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-bold text-primary-foreground disabled:opacity-60",
        )}
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {pending ? "Subiendo…" : "Enviar comprobante"}
      </button>
      <p className="text-[11.5px] text-muted-foreground">
        Tu comprobante solo lo ve el equipo de la tienda. Lo usamos para confirmar tu pago.
      </p>
    </form>
  );
}
