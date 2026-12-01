"use client";

import { useActionState, useMemo, useState } from "react";
import { formatCLP } from "@/lib/format";
import { createManualOrder, type ManualOrderResult } from "../../actions";
import { ORDER_CHANNELS, type OrderChannel } from "../../finance";

type ProductOption = { id: string; name: string; price: number; cost: number | null; stock: number; active: boolean };
type CashSale = { id: string; date: string; amount: number; description: string; doc: string; docNumber: string | null };
type Line = { key: number; productId: string; quantity: number; price: string };
type Status = "pending" | "paid" | "shipped" | "delivered";

// Cada paso con su color, para que el formulario se lea de un vistazo.
const STEP_COLORS = ["#16a34a", "#0284c7", "#ea580c", "#7c3aed", "#db2777", "#0891b2", "#ca8a04"];

const STATUSES: { value: Status; label: string; emoji: string; help: string; bg: string; fg: string }[] = [
  { value: "pending", label: "Esperando pago", emoji: "⏳", help: "Quedó en pagar. No baja el stock ni suma a la Caja hasta que lo marques Pagado.", bg: "#fef3c7", fg: "#92400e" },
  { value: "paid", label: "Pagado", emoji: "💰", help: "Ya pagó, falta despachar.", bg: "#ede9fe", fg: "#5b21b6" },
  { value: "shipped", label: "Enviado", emoji: "🚚", help: "Ya va en camino.", bg: "#e0f2fe", fg: "#075985" },
  { value: "delivered", label: "Entregado", emoji: "✅", help: "Ya lo tiene el cliente.", bg: "#dcfce7", fg: "#166534" },
];

const DELIVERY = [
  { value: "despacho_rm", label: "🚐 Despacho TERC en la RM" },
  { value: "courier", label: "📦 Courier (Starken, Chilexpress, Blue…)" },
  { value: "retiro", label: "🤝 Retiro coordinado" },
  { value: "mercadolibre", label: "🟡 Envío de Mercado Libre" },
  { value: "otro", label: "✳️ Otra" },
];

const PAY = ["Transferencia", "Efectivo", "Tarjeta", "Mercado Pago", "Mercado Libre", "Otro"];

function digits(value: string) {
  return value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9);
}

function shortDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  const color = STEP_COLORS[(n - 1) % STEP_COLORS.length];
  return (
    <section className="rounded-xl border-2 bg-white p-5 space-y-4" style={{ borderColor: `${color}33` }}>
      <header className="flex items-start gap-3">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
          style={{ background: color }}
        >
          {n}
        </span>
        <div>
          <h2 className="font-semibold text-[#0a2a2a]">{title}</h2>
          {hint && <p className="text-sm text-[#6b716f]">{hint}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

export function ManualOrderForm({
  today,
  products,
  sales,
}: {
  today: string;
  products: ProductOption[];
  sales: CashSale[];
}) {
  const [state, formAction, pending] = useActionState<ManualOrderResult, FormData>(createManualOrder, null);
  const [channel, setChannel] = useState<OrderChannel>("whatsapp");
  const [document, setDocument] = useState<"Boleta" | "Factura">("Boleta");
  const [lines, setLines] = useState<Line[]>([{ key: 1, productId: "", quantity: 1, price: "" }]);
  const [shipping, setShipping] = useState("");
  const [status, setStatus] = useState<Status>("paid");
  const [cash, setCash] = useState("nueva");
  const [emails, setEmails] = useState<"si" | "no">("no");
  const [email, setEmail] = useState("");

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const sold = status !== "pending";

  const subtotal = lines.reduce((s, l) => s + (Number(digits(l.price)) || 0) * l.quantity, 0);
  const total = subtotal + (Number(digits(shipping)) || 0);
  const costs = lines.filter((l) => l.productId).map((l) => byId.get(l.productId)?.cost);
  const cost = costs.every((c) => c != null)
    ? lines.reduce((s, l) => s + (byId.get(l.productId)?.cost ?? 0) * l.quantity, 0)
    : null;
  // Ganancia aproximada: lo cobrado sin IVA menos el costo neto de los equipos.
  const profit = cost != null && total > 0 ? total - Math.round((total * 19) / 119) - cost : null;

  const update = (key: number, change: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const pick = (key: number, productId: string) => {
    const p = byId.get(productId);
    update(key, { productId, price: p ? String(p.price) : "" });
  };
  const nextKey = Math.max(...lines.map((l) => l.key)) + 1;

  const ch = ORDER_CHANNELS[channel];

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <input type="hidden" name="channel" value={channel} />
        <input type="hidden" name="document" value={document} />
        <input type="hidden" name="status" value={status} />
        <input type="hidden" name="cash" value={sold ? cash : "nueva"} />
        <input type="hidden" name="emails" value={emails} />

        <Step n={1} title="¿Por dónde llegó la venta?" hint="Así después sabes qué canal vende más.">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ORDER_CHANNELS) as OrderChannel[]).map((key) => {
              const c = ORDER_CHANNELS[key];
              const on = key === channel;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannel(key)}
                  className="rounded-full border-2 px-4 py-2 text-sm font-semibold transition"
                  style={{ background: on ? c.fg : c.bg, color: on ? "#fff" : c.fg, borderColor: c.fg + (on ? "" : "33") }}
                >
                  {c.emoji} {c.label}
                </button>
              );
            })}
          </div>
          <label className="block max-w-xs space-y-1 text-sm">
            <span>Día de la venta</span>
            <input type="date" name="date" defaultValue={today} max={today} required className="input" />
          </label>
        </Step>

        <Step n={2} title="Cliente" hint="Solo el nombre es obligatorio. Con el correo, el cliente puede seguir su pedido y recibir los correos.">
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <label className="space-y-1">
              <span>Nombre *</span>
              <input name="name" required className="input" placeholder="Ej: Camila Rojas" />
            </label>
            <label className="space-y-1">
              <span>Celular</span>
              <input name="phone" className="input" placeholder="9 1234 5678" inputMode="tel" />
            </label>
            <label className="space-y-1">
              <span>Correo</span>
              <input
                name="email"
                type="email"
                className="input"
                placeholder="cliente@correo.cl"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="space-y-1">
              <span>Comuna</span>
              <input name="comuna" className="input" placeholder="Ej: Providencia" />
            </label>
            <label className="space-y-1">
              <span>Región</span>
              <input name="region" className="input" placeholder="Ej: Metropolitana" />
            </label>
            <label className="space-y-1">
              <span>Dirección</span>
              <input name="address" className="input" placeholder="Calle, número, depto" />
            </label>
          </div>
          <div className="space-y-3 text-sm">
            <p className="font-medium">¿Boleta o factura?</p>
            <div className="flex gap-2">
              {(["Boleta", "Factura"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDocument(d)}
                  className={`rounded-lg border-2 px-4 py-2 font-semibold ${
                    document === d ? "border-[#0284c7] bg-[#0284c7] text-white" : "border-[#bae6fd] bg-[#f0f9ff] text-[#075985]"
                  }`}
                >
                  {d === "Boleta" ? "🧾" : "🏢"} {d}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span>RUT {document === "Factura" && "*"}</span>
                <input name="rut" className="input" placeholder="12.345.678-9" required={document === "Factura"} />
              </label>
              {document === "Factura" && (
                <label className="space-y-1">
                  <span>Razón social *</span>
                  <input name="business" className="input" required />
                </label>
              )}
              <label className="space-y-1">
                <span>N° de {document.toLowerCase()} (si ya la hiciste)</span>
                <input name="doc_number" className="input" />
              </label>
            </div>
          </div>
        </Step>

        <Step n={3} title="¿Qué compró?" hint="Elige el equipo y escribe el precio real al que lo vendiste (con IVA), aunque sea distinto al de la web.">
          <div className="space-y-3">
            {lines.map((line) => {
              const p = byId.get(line.productId);
              const short = sold && cash === "nueva" && p && p.stock < line.quantity;
              return (
                <div key={line.key} className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3 space-y-2">
                  <div className="grid gap-2 sm:grid-cols-[1fr_90px_150px_auto] items-end text-sm">
                    <label className="space-y-1">
                      <span>Producto</span>
                      <select
                        name="product_id"
                        value={line.productId}
                        onChange={(e) => pick(line.key, e.target.value)}
                        className="input"
                        required
                      >
                        <option value="">Elige un producto…</option>
                        {products.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} · {formatCLP(o.price)} · stock {o.stock}
                            {o.active ? "" : " (oculto)"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span>Cantidad</span>
                      <input
                        name="quantity"
                        type="number"
                        min={1}
                        max={999}
                        value={line.quantity}
                        onChange={(e) => update(line.key, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                        className="input"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Precio c/u (con IVA)</span>
                      <input
                        name="unit_price"
                        inputMode="numeric"
                        value={line.price ? Number(digits(line.price)).toLocaleString("es-CL") : ""}
                        onChange={(e) => update(line.key, { price: digits(e.target.value) })}
                        className="input"
                        placeholder="389.990"
                        required
                      />
                    </label>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                        className="btn-secondary"
                        aria-label="Quitar producto"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {p && Number(line.price) > 0 && Number(line.price) !== p.price && (
                    <p className="text-xs text-[#9a3412]">
                      En la web cuesta {formatCLP(p.price)}: lo vendiste {Number(line.price) < p.price ? "más barato" : "más caro"} (
                      {formatCLP(Math.abs(Number(line.price) - p.price))} de diferencia).
                    </p>
                  )}
                  {short && (
                    <p className="text-xs font-semibold text-[#b91c1c]">
                      ⚠️ Solo hay {p.stock} en stock. Si esta venta ya la anotaste en la Caja, elígela en el paso 6.
                    </p>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setLines((all) => [...all, { key: nextKey, productId: "", quantity: 1, price: "" }])}
              className="btn-secondary"
            >
              + Agregar otro producto
            </button>
          </div>
        </Step>

        <Step n={4} title="Entrega y pago">
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <label className="space-y-1">
              <span>¿Cómo se entrega?</span>
              <select name="delivery" defaultValue="despacho_rm" className="input">
                {DELIVERY.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span>Courier (si aplica)</span>
              <input name="courier" className="input" placeholder="Ej: Starken" />
            </label>
            <label className="space-y-1">
              <span>Envío que pagó el cliente</span>
              <input
                name="shipping_cost"
                inputMode="numeric"
                value={shipping ? Number(digits(shipping)).toLocaleString("es-CL") : ""}
                onChange={(e) => setShipping(digits(e.target.value))}
                className="input"
                placeholder="0 si fue gratis"
              />
            </label>
            <label className="space-y-1">
              <span>¿Cómo pagó?</span>
              <select name="pay_method" defaultValue="Transferencia" className="input">
                {PAY.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span>Nota (solo la ves tú)</span>
              <input name="note" className="input" placeholder="Ej: pidió que lo llamen antes de llegar" />
            </label>
          </div>
        </Step>

        <Step n={5} title="¿En qué va el pedido?">
          <div className="grid gap-2 sm:grid-cols-4">
            {STATUSES.map((s) => {
              const on = s.value === status;
              return (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStatus(s.value)}
                  className="rounded-xl border-2 p-3 text-left text-sm transition"
                  style={{ background: s.bg, color: s.fg, borderColor: on ? s.fg : "transparent" }}
                >
                  <span className="block text-lg">{s.emoji}</span>
                  <span className="block font-bold">{s.label}</span>
                  <span className="block text-xs opacity-80">{s.help}</span>
                </button>
              );
            })}
          </div>
          {(status === "shipped" || status === "delivered") && (
            <label className="block max-w-sm space-y-1 text-sm">
              <span>Código de seguimiento (si tiene)</span>
              <input name="tracking_code" className="input" />
            </label>
          )}
        </Step>

        {sold && (
          <Step
            n={6}
            title="¿Ya anotaste esta plata en la Caja?"
            hint="Para que la venta no se cuente dos veces."
          >
            <div className="space-y-2 text-sm">
              <label
                className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${cash === "nueva" ? "border-[#16a34a] bg-[#f0fdf4]" : "border-[#e4e2dc] bg-white"}`}
              >
                <input type="radio" checked={cash === "nueva"} onChange={() => setCash("nueva")} className="mt-1" />
                <span>
                  <span className="block font-semibold text-[#14532d]">🆕 No, anótala ahora (lo normal)</span>
                  <span className="block text-[#166534]">
                    El pedido se suma solo a la Caja (igual que una compra de la web) y el stock baja.
                    No la registres aparte en &quot;Registrar movimiento&quot;.
                  </span>
                </span>
              </label>
              {sales.length > 0 && (
                <div
                  className={`rounded-xl border-2 p-3 space-y-2 ${cash !== "nueva" ? "border-[#0891b2] bg-[#ecfeff]" : "border-[#e4e2dc] bg-white"}`}
                >
                  <p className="font-semibold text-[#155e75]">
                    🔗 Sí, ya está en la Caja: únela a esta venta (no se suma de nuevo ni baja el stock otra vez)
                  </p>
                  {sales.map((m) => (
                    <label key={m.id} className="flex cursor-pointer items-start gap-3 rounded-lg bg-white/70 p-2">
                      <input type="radio" checked={cash === m.id} onChange={() => setCash(m.id)} className="mt-1" />
                      <span>
                        <span className="font-semibold">{shortDate(m.date)} · {formatCLP(m.amount)}</span>{" "}
                        <span className="text-[#6b716f]">
                          · {m.doc}
                          {m.docNumber ? ` ${m.docNumber}` : ""} · {m.description || "sin descripción"}
                        </span>
                        {total > 0 && m.amount === total && (
                          <span className="ml-2 rounded-full bg-[#16a34a] px-2 py-0.5 text-xs font-semibold text-white">
                            Mismo total ✓
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </Step>
        )}

        <Step n={sold ? 7 : 6} title="¿Le mandamos los correos automáticos?">
          <div className="grid gap-2 sm:grid-cols-2 text-sm">
            <button
              type="button"
              onClick={() => setEmails("no")}
              className={`rounded-xl border-2 p-3 text-left ${emails === "no" ? "border-[#6b716f] bg-[#f1f0ec]" : "border-[#e4e2dc] bg-white"}`}
            >
              <span className="block font-bold">🔕 No, sin correos</span>
              <span className="block text-xs text-[#6b716f]">
                Lo mejor para ventas que ya pasaron o si ya hablas con el cliente por WhatsApp.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setEmails("si")}
              disabled={!email}
              className={`rounded-xl border-2 p-3 text-left disabled:opacity-50 ${emails === "si" ? "border-[#ca8a04] bg-[#fefce8]" : "border-[#e4e2dc] bg-white"}`}
            >
              <span className="block font-bold">📧 Sí, como un pedido de la web</span>
              <span className="block text-xs text-[#6b716f]">
                {email
                  ? "Le llega el correo del estado que elegiste, y después los de enviado, entregado y seguimiento."
                  : "Primero escribe el correo del cliente en el paso 2."}
              </span>
            </button>
          </div>
        </Step>
      </div>

      {/* Resumen siempre a la vista */}
      <aside className="lg:sticky lg:top-6 h-fit space-y-3">
        <div className="rounded-xl bg-[#0a2a2a] p-5 text-white space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-white/60">Resumen</p>
          <span className="inline-block rounded-full px-3 py-1 text-xs font-semibold" style={{ background: ch.bg, color: ch.fg }}>
            {ch.emoji} {ch.label}
          </span>
          <div className="space-y-1 text-sm">
            <p className="flex justify-between">
              <span className="text-white/70">Productos</span>
              <span>{formatCLP(subtotal)}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-white/70">Envío</span>
              <span>{formatCLP(Number(digits(shipping)) || 0)}</span>
            </p>
            <p className="flex justify-between border-t border-white/20 pt-2 text-xl font-bold">
              <span>Total</span>
              <span>{formatCLP(total)}</span>
            </p>
          </div>
          {profit != null && (
            <p
              className="rounded-lg px-3 py-2 text-sm font-semibold"
              style={{ background: profit >= 0 ? "#16a34a" : "#dc2626" }}
            >
              {profit >= 0 ? "▲" : "▼"} Ganancia aprox.: {formatCLP(profit)}
              <span className="block text-xs font-normal opacity-80">sin IVA, antes de envío y costos extra</span>
            </p>
          )}
          <ul className="space-y-1 text-xs text-white/80">
            <li>{sold ? (cash === "nueva" ? "💰 Suma sola a la Caja" : "🔗 Se une a la venta que ya está en la Caja") : "⏳ Suma a la Caja cuando lo marques Pagado"}</li>
            <li>{sold && cash === "nueva" ? "📉 Baja el stock" : "📦 El stock no cambia ahora"}</li>
            <li>{emails === "si" ? "📧 Con correos al cliente" : "🔕 Sin correos al cliente"}</li>
          </ul>
        </div>
        {state?.error && (
          <p className="rounded-lg border border-[#fecaca] bg-[#fef2f2] p-3 text-sm font-medium text-[#b91c1c]">{state.error}</p>
        )}
        <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-base">
          {pending ? "Guardando…" : "Guardar pedido"}
        </button>
      </aside>
    </form>
  );
}
