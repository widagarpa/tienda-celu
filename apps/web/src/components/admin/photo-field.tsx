"use client";

import { useRef, useState } from "react";
import { ImageUp, Loader2, X } from "lucide-react";
import { cloudinaryImageUrl, isCloudinaryUrl } from "@tienda-celu/contracts/images";
import { uploadProductImageAction } from "@/actions/admin";
import { Label, inputClass } from "@/components/form/fields";
import { shrinkImage } from "@/lib/shrink-image";

const ACCEPT = "image/jpeg,image/png,image/webp";
/** Las acciones del servidor aceptan hasta 6 MB (next.config); ya achicadas pesan mucho menos. */
const MAX_SEND = 5.5 * 1024 * 1024;

export const toUrls = (text: string) =>
  text
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * (API-08) Fotos del producto: subirlas desde el celular (cámara o galería) o pegar links, una por
 * línea. Las subidas van a Cloudinary por la API y su link se agrega a la lista. La primera es la
 * portada. El textarea `name` ("images") es lo que lee el formulario al guardar (ver `readPhotos`).
 * Con `optional` sirve para las fotos propias de una variante (WEB-06), que pueden quedar vacías.
 */
export function PhotoField({
  defaultUrls,
  uploads,
  disabled,
  name = "images",
  label = "Fotos",
  optional,
  hint,
}: {
  defaultUrls: string[];
  uploads: { enabled: boolean; reason?: string };
  disabled?: boolean;
  name?: string;
  label?: string;
  optional?: boolean;
  /** Texto de ayuda antes del "Sube fotos o pega links". */
  hint?: string;
}) {
  const [text, setText] = useState(defaultUrls.join("\n"));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const urls = toUrls(text);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    for (const [i, original] of list.entries()) {
      setBusy(list.length > 1 ? `Subiendo ${i + 1} de ${list.length}…` : "Subiendo…");
      if (!ACCEPT.split(",").includes(original.type)) {
        setError(`"${original.name}" no es JPG, PNG ni WEBP.`);
        continue;
      }
      const file = await shrinkImage(original, { maxPx: 1600, minBytes: 1_000_000, quality: 0.9 });
      if (file.size > MAX_SEND) {
        setError(`"${original.name}" pesa demasiado. Toma la foto otra vez o usa una captura.`);
        continue;
      }
      const fd = new FormData();
      fd.set("file", file, file.name);
      const r = await uploadProductImageAction(fd);
      if (!r.ok) {
        setError(r.error.message);
        break;
      }
      setText((t) => [...toUrls(t), r.data.url].join("\n"));
    }
    setBusy(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const remove = (url: string) => setText((t) => toUrls(t).filter((u) => u !== url).join("\n"));

  return (
    <div>
      <Label htmlFor={name} optional={optional}>
        {label}
      </Label>
      {urls.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {urls.map((u, i) => (
            <li key={`${u}-${i}`} className="relative size-20 overflow-hidden rounded-lg border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del panel */}
              <img src={isCloudinaryUrl(u) ? cloudinaryImageUrl(u, { width: 160 }) : u} alt="" className="size-full object-contain" />
              {i === 0 && <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[10.5px] font-semibold text-white">Portada</span>}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => remove(u)}
                  aria-label="Quitar foto"
                  className="absolute top-0.5 right-0.5 grid size-6 place-items-center rounded-full bg-black/60 text-white"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {uploads.enabled && !disabled && (
        <>
          <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => upload(e.target.files)} />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={!!busy}
            className="mb-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed text-sm font-semibold text-primary hover:bg-accent disabled:opacity-70"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
            {busy ?? "Subir fotos (cámara o galería)"}
          </button>
        </>
      )}

      <textarea
        id={name}
        name={name}
        rows={optional ? 2 : 3}
        required={!optional}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`${inputClass} h-auto py-2.5 font-mono text-[12.5px]`}
        placeholder="https://…/foto-frente.jpg"
      />
      {error && (
        <p role="alert" className="mt-1 text-[12.5px] font-semibold text-destructive">
          {error}
        </p>
      )}
      <p className="mt-1 text-[12px] text-muted-foreground">
        {hint ? `${hint} ` : ""}
        {uploads.enabled ? "Sube fotos o pega links (uno por línea)." : "Pega links de fotos (uno por línea)."} La primera es la portada.
        {!uploads.enabled && uploads.reason ? ` Para subir fotos desde el celular: ${uploads.reason}` : ""}
      </p>
    </div>
  );
}

/** Fotos de un PhotoField en la forma del contrato. */
export function readPhotos(fd: FormData, name: string, alt?: string) {
  return toUrls(String(fd.get(name) ?? "")).map((url) => ({ url, alt: alt ?? "" }));
}
