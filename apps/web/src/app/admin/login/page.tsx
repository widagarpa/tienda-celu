import type { Metadata } from "next";
import { Suspense } from "react";
import { Lock } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/admin/login-form";
import { ADMIN_AVAILABLE } from "@/lib/admin/api";

export const metadata: Metadata = { title: "Entrar" };

/** Entrada al panel. La sesión queda en una cookie que el navegador no deja leer a JavaScript. */
export default function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-10">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Logo />
        <span className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <Lock className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-xl font-extrabold">Panel de la tienda</h1>
          <p className="text-sm text-muted-foreground">Pedidos, productos, inventario y retomas.</p>
        </div>
      </div>

      {ADMIN_AVAILABLE ? (
        <Suspense fallback={<LoginForm />}>
          {searchParams.then((sp) => (
            <LoginForm expired={sp.vencida === "1"} />
          ))}
        </Suspense>
      ) : (
        <p className="rounded-xl border border-dashed bg-card p-4 text-sm">
          El panel necesita la API real. En <code className="font-mono text-[12.5px]">apps/web/.env.local</code> pon{" "}
          <code className="font-mono text-[12.5px]">NEXT_PUBLIC_USE_MOCKS=false</code> y reinicia la web.
        </p>
      )}
    </div>
  );
}
