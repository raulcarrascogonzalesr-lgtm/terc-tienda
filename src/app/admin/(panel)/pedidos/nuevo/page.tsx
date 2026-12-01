import Link from "next/link";
import { listAllProducts, listLinkableSales } from "../../data";
import { PageHeader } from "../../ui";
import { ManualOrderForm } from "./ManualOrderForm";

export const dynamic = "force-dynamic";

export default async function NewManualOrderPage() {
  const [products, sales] = await Promise.all([listAllProducts(), listLinkableSales().catch(() => [])]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

  return (
    <section className="space-y-6">
      <Link href="/admin/pedidos" className="text-sm text-[#288868] underline">
        ← Volver a pedidos
      </Link>
      <PageHeader
        eyebrow="Pedidos"
        title="Nuevo pedido manual"
        subtitle="Para una venta hecha por fuera de terc.cl (WhatsApp, Marketplace, Mercado Libre, en persona…). Queda en Pedidos igual que una compra de la web: con el cliente, el seguimiento y la garantía."
      />
      <ManualOrderForm
        today={today}
        products={products
          .map((p) => ({
            id: p.id,
            name: p.name,
            price: p.price,
            cost: p.cost,
            stock: p.stock,
            active: p.active,
          }))
          .sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.name.localeCompare(b.name, "es"))}
        sales={sales.map((m) => ({
          id: m.id,
          date: m.date,
          amount: m.amount,
          description: m.description,
          doc: m.doc_type === "factura" ? "Factura" : "Boleta",
          docNumber: m.doc_number,
        }))}
      />
    </section>
  );
}
