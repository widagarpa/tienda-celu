import Link from "next/link";

// Home provisional hasta definir el diseño (WEB-02) y construir la home real (WEB-03).
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-16">
      <p className="text-sm font-medium text-neutral-500">Tienda Cel · en construcción</p>
      <h1 className="text-3xl font-semibold tracking-tight">
        Celulares, forros y accesorios — en línea o por WhatsApp.
      </h1>
      <Link
        href="/estilos"
        className="inline-flex h-12 items-center justify-center rounded-xl bg-neutral-900 px-5 font-medium text-white dark:bg-white dark:text-neutral-900"
      >
        Ver propuestas de diseño
      </Link>
    </main>
  );
}
