import { requireAdmin } from "@/lib/admin";
import { Card, PageHeader } from "../ui";
import { Guia } from "./Guia";
import { ASK_CLAUDE } from "./recetas";

export const metadata = { title: "¿Cómo hago…? | Panel TERC" };

export default async function AyudaPage() {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guía del panel"
        title="¿Cómo hago…?"
        subtitle="Todo lo que se hace seguido en TERC, paso a paso. Busca lo que necesitas o elige un color, y apreta la tarjeta para ver los pasos."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-[#dcfce7] p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-[#15803d]">1 · Llega el pedido</p>
          <p className="mt-1 text-sm text-[#14532d]">Te llega un correo &quot;Nueva venta&quot; o &quot;Nueva solicitud&quot;.</p>
        </div>
        <div className="rounded-xl bg-[#ede9fe] p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6d28d9]">2 · Ves la plata → Pagado</p>
          <p className="mt-1 text-sm text-[#3b0764]">El cliente recibe &quot;¡Recibimos tu pago!&quot; y el stock baja solo.</p>
        </div>
        <div className="rounded-xl bg-[#ffedd5] p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-[#c2410c]">3 · Despachas → Enviado</p>
          <p className="mt-1 text-sm text-[#7c2d12]">Con el código de seguimiento, el cliente recibe &quot;va en camino&quot;.</p>
        </div>
      </div>

      <Guia />

      <Card title="Esto todavía conviene pedírselo a Claude">
        <ul className="list-disc space-y-1 pl-5 text-sm text-[#3b4442]">
          {ASK_CLAUDE.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
