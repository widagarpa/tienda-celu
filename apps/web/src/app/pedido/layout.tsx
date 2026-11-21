// Las páginas de pedido no deben aparecer en buscadores (contienen estado de compras).
export const metadata = { robots: { index: false } };

export default function PedidoLayout({ children }: LayoutProps<"/pedido">) {
  return children;
}
