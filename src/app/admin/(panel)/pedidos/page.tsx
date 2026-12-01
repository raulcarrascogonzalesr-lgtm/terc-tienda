import Link from "next/link";
import { isRequestOrder } from "@/lib/energy";
import { formatCLP, formatDateTime, ORDER_STATUS_LABELS } from "@/lib/format";
import { listOrders, receiptOrderIds } from "../data";
import type { OrderStatus } from "@/lib/types";
import { PageHeader } from "../ui";
import { orderChannel } from "../finance";

export const dynamic = "force-dynamic";

// Color de cada estado y lo que le toca hacer a Raúl (para que se entienda de un vistazo).
const STATUS_STYLE: Record<OrderStatus, { bg: string; fg: string; next: string }> = {
  pending: { bg: "#fef3c7", fg: "#92400e", next: "Revisar el banco → Pagado" },
  paid: { bg: "#ede9fe", fg: "#5b21b6", next: "Despachar → código + Enviado" },
  shipped: { bg: "#e0f2fe", fg: "#075985", next: "Cuando llegue → Entregado" },
  delivered: { bg: "#dcfce7", fg: "#166534", next: "Listo ✓" },
  failed: { bg: "#fee2e2", fg: "#991b1b", next: "Nada (pago rechazado)" },
  cancelled: { bg: "#f1f0ec", fg: "#6b716f", next: "Nada" },
};

export default async function OrdersPage() {
  const [orders, withReceipt] = await Promise.all([listOrders(), receiptOrderIds()]);
  const count = (status: OrderStatus) => orders.filter((o) => o.status === status).length;
  const summary: { status: OrderStatus; label: string }[] = [
    { status: "pending", label: "Esperando pago" },
    { status: "paid", label: "Por despachar" },
    { status: "shipped", label: "En camino" },
  ];
  return (
    <section className="space-y-4">
      <PageHeader
        eyebrow="Tienda"
        title="Pedidos"
        subtitle="Las compras hechas en terc.cl, las solicitudes de Energía y las ventas que anotas a mano (WhatsApp, Marketplace, en persona…). Abre uno para cambiar su estado o agregar el seguimiento."
      >
        <Link href="/admin/pedidos/nuevo" className="btn-primary">
          ＋ Nuevo pedido manual
        </Link>
      </PageHeader>
      <div className="grid gap-3 sm:grid-cols-3">
        {summary.map(({ status, label }) => {
          const style = STATUS_STYLE[status];
          return (
            <div key={status} className="rounded-xl p-4" style={{ background: style.bg, color: style.fg }}>
              <p className="text-xs font-bold uppercase tracking-wide">{label}</p>
              <p className="mt-1 text-3xl font-extrabold">{count(status)}</p>
              <p className="text-xs">{style.next}</p>
            </div>
          );
        })}
      </div>
      {orders.length === 0 ? (
        <p className="text-[#6b716f]">Todavía no hay pedidos.</p>
      ) : (
        <div className="bg-white rounded-xl border border-[#e4e2dc] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[#6b716f] border-b border-[#e4e2dc]">
              <tr>
                <th className="p-3">Fecha</th>
                <th className="p-3">Cliente</th>
                <th className="p-3">Canal</th>
                <th className="p-3">Comuna</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Qué hacer</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr
                  key={o.id}
                  className="border-b border-[#efede8] last:border-0 hover:bg-[#fafaf8]"
                >
                  <td className="p-3 whitespace-nowrap">
                    <Link href={`/admin/pedidos/${o.id}`} className="text-[#288868] underline">
                      {formatDateTime(o.created_at)}
                    </Link>
                  </td>
                  <td className="p-3">{o.customer.name}</td>
                  <td className="p-3 whitespace-nowrap">
                    {(() => {
                      const ch = orderChannel(o);
                      return (
                        <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: ch.bg, color: ch.fg }}>
                          {ch.emoji} {ch.label}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="p-3">{o.customer.comuna}</td>
                  <td className="p-3 text-right whitespace-nowrap">{formatCLP(o.total)}</td>
                  <td className="p-3">
                    {isRequestOrder(o) && o.status === "pending" ? (
                      <span className="rounded-full bg-[#fbf3d9] px-2 py-0.5 text-xs font-semibold text-[#7a6420]">
                        Solicitud por aprobar
                      </span>
                    ) : (
                      <>
                        <span
                          className="rounded-full px-2 py-0.5 text-xs font-semibold"
                          style={{ background: STATUS_STYLE[o.status].bg, color: STATUS_STYLE[o.status].fg }}
                        >
                          {ORDER_STATUS_LABELS[o.status]}
                        </span>
                        {isRequestOrder(o) && <span className="ml-1 text-xs text-[#6b716f]">(transferencia)</span>}
                      </>
                    )}
                    {o.status === "pending" && withReceipt.has(o.id) && (
                      <span className="ml-1 rounded-full bg-[#16a34a] px-2 py-0.5 text-xs font-semibold text-white">
                        🧾 Subió comprobante
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-xs whitespace-nowrap">
                    <Link href={`/admin/pedidos/${o.id}`} className="hover:underline" style={{ color: STATUS_STYLE[o.status].fg }}>
                      {STATUS_STYLE[o.status].next}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
