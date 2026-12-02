import Image from "next/image";
import Link from "next/link";

/**
 * Logo de Tienda Celu Pereira: el átomo (imagen de marca, fondo blanco) + el nombre en texto, para
 * que se lea nítido y cambie de color en el tema oscuro. En oscuro el átomo va sobre una ficha blanca
 * porque la imagen no tiene transparencia.
 */
export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-lg" aria-label="Tienda Celu Pereira, ir al inicio">
      <span className="grid size-9 place-items-center rounded-[10px] bg-white">
        <Image src="/brand/logo-icono.png" alt="" width={30} height={35} priority className="h-[30px] w-auto" />
      </span>
      <span className="flex flex-col leading-none" aria-hidden>
        <span className="text-[9px] font-extrabold tracking-[0.42em] text-foreground">TIENDA</span>
        <span className="mt-0.5 text-[17px] font-extrabold tracking-tight">
          <span className="text-cta">CELU</span> <span className="text-foreground">PEREIRA</span>
        </span>
      </span>
    </Link>
  );
}
