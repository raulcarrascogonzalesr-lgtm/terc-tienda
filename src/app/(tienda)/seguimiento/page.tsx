import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StoreIcon } from "@/components/icons";
import { Terqui } from "@/components/Terqui";
import { getAdminClient } from "@/lib/supabase";

export const metadata: Metadata = {
  title: "Sigue tu pedido | TERC",
  description: "Revisa en qué va tu compra en TERC con tu número de pedido y tu correo.",
};
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ n?: string; email?: string }> };

// Busca el pedido con el número (los 8 primeros caracteres del id, como sale en los correos) y el
// correo con que se compró. Tienen que calzar los dos; si calzan, lleva a /pedido/<id>.
export default async function TrackingLookupPage({ searchParams }: Props) {
  const { n = "", email = "" } = await searchParams;
  const number = n.replace(/[^0-9a-f]/gi, "").toLowerCase().slice(0, 8);
  const mail = email.trim().toLowerCase().slice(0, 120);
  let notFoundMsg = false;

  if (n || email) {
    const supabase = number.length === 8 && mail.includes("@") ? getAdminClient() : null;
    if (supabase) {
      const { data } = await supabase
        .from("orders")
        .select("id, customer")
        .ilike("customer->>email", mail)
        .order("created_at", { ascending: false })
        .limit(50);
      const match = (data ?? []).find((o) => String(o.id).startsWith(number));
      if (match) redirect(`/pedido/${match.id}`);
    }
    notFoundMsg = true;
  }

  return (
    <div className="shell py-10">
      <section className="mx-auto max-w-md rounded-3xl bg-surface p-6 text-center shadow-[0_16px_40px_-24px_rgba(10,42,42,0.45)] sm:p-10">
        <Terqui pose="listo" className="mx-auto h-28 w-28" />
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink">Sigue tu pedido</h1>
        <p className="mt-2 text-sm text-muted">
          Escribe el número de pedido (sale en tus correos, por ejemplo #1A2B3C4D) y el correo con que compraste.
        </p>
        <form className="mt-6 space-y-3 text-left" method="get">
          <label className="block text-sm font-semibold text-ink">
            Número de pedido
            <input name="n" defaultValue={n} required placeholder="#1A2B3C4D" className="mt-1 w-full rounded-xl border border-line/20 px-4 py-3 uppercase" />
          </label>
          <label className="block text-sm font-semibold text-ink">
            Correo
            <input name="email" type="email" defaultValue={email} required placeholder="tu@correo.cl" className="mt-1 w-full rounded-xl border border-line/20 px-4 py-3" />
          </label>
          {notFoundMsg && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              No encontramos un pedido con esos datos. Revisa el número y el correo, o escríbenos por WhatsApp.
            </p>
          )}
          <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-full bg-cta px-5 py-3 text-sm font-bold text-white hover:bg-cta-hover">
            <StoreIcon name="search" className="h-4 w-4" /> Ver mi pedido
          </button>
        </form>
      </section>
    </div>
  );
}
