import { after, NextResponse } from "next/server";
import { emailEnabled, escapeHtml, sendMail, siteUrl } from "@/lib/email";
import { formatCLP } from "@/lib/format";
import { orderNumber } from "@/lib/order-emails";
import {
  countReceipts,
  ensureReceiptsBucket,
  RECEIPT_MAX_BYTES,
  RECEIPT_MAX_FILES,
  RECEIPT_TYPES,
  RECEIPTS_BUCKET,
} from "@/lib/receipts";
import { SITE } from "@/lib/site";
import { getAdminClient } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// El cliente sube la foto o el PDF de su transferencia desde la página de "solo falta tu transferencia".
// Solo sirve para pedidos que existen y siguen esperando el pago, y como máximo 3 archivos por pedido.
// El archivo NO confirma el pago: Raúl igual revisa el banco y marca "Pagado" en el panel.
export async function POST(request: Request) {
  const supabase = getAdminClient();
  if (!supabase) return NextResponse.json({ error: "No disponible por ahora" }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const file = form?.get("file");
  if (!UUID.test(id) || !(file instanceof File)) {
    return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  }
  const ext = RECEIPT_TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Sube una foto (JPG o PNG) o un PDF" }, { status: 400 });
  if (file.size > RECEIPT_MAX_BYTES) return NextResponse.json({ error: "El archivo pesa más de 8 MB" }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "El archivo está vacío" }, { status: 400 });

  const { data: order } = await supabase.from("orders").select("id, status, total, customer").eq("id", id).maybeSingle();
  if (!order) return NextResponse.json({ error: "No encontramos el pedido" }, { status: 404 });
  if (order.status !== "pending") {
    return NextResponse.json({ error: "Este pedido ya no espera pago. Si tienes dudas, escríbenos por WhatsApp." }, { status: 400 });
  }
  if ((await countReceipts(supabase, id)) >= RECEIPT_MAX_FILES) {
    return NextResponse.json({ error: "Ya recibimos tus comprobantes. Si falta algo, mándalo por WhatsApp." }, { status: 400 });
  }

  const path = `${id}/${Date.now()}.${ext}`;
  const body = Buffer.from(await file.arrayBuffer());
  let { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, body, { contentType: file.type });
  if (error && /bucket not found/i.test(error.message)) {
    await ensureReceiptsBucket(supabase);
    ({ error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, body, { contentType: file.type }));
  }
  if (error) {
    console.error("No se pudo guardar el comprobante", error.message);
    return NextResponse.json({ error: "No se pudo subir. Intenta de nuevo o mándalo por WhatsApp." }, { status: 500 });
  }

  // Aviso a TERC por correo para que revise el banco.
  if (emailEnabled()) {
    const number = orderNumber(id);
    const customer = (order.customer ?? {}) as Record<string, string>;
    const link = `${siteUrl()}/admin/pedidos/${id}`;
    after(() =>
      sendMail({
        to: SITE.email,
        replyTo: customer.email,
        subject: `Comprobante recibido · Pedido ${number} · ${formatCLP(order.total)}`,
        text: `${customer.name ?? "Un cliente"} subió el comprobante del pedido ${number} (${formatCLP(order.total)}).\nRevisa el banco y, si llegó la plata, márcalo "Pagado": ${link}`,
        html: `<p><strong>${escapeHtml(customer.name ?? "Un cliente")}</strong> subió el comprobante del pedido <strong>${number}</strong> (${formatCLP(order.total)}).</p><p>Revisa el banco y, si llegó la plata, márcalo <strong>Pagado</strong>.</p><p><a href="${link}">Abrir el pedido en el panel</a></p>`,
      }),
    );
  }

  return NextResponse.json({ ok: true });
}
