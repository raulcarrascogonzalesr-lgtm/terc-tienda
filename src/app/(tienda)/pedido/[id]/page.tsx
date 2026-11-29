import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoreIcon, WhatsAppIcon, type IconName } from "@/components/icons";
import { ReceiptUpload } from "@/components/ReceiptUpload";
import { Terqui } from "@/components/Terqui";
import { TransferDetails } from "@/components/TransferDetails";
import { formatCLP, formatDateTime } from "@/lib/format";
import { orderNumber } from "@/lib/order-emails";
import { countReceipts } from "@/lib/receipts";
import { courierLabel } from "@/lib/shipping";
import { whatsappLink } from "@/lib/site";
import { getAdminClient } from "@/lib/supabase";
import type { Order } from "@/lib/types";

export const metadata: Metadata = { title: "Sigue tu pedido | TERC", robots: { index: false } };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "Sigue tu pedido" (Raúl, 29-11-2026). El link lleva el id completo del pedido (imposible de adivinar),
// que solo tiene el cliente por sus correos. Muestra solo el estado, lo comprado y el seguimiento:
// nunca la dirección, el teléfono ni el RUT.
export default async function OrderTrackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = UUID.test(id) ? getAdminClient() : null;
  if (!supabase) notFound();
  const { data } = await supabase
    .from("orders")
    .select("id, status, customer, items, total, tracking_code, created_at, paid_at, delivered_at")
    .eq("id", id)
    .maybeSingle();
  const order = data as Pick<
    Order,
    "id" | "status" | "customer" | "items" | "total" | "tracking_code" | "created_at" | "paid_at" | "delivered_at"
  > | null;
  if (!order) notFound();

  const number = orderNumber(order.id);
  const name = order.customer?.name?.trim().split(/\s+/)[0] ?? "";
  const transfer = order.customer?.payment === "transferencia";
  const hasReceipt = order.status === "pending" && transfer ? (await countReceipts(supabase, order.id)) > 0 : false;
  const cancelled = order.status === "cancelled" || order.status === "failed";
  const reached = { pending: 0, paid: 1, shipped: 2, delivered: 3, failed: 0, cancelled: 0 }[order.status];
  const courier = order.customer?.courier ? courierLabel(order.customer.courier) : null;

  const steps: { icon: IconName; title: string; text: string; color: string }[] = [
    {
      icon: "receipt",
      title: "Pedido recibido",
      text: formatDateTime(order.created_at),
      color: "#f59e0b",
    },
    {
      icon: "bank",
      title: "Pago confirmado",
      text: order.paid_at
        ? formatDateTime(order.paid_at)
        : hasReceipt
          ? "Recibimos tu comprobante. Lo estamos revisando en el banco."
          : "Esperando tu transferencia",
      color: "#7c3aed",
    },
    {
      icon: "truck",
      title: "En camino",
      text: order.tracking_code
        ? `${courier ? `${courier} · ` : ""}código ${order.tracking_code}`
        : "Te avisamos por correo apenas lo despachemos",
      color: "#0284c7",
    },
    {
      icon: "heart",
      title: "Entregado",
      text: order.delivered_at ? formatDateTime(order.delivered_at) : "¡Ya casi!",
      color: "#16a34a",
    },
  ];

  const wa = whatsappLink(`Hola TERC, tengo una consulta por mi pedido ${number}.`);

  return (
    <div className="shell py-10">
      <section className="mx-auto max-w-2xl rounded-3xl bg-surface p-6 shadow-[0_16px_40px_-24px_rgba(10,42,42,0.45)] sm:p-10">
        <div className="text-center">
          <Terqui pose={order.status === "delivered" ? "celebra" : "listo"} className="mx-auto h-28 w-28" />
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-mint-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-pine-700">
            Pedido {number}
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink">
            {cancelled ? "Este pedido fue cancelado" : `Hola${name ? ` ${name}` : ""}, así va tu pedido`}
          </h1>
        </div>

        {!cancelled && (
          <ol className="mt-8 space-y-0">
            {steps.map((step, i) => {
              const done = i <= reached;
              const current = i === reached + 1 || (i === reached && i === steps.length - 1);
              return (
                <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < steps.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute left-5 top-10 h-[calc(100%-2.5rem)] w-1 -translate-x-1/2 rounded-full"
                      style={{ background: i < reached ? step.color : "#e5e7eb" }}
                    />
                  )}
                  <span
                    className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={done ? { background: step.color, color: "#fff" } : { background: "#f3f4f6", color: "#9ca3af" }}
                  >
                    <StoreIcon name={done ? "check" : step.icon} className="h-5 w-5" />
                  </span>
                  <div className={`pt-1 ${done || current ? "" : "opacity-60"}`}>
                    <p className="font-bold text-ink">{step.title}</p>
                    <p className="text-sm text-muted">{step.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {order.status === "pending" && transfer && (
          <div className="mt-8 space-y-4 rounded-2xl bg-amber-50 p-5 text-center ring-1 ring-amber-200">
            <p className="font-bold text-amber-900">Para avanzar, solo falta tu transferencia</p>
            <TransferDetails number={number} total={order.total} />
            {!hasReceipt && (
              <div className="flex justify-center">
                <ReceiptUpload orderId={order.id} />
              </div>
            )}
          </div>
        )}

        <div className="mt-8 rounded-2xl border border-line/10 p-5 text-sm">
          <p className="mb-3 font-bold text-ink">Lo que compraste</p>
          <ul className="space-y-1.5">
            {order.items.map((item) => (
              <li key={item.product_id} className="flex justify-between gap-4">
                <span>
                  {item.quantity} × {item.name}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-line/10 pt-3 font-bold text-ink">
            <span>Total</span>
            <span>{formatCLP(order.total)}</span>
          </p>
        </div>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-2 rounded-full bg-cta px-5 py-3 text-sm font-bold text-white hover:bg-cta-hover"
            >
              <WhatsAppIcon className="h-4 w-4" /> ¿Dudas? Escríbenos
            </a>
          )}
          <Link href="/" className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-pine-700 ring-1 ring-pine-700/30 hover:bg-mint-50">
            Ir a la tienda <StoreIcon name="arrow" className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
