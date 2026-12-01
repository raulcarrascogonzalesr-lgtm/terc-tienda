"use server";

import { randomInt, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { normalizeCode } from "@/lib/coupons";
import { ORDER_STATUS_LABELS, QUOTE_STATUS_LABELS } from "@/lib/format";
import { emailEnabled, siteUrl } from "@/lib/email";
import { couponLink } from "@/lib/coupon-link";
import { isEnergy } from "@/lib/energy";
import { couponMessage } from "./cupones/message";
import { resendOrderEmail, sendOrderEmailOnce, type EmailKind } from "@/lib/order-emails";
import { getAdminClient } from "@/lib/supabase";
import type { Order, OrderStatus, QuoteStatus } from "@/lib/types";
import { CHANNEL_LABELS, DAD_CARD, EXPENSE_CATEGORIES, INCOME_CATEGORIES, ORDER_CHANNELS, OTHER_OUTFLOWS, vatIn } from "./finance";
import { normalizePhone, normalizeRut } from "@/lib/address";
import { DOCS_BUCKET, formatDocuments, isStoredDocument, parseDocuments } from "@/lib/documents";
import { NO_PHOTO_IMAGE } from "@/lib/photo";

function db() {
  const supabase = getAdminClient();
  if (!supabase) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  return supabase;
}

export async function updateOrder(id: string, form: FormData) {
  await requireAdmin();
  const status = String(form.get("status")) as OrderStatus;
  if (!(status in ORDER_STATUS_LABELS)) throw new Error("Estado no válido");
  const tracking = String(form.get("tracking_code") ?? "").trim() || null;

  const supabase = db();
  const { data: current, error: readError } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .single();
  if (readError) throw readError;
  const order = current as Order;

  // Un pago recibido por fuera (por ejemplo, transferencia) también descuenta stock.
  if (status === "paid" && (current.status === "pending" || current.status === "failed")) {
    const { error } = await supabase.rpc("mark_order_paid", {
      p_order_id: id,
      p_payment_id: "manual",
    });
    if (error) throw error;
    // Venta anotada a mano que se pagó después: su plata va a la Caja como "Venta fuera de la web".
    if (order.channel && !order.movement_id) await recordManualSale(order, todayInChile());
  }

  const { error } = await supabase
    .from("orders")
    .update({ status, tracking_code: tracking })
    .eq("id", id);
  if (error) throw error;

  // Día en que lo recibió: desde ahí corren los correos de seguimiento.
  // Solo la primera vez (antes de correr correos-seguimiento.sql la columna no existe y no pasa nada).
  if (status === "delivered") {
    await supabase.from("orders").update({ delivered_at: new Date().toISOString() }).eq("id", id).is("delivered_at", null);
  }

  // Correos al cliente: cada uno sale una sola vez por pedido (nunca si se anotó "sin correos").
  if (order.emails_off) {
    // nada
  } else if (status === "paid") after(() => sendOrderEmailOnce(id, "paid"));
  else if (status === "shipped" && tracking) after(() => sendOrderEmailOnce(id, "shipped"));
  else if (status === "delivered") after(() => sendOrderEmailOnce(id, "delivered"));

  revalidatePath("/admin");
  revalidatePath("/admin/pedidos");
  revalidatePath(`/admin/pedidos/${id}`);
  revalidatePath("/", "layout");
}

export type ResendResult = { ok?: boolean; error?: string } | null;

// Vuelve a enviar al cliente un correo del pedido (por ejemplo, si no le llegó).
export async function resendEmail(id: string, kind: EmailKind): Promise<ResendResult> {
  await requireAdmin();
  if (!emailEnabled()) return { error: "Falta configurar SMTP_PASSWORD en cPanel" };
  if (!(await resendOrderEmail(id, kind))) return { error: "No se pudo enviar. Revisa el correo del cliente y el código de seguimiento." };
  revalidatePath(`/admin/pedidos/${id}`);
  return { ok: true };
}

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// Kilos con decimales: acepta "2,5" o "2.5".
function kgOrNull(value: FormDataEntryValue | null): number | null {
  const n = Number(String(value ?? "").trim().replace(",", "."));
  return String(value ?? "").trim() !== "" && Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
}

function intOrNull(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? "").replace(/[.$\s]/g, "");
  if (text === "") return null;
  const n = Math.floor(Number(text));
  return Number.isFinite(n) ? n : null;
}

async function uploadImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("La foto debe ser una imagen");
  const ext =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${randomUUID()}.${ext}`;
  const supabase = db();
  const { error } = await supabase.storage
    .from("productos")
    .upload(path, file, { contentType: file.type });
  if (error) throw error;
  return supabase.storage.from("productos").getPublicUrl(path).data.publicUrl;
}

export type SaveResult = { error: string } | null;

export async function saveProduct(_prev: SaveResult, form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const id = String(form.get("id") ?? "") || null;
  const name = String(form.get("name") ?? "").trim();
  const price = intOrNull(form.get("price"));
  const stock = intOrNull(form.get("stock"));
  const grade = String(form.get("grade"));

  if (!name) return { error: "Falta el nombre" };
  if (price === null || price < 0) return { error: "El precio no es válido" };
  if (stock === null || stock < 0) return { error: "El stock no es válido" };
  if (!["A", "B", "C"].includes(grade)) return { error: "El grado no es válido" };

  const battery = intOrNull(form.get("battery_health"));
  if (battery !== null && (battery < 0 || battery > 100)) {
    return { error: "La batería debe estar entre 0 y 100" };
  }

  const values: Record<string, unknown> = {
    name,
    slug: slugify(String(form.get("slug") ?? "") || name),
    brand: String(form.get("brand") ?? "").trim(),
    category: String(form.get("category") ?? "").trim(),
    grade,
    price,
    list_price: intOrNull(form.get("list_price")),
    compare_price: intOrNull(form.get("compare_price")),
    offer_ends_at: String(form.get("offer_ends_at") ?? "").trim() || null,
    offer_name: String(form.get("offer_name") ?? "").trim().slice(0, 40) || null,
    cost: intOrNull(form.get("cost")),
    stock,
    battery_health: battery,
    warranty_months: intOrNull(form.get("warranty_months")) ?? 12,
    description: String(form.get("description") ?? "").trim(),
    tech_sheet: String(form.get("tech_sheet") ?? "").trim() || null,
    documents: formatDocuments(parseDocuments(String(form.get("documents") ?? ""))) || null,
    active: form.get("active") === "on",
    on_demand: form.get("on_demand") === "on",
    supplier: String(form.get("supplier") ?? "").trim() || null,
    supplier_sku: String(form.get("supplier_sku") ?? "").trim() || null,
    ship_weight_kg: kgOrNull(form.get("ship_weight_kg")),
    ship_length_cm: intOrNull(form.get("ship_length_cm")),
    ship_width_cm: intOrNull(form.get("ship_width_cm")),
    ship_height_cm: intOrNull(form.get("ship_height_cm")),
  };
  if (!values.brand || !values.category) return { error: "Faltan la marca o la categoría" };
  const box = [values.ship_length_cm, values.ship_width_cm, values.ship_height_cm] as (number | null)[];
  if (box.some((n) => n !== null && n <= 0)) return { error: "Las medidas del paquete deben ser mayores que 0" };
  if (values.offer_ends_at && !((values.compare_price as number | null) && (values.compare_price as number) > price)) {
    return { error: "Para una oferta con fecha, pon el precio de antes (mayor que el precio actual)" };
  }

  // Fotos extra: enlaces (uno por línea) más los archivos que se suban.
  const links = String(form.get("images") ?? "")
    .split(/\s+/)
    .filter((url) => url.startsWith("https://"));
  try {
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) values.image_url = await uploadImage(photo);
    for (const file of form.getAll("extra_photos")) {
      if (file instanceof File && file.size > 0) links.push(await uploadImage(file));
    }
    values.images = links.slice(0, 8);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "No se pudo subir la foto" };
  }

  const supabase = db();
  const { error } = id
    ? await supabase.from("products").update(values).eq("id", id)
    : await supabase.from("products").insert(values);
  if (error) {
    if (error.code === "23505") {
      return { error: "Ya existe un producto con esa dirección (slug) o con ese código del proveedor" };
    }
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/admin/productos");
}

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export type ImportResult = { saved: number; failed: string[] } | null;

// Dirección donde quedan las fotos guardadas en la tienda.
function storageUrl(): string {
  return db().storage.from("productos").getPublicUrl("").data.publicUrl;
}

// Descarga una foto de otra página y la guarda en la tienda; devuelve su nueva dirección.
async function copyPhoto(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  const type = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
  if (!res.ok || !PHOTO_TYPES[type]) throw new Error("No es una foto");
  const body = await res.arrayBuffer();
  if (body.byteLength > 6 * 1024 * 1024) throw new Error("Foto muy pesada");
  const path = `${randomUUID()}.${PHOTO_TYPES[type]}`;
  const supabase = db();
  const upload = await supabase.storage.from("productos").upload(path, body, { contentType: type });
  if (upload.error) throw upload.error;
  return supabase.storage.from("productos").getPublicUrl(path).data.publicUrl;
}

// Copia a la tienda las fotos que se pusieron como enlace a otra página,
// para que no dependan de que esa página las siga teniendo.
export async function importExternalPhotos(): Promise<ImportResult> {
  await requireAdmin();
  const ours = storageUrl();
  // La imagen de Terqui "aún no tiene foto" es de la tienda: no se copia (así las portadas la siguen reconociendo).
  const isExternal = (url: string | null): url is string =>
    !!url && url.startsWith("https://") && !url.startsWith(ours) && !url.includes(NO_PHOTO_IMAGE);
  const { data, error } = await db().from("products").select("id, name, image_url, images");
  if (error) throw error;

  let saved = 0;
  const failed: string[] = [];
  const pending = data.filter((p) => isExternal(p.image_url) || p.images.some(isExternal));
  for (const p of pending.slice(0, 15)) {
    let ok = true;
    const copy = async (url: string) => {
      if (!isExternal(url)) return url;
      try {
        const copied = await copyPhoto(url);
        saved++;
        return copied;
      } catch {
        ok = false;
        return url;
      }
    };
    const image_url = p.image_url ? await copy(p.image_url) : null;
    const images: string[] = [];
    for (const url of p.images as string[]) images.push(await copy(url));
    await db().from("products").update({ image_url, images }).eq("id", p.id);
    if (!ok) failed.push(p.name);
  }

  revalidatePath("/", "layout");
  return { saved, failed };
}

// Descarga un PDF de otra página (ficha técnica o manual) y lo guarda en la tienda.
async function copyDocument(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60000), headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error("No se pudo descargar");
  const body = await res.arrayBuffer();
  // Un PDF empieza con "%PDF" (algunas páginas responden con otro tipo de archivo).
  if (new TextDecoder().decode(body.slice(0, 4)) !== "%PDF") throw new Error("No es un PDF");
  if (body.byteLength > 45 * 1024 * 1024) throw new Error("PDF muy pesado");
  const path = `${randomUUID()}.pdf`;
  const supabase = db();
  const upload = await supabase.storage.from(DOCS_BUCKET).upload(path, body, { contentType: "application/pdf" });
  if (upload.error) throw upload.error;
  return supabase.storage.from(DOCS_BUCKET).getPublicUrl(path).data.publicUrl;
}

// Copia a la tienda los PDF (ficha técnica, manual) que se pusieron como enlace a otra página.
// La tienda solo muestra los documentos guardados en ella.
export async function importExternalDocuments(): Promise<ImportResult> {
  await requireAdmin();
  const { data, error } = await db().from("products").select("id, name, documents").not("documents", "is", null);
  if (error) throw error;

  let saved = 0;
  const failed: string[] = [];
  const pending = data.filter((p) => parseDocuments(p.documents).some((d) => !isStoredDocument(d.url)));
  for (const p of pending.slice(0, 5)) {
    let ok = true;
    const docs = [];
    for (const d of parseDocuments(p.documents)) {
      if (isStoredDocument(d.url)) {
        docs.push(d);
        continue;
      }
      try {
        docs.push({ ...d, url: await copyDocument(d.url) });
        saved++;
      } catch {
        ok = false;
        docs.push(d);
      }
    }
    await db().from("products").update({ documents: formatDocuments(docs) }).eq("id", p.id);
    if (!ok) failed.push(p.name);
  }

  revalidatePath("/", "layout");
  return { saved, failed };
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  const { data, error } = await db()
    .from("products")
    .delete()
    .eq("id", id)
    .select("image_url, images")
    .maybeSingle();
  if (error) throw error;
  // Las fotos guardadas en la tienda se borran; los pedidos y movimientos guardan su propio detalle.
  const ours = storageUrl();
  const photos = [data?.image_url, ...(data?.images ?? [])]
    .filter((url): url is string => !!url && url.startsWith(ours))
    .map((url) => url.slice(ours.length));
  if (photos.length) await db().storage.from("productos").remove(photos);
  revalidatePath("/", "layout");
}

const MOVEMENT_CATEGORIES = {
  ingreso: Object.keys(INCOME_CATEGORIES),
  egreso: [...Object.keys(EXPENSE_CATEGORIES), ...Object.keys(OTHER_OUTFLOWS)],
};

export type MovementResult = { error: string } | { ok: true } | null;

const MAX_DOC_BYTES = 5 * 1024 * 1024;

function text(form: FormData, key: string, max = 120): string | null {
  return (
    String(form.get(key) ?? "")
      .trim()
      .slice(0, max) || null
  );
}

async function uploadDocument(file: File, date: string): Promise<string> {
  if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
    throw new Error("El documento debe ser una foto o un PDF");
  }
  if (file.size > MAX_DOC_BYTES) throw new Error("El archivo pesa más de 5 MB");
  const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1].replace(/\W/g, "");
  const path = `${date.slice(0, 7)}/${randomUUID()}.${ext || "jpg"}`;
  const { error } = await db()
    .storage.from("documentos")
    .upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

// Qué documentos acepta cada tipo de movimiento.
function allowedDocs(category: string): string[] {
  if (category === "venta_directa") return ["boleta", "factura"];
  if (category === "devolucion_cliente") return ["nota_credito"];
  if (category in EXPENSE_CATEGORIES || category === "compra_equipos") {
    return ["factura", "boleta", "otro"];
  }
  return [];
}

export async function addMovement(_prev: MovementResult, form: FormData): Promise<MovementResult> {
  await requireAdmin();
  const [kind, category] = String(form.get("category") ?? "").split(":");
  if (kind !== "ingreso" && kind !== "egreso") return { error: "Elige un tipo" };
  if (!MOVEMENT_CATEGORIES[kind].includes(category)) return { error: "Elige un tipo" };

  const amount = intOrNull(form.get("amount"));
  if (amount === null || amount <= 0) return { error: "El monto no es válido" };
  const date = String(form.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "La fecha no es válida" };

  const isSale = category === "venta_directa" || category === "devolucion_cliente";
  const docs = allowedDocs(category);
  const docType = String(form.get("doc_type") ?? "");
  if (docType ? !docs.includes(docType) : isSale) return { error: "Elige el documento" };
  const docNumber = docType ? text(form, "doc_number", 40) : null;
  const supplier = text(form, "supplier");
  if ((docType === "factura" || docType === "nota_credito") && !docNumber) {
    return { error: "Anota el número del documento" };
  }
  if (docType === "factura" && !isSale && !supplier) {
    return { error: "Para una factura, anota el proveedor" };
  }

  // IVA tal como sale en el documento; si no viene, 19/119 del total.
  let vat: number | null = null;
  if (isSale || docType === "factura") {
    vat = intOrNull(form.get("vat")) ?? Math.round((amount * 19) / 119);
    if (vat < 0 || vat > amount) return { error: "El IVA no puede ser mayor que el total" };
  }

  // Venta fuera de la web de un equipo del catálogo: guarda su costo y baja el stock.
  let productId: string | null = null;
  let unitCost: number | null = null;
  if (category === "venta_directa") {
    productId = String(form.get("product_id") ?? "") || null;
    if (productId) {
      const { data: product } = await db()
        .from("products")
        .select("cost, stock")
        .eq("id", productId)
        .maybeSingle();
      if (!product) return { error: "El producto no existe" };
      if (product.stock < 1) return { error: "Ese producto no tiene stock" };
      unitCost = product.cost;
    } else {
      unitCost = intOrNull(form.get("unit_cost"));
    }
  }

  let attachment: string | null = null;
  const file = form.get("attachment");
  if (docType && file instanceof File && file.size > 0) {
    try {
      attachment = await uploadDocument(file, date);
    } catch (err) {
      return { error: err instanceof Error ? err.message : "No se pudo subir el documento" };
    }
  }

  const campaignId = String(form.get("campaign_id") ?? "") || null;
  // Solo para gastos: si es de la apertura o si lo pagó la tarjeta del papá. Las columnas se
  // mandan solo cuando van marcadas, así nada se cae si falta correr supabase/plan-del-mes.sql.
  const isExpense = category in EXPENSE_CATEGORIES;
  const extra: Record<string, unknown> = {};
  if (isExpense && form.get("apertura") === "1") extra.apertura = true;
  if (isExpense && form.get("paid_with") === DAD_CARD) extra.paid_with = DAD_CARD;
  const { error } = await db()
    .from("movements")
    .insert({
      ...extra,
      kind,
      category,
      amount,
      date,
      description: text(form, "description", 300) ?? "",
      campaign_id: category === "publicidad" ? campaignId : null,
      doc_type: docType || null,
      doc_number: docNumber,
      supplier,
      supplier_rut: docType ? text(form, "supplier_rut", 20) : null,
      vat,
      attachment,
      product_id: productId,
      unit_cost: unitCost,
    });
  if (error) {
    if (attachment) await db().storage.from("documentos").remove([attachment]);
    return { error: missingPlanColumns(error.message) ?? error.message };
  }
  if (productId) await changeStock(productId, -1);

  revalidatePath("/", "layout");
  return { ok: true };
}

function missingPlanColumns(message: string): string | null {
  return /apertura|paid_with/.test(message)
    ? "Falta correr supabase/plan-del-mes.sql en Supabase (columnas de apertura y tarjeta)."
    : null;
}

// Plan del mes: anotar al tiro un cobro de Google Ads en la tarjeta del papá o lo que se le devolvió.
export async function addDadCardMove(
  _prev: MovementResult,
  form: FormData,
): Promise<MovementResult> {
  await requireAdmin();
  const type = String(form.get("type") ?? "");
  if (type !== "cobro" && type !== "devolucion") return { error: "Elige qué anotar" };
  const amount = intOrNull(form.get("amount"));
  if (amount === null || amount <= 0) return { error: "Escribe el monto, solo números" };
  const date = String(form.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "La fecha no es válida" };
  const campaignId = String(form.get("campaign_id") ?? "") || null;
  const row =
    type === "cobro"
      ? {
          kind: "egreso",
          category: "publicidad",
          paid_with: DAD_CARD,
          doc_type: "otro",
          campaign_id: campaignId,
          description: text(form, "description", 300) ?? "Cobro de Google Ads en la tarjeta de mi papá",
        }
      : {
          kind: "egreso",
          category: "devolucion_tarjeta",
          description: text(form, "description", 300) ?? "Le devolví lo de la tarjeta a mi papá",
        };
  const { error } = await db()
    .from("movements")
    .insert({ ...row, amount, date });
  if (error) return { error: missingPlanColumns(error.message) ?? error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

// Marca o desmarca un gasto como de apertura (desde la Caja).
export async function setApertura(id: string, on: boolean) {
  await requireAdmin();
  const { error } = await db().from("movements").update({ apertura: on }).eq("id", id);
  if (error) throw new Error(missingPlanColumns(error.message) ?? error.message);
  revalidatePath("/", "layout");
}

async function changeStock(productId: string, delta: number) {
  const { data } = await db().from("products").select("stock").eq("id", productId).maybeSingle();
  if (!data) return;
  await db()
    .from("products")
    .update({ stock: Math.max(data.stock + delta, 0) })
    .eq("id", productId);
}

export async function deleteMovement(id: string) {
  await requireAdmin();
  // Si la venta está unida a un pedido manual, el pedido sigue vendido: el equipo NO vuelve al
  // stock y, sin el movimiento, el pedido pasa a sumar solo en la Caja (no se pierde la venta).
  const { data: linked } = await db().from("orders").select("id").eq("movement_id", id).limit(1);
  const fromOrder = (linked ?? []).length > 0;
  const { data, error } = await db()
    .from("movements")
    .delete()
    .eq("id", id)
    .select("attachment, category, product_id")
    .maybeSingle();
  if (error) throw error;
  if (data?.attachment) await db().storage.from("documentos").remove([data.attachment]);
  // Si se borra una venta fuera de la web, el equipo vuelve al stock.
  if (data?.category === "venta_directa" && data.product_id && !fromOrder) await changeStock(data.product_id, 1);
  revalidatePath("/", "layout");
}

export async function savePpmRate(_prev: SaveResult, form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const raw = String(form.get("ppm_rate") ?? "")
    .trim()
    .replace(",", ".");
  const supabase = db();
  if (raw === "") {
    const { error } = await supabase.from("settings").delete().eq("key", "ppm_rate");
    if (error) return { error: error.message };
  } else {
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate > 10) {
      return { error: "Escribe la tasa como porcentaje, por ejemplo 0,25" };
    }
    const { error } = await supabase
      .from("settings")
      .upsert({ key: "ppm_rate", value: String(rate), updated_at: new Date().toISOString() });
    if (error) return { error: error.message };
  }
  revalidatePath("/admin", "layout");
  return null;
}

export async function saveCampaign(_prev: SaveResult, form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Falta el nombre" };
  const channel = String(form.get("channel") ?? "otro");
  if (!(channel in CHANNEL_LABELS)) return { error: "Canal no válido" };

  const { error } = await db()
    .from("campaigns")
    .insert({
      name,
      channel,
      code: slugify(String(form.get("code") ?? "") || name),
      monthly_budget: intOrNull(form.get("monthly_budget")),
    });
  if (error) {
    if (error.code === "23505") return { error: "Ya existe una campaña con ese código" };
    return { error: error.message };
  }
  revalidatePath("/admin", "layout");
  return null;
}

export async function toggleCampaign(id: string, active: boolean) {
  await requireAdmin();
  const { error } = await db().from("campaigns").update({ active }).eq("id", id);
  if (error) throw error;
  revalidatePath("/admin", "layout");
}

// Abre o cierra las compras de la tienda (los visitantes siguen viendo equipos y precios).
export async function setStoreOpen(open: boolean) {
  await requireAdmin();
  const { error } = await db()
    .from("settings")
    .upsert({ key: "store_open", value: String(open), updated_at: new Date().toISOString() });
  if (error) throw error;
  revalidatePath("/", "layout");
}

export async function updateQuoteStatus(id: string, form: FormData) {
  await requireAdmin();
  const status = String(form.get("status")) as QuoteStatus;
  if (!(status in QUOTE_STATUS_LABELS)) throw new Error("Estado no válido");
  const { error } = await db().from("quotes").update({ status }).eq("id", id);
  if (error) throw error;
  revalidatePath("/admin", "layout");
}

export async function saveExtraCost(_prev: SaveResult, form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Falta el nombre (por ejemplo, Caja con logo)" };
  const amount = intOrNull(form.get("amount")) ?? 0;
  const rawPercent = String(form.get("percent") ?? "")
    .trim()
    .replace("%", "")
    .replace(",", ".");
  const percent = rawPercent === "" ? 0 : Number(rawPercent);
  if (!Number.isFinite(percent) || percent < 0 || percent > 50) {
    return { error: "Escribe el porcentaje como número, por ejemplo 3,19" };
  }
  if (amount <= 0 && percent <= 0) return { error: "Escribe un monto o un porcentaje" };

  const { error } = await db()
    .from("extra_costs")
    .insert({
      name,
      category: String(form.get("category") ?? "") || null,
      amount,
      percent,
      note: String(form.get("note") ?? "").trim(),
    });
  if (error) return { error: error.message };
  revalidatePath("/admin", "layout");
  return null;
}

export async function toggleExtraCost(id: string, active: boolean) {
  await requireAdmin();
  const { error } = await db().from("extra_costs").update({ active }).eq("id", id);
  if (error) throw error;
  revalidatePath("/admin", "layout");
}

export async function deleteExtraCost(id: string) {
  await requireAdmin();
  const { error } = await db().from("extra_costs").delete().eq("id", id);
  if (error) throw error;
  revalidatePath("/admin", "layout");
}

// Código al azar fácil de dictar (sin 0/O ni 1/I), para que nadie lo adivine.
function randomCouponCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return `TERC-${Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join("")}`;
}

export type CouponResult = { error?: string; created?: { code: string; link: string; message: string } } | null;

export async function saveCoupon(_prev: CouponResult, form: FormData): Promise<CouponResult> {
  await requireAdmin();
  const supabase = db();
  const code = normalizeCode(form.get("code")) || randomCouponCode();
  if (!/^[A-Z0-9-]{3,30}$/.test(code)) {
    return { error: "El código va sin espacios ni tildes: solo letras, números y guiones (3 a 30)" };
  }
  const productId = String(form.get("product_id") ?? "");
  const { data: product } = await supabase
    .from("products")
    .select("price, name, slug, category")
    .eq("id", productId)
    .maybeSingle();
  if (!product) return { error: "Elige el equipo para el que es el cupón" };
  if (isEnergy(product)) {
    return { error: "Los productos de Energía se pagan por solicitud y no usan cupones: acuerda el monto con el cliente por WhatsApp." };
  }

  const kind = form.get("kind") === "amount" ? "amount" : "percent";
  const value = intOrNull(form.get("value"));
  if (!value || value <= 0) return { error: "Escribe cuánto descuenta" };
  if (kind === "percent" && value > 90) return { error: "El porcentaje va de 1 a 90" };
  if (kind === "amount" && value >= product.price) return { error: "El descuento no puede ser mayor que el precio" };
  const maxUses = intOrNull(form.get("max_uses")) ?? 1;
  if (maxUses < 1) return { error: "Se tiene que poder usar al menos una vez" };
  const expires = String(form.get("expires_on") ?? "");

  const { error } = await supabase.from("coupons").insert({
    code,
    product_id: productId,
    kind,
    value,
    max_uses: maxUses,
    expires_on: /^\d{4}-\d{2}-\d{2}$/.test(expires) ? expires : null,
    note: String(form.get("note") ?? "").trim().slice(0, 200),
  });
  if (error) {
    if (error.code === "23505") return { error: `Ya existe un cupón ${code}. Usa otro código.` };
    return { error: error.message };
  }
  revalidatePath("/admin/cupones");
  return { created: { code, link: couponLink(siteUrl(), product.slug, code), message: couponMessage(product.name) } };
}

// Cupón de envío gratis por 24 horas, uno por persona (por ejemplo, para quien manda la palabra
// secreta de un reel por DM). Un solo uso, cualquier equipo; el código es al azar y difícil de adivinar.
export async function createShippingCoupon(
  _prev: { code?: string; expiresAt?: string; error?: string } | null,
  form: FormData,
): Promise<{ code?: string; expiresAt?: string; error?: string }> {
  await requireAdmin();
  const supabase = db();
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const note = String(form.get("note") ?? "").trim().slice(0, 200);
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = `ENV-${Array.from({ length: 6 }, () => letters[randomInt(letters.length)]).join("")}`;
    const { error } = await supabase.from("coupons").insert({
      code,
      product_id: null,
      kind: "shipping",
      value: 1,
      max_uses: 1,
      expires_on: expiresAt.toLocaleDateString("en-CA", { timeZone: "America/Santiago" }),
      expires_at: expiresAt.toISOString(),
      note: note || "Envío gratis 24 h",
    });
    if (!error) {
      revalidatePath("/admin/cupones");
      return { code, expiresAt: expiresAt.toISOString() };
    }
    if (error.code !== "23505") {
      return {
        error: /expires_at|coupons_kind_check/.test(error.message)
          ? "Falta correr supabase/cupon-envio.sql en Supabase para crear cupones de envío gratis."
          : error.message,
      };
    }
  }
  return { error: "No se pudo crear el cupón. Intenta de nuevo." };
}

export async function toggleCoupon(code: string, active: boolean) {
  await requireAdmin();
  const { error } = await db().from("coupons").update({ active }).eq("code", code);
  if (error) throw error;
  revalidatePath("/admin/cupones");
}

export async function deleteCoupon(code: string) {
  await requireAdmin();
  const { error } = await db().from("coupons").delete().eq("code", code);
  if (error) throw error;
  revalidatePath("/admin/cupones");
}

// Fondo de envío: cuánto trae cada equipo para pagar su envío (envío gratis en la RM). 0 lo apaga.
export async function saveShippingFund(_prev: SaveResult, form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const raw = String(form.get("shipping_fund") ?? "").replace(/[$.\s]/g, "");
  const amount = raw === "" ? 0 : Number(raw);
  if (!Number.isInteger(amount) || amount < 0 || amount > 50_000) {
    return { error: "Escribe el monto en pesos, por ejemplo 7000 (o 0 para apagar el envío gratis)" };
  }
  const { error } = await db()
    .from("settings")
    .upsert({ key: "shipping_fund", value: String(amount), updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return null;
}

// Lo que realmente se le pagó al courier por un pedido (si fue distinto a lo que cotizó Shipit).
export async function saveShippingReal(id: string, form: FormData) {
  await requireAdmin();
  const raw = String(form.get("shipping_real") ?? "").replace(/[$.\s]/g, "");
  const amount = raw === "" ? null : Number(raw);
  if (amount !== null && (!Number.isInteger(amount) || amount < 0)) throw new Error("Monto no válido");
  const { error } = await db().from("orders").update({ shipping_real: amount }).eq("id", id);
  if (error) throw error;
  revalidatePath("/admin", "layout");
}

// Cambia solo el precio con IVA desde la tabla de precios. La tienda se actualiza al tiro.
export async function updatePrice(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const price = intOrNull(form.get("price"));
  if (!id || price === null || price <= 0) throw new Error("El precio no es válido");
  const { data, error } = await db().from("products").update({ price }).eq("id", id).select("sku").maybeSingle();
  if (error) throw error;
  revalidatePath("/", "layout");
  redirect(`/admin/precios?sku=${data?.sku ?? ""}&ok=1#sku-${data?.sku ?? ""}`);
}

// ───────────── Pedidos manuales (ventas por fuera de la web) ─────────────

function todayInChile(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
}

// Mediodía de ese día en Chile, para que la venta quede en el día y el mes correctos.
function chileNoon(date: string): string {
  return `${date}T12:00:00-03:00`;
}

// Cómo se entregó una venta anotada a mano (va donde los pedidos web guardan la zona de envío).
const MANUAL_DELIVERY = {
  despacho_rm: "Despacho TERC en la RM",
  courier: "Courier (Starken, Chilexpress, Blue…)",
  retiro: "Retiro coordinado por WhatsApp",
  mercadolibre: "Envío de Mercado Libre",
  otro: "Otra forma de entrega",
} as const;

const PAY_METHODS = ["Transferencia", "Efectivo", "Tarjeta", "Mercado Pago", "Mercado Libre", "Otro"];

// Anota la plata de un pedido manual en la Caja como "Venta fuera de la web" (con su boleta o
// factura) y la une al pedido, para que se cuente una sola vez. El stock lo descuenta el pedido.
async function recordManualSale(order: Order, date: string, docNumber?: string | null): Promise<string | null> {
  const document = order.customer.document === "Factura" ? "factura" : "boleta";
  const costs = order.items.map((i) => (i.unit_cost == null ? null : i.unit_cost * i.quantity));
  const unitCost = costs.some((c) => c === null) ? null : costs.reduce<number>((a, c) => a + (c ?? 0), 0);
  const channel = ORDER_CHANNELS[order.channel as keyof typeof ORDER_CHANNELS]?.label ?? "fuera de la web";
  const items = order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ");
  const { data, error } = await db()
    .from("movements")
    .insert({
      kind: "ingreso",
      category: "venta_directa",
      amount: order.total,
      date,
      description: `Pedido #${order.id.slice(0, 8).toUpperCase()} (${channel}): ${items}`.slice(0, 300),
      doc_type: document,
      doc_number: docNumber ?? order.customer.doc_number ?? null,
      supplier: order.customer.business || order.customer.name || null,
      supplier_rut: order.customer.rut || null,
      vat: vatIn(order.total),
      // Con un solo equipo se guarda cuál fue (para el plan del mes); con varios, solo el costo total.
      product_id: order.items.length === 1 ? order.items[0].product_id : null,
      unit_cost: unitCost,
    })
    .select("id")
    .single();
  if (error) {
    // Si falla, el pedido igual suma solo en la Caja (como un pedido web): no se pierde ni se duplica.
    console.error("No se pudo anotar el pedido manual en la Caja", error);
    return null;
  }
  await db().from("orders").update({ movement_id: data.id }).eq("id", order.id);
  return data.id as string;
}

export type ManualOrderResult = { error: string } | null;

export async function createManualOrder(_prev: ManualOrderResult, form: FormData): Promise<ManualOrderResult> {
  await requireAdmin();
  const supabase = db();

  const channel = String(form.get("channel") ?? "");
  if (!(channel in ORDER_CHANNELS)) return { error: "Elige por dónde llegó la venta" };
  const date = String(form.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayInChile()) return { error: "La fecha de la venta no es válida" };
  const status = String(form.get("status") ?? "") as OrderStatus;
  if (!["pending", "paid", "shipped", "delivered"].includes(status)) return { error: "Elige en qué va el pedido" };
  const sold = status !== "pending";

  // Cliente: solo el nombre es obligatorio (por WhatsApp a veces no hay correo ni dirección).
  const customer: Record<string, string> = {};
  const name = text(form, "name", 120);
  if (!name) return { error: "Falta el nombre del cliente" };
  customer.name = name;
  const phoneRaw = text(form, "phone", 40);
  if (phoneRaw) {
    const phone = normalizePhone(phoneRaw);
    if (!phone) return { error: "El celular debe tener 9 dígitos (ej. 9 1234 5678)" };
    customer.phone = phone;
  }
  const email = text(form, "email", 160)?.toLowerCase();
  if (email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "El correo no es válido" };
    customer.email = email;
  }
  const document = String(form.get("document") ?? "Boleta") === "Factura" ? "Factura" : "Boleta";
  customer.document = document;
  const rutRaw = text(form, "rut", 20);
  if (rutRaw) {
    const rut = normalizeRut(rutRaw);
    if (!rut) return { error: "El RUT no es válido" };
    customer.rut = rut;
  }
  const business = text(form, "business", 120);
  if (business) customer.business = business;
  if (document === "Factura" && (!customer.rut || !business)) {
    return { error: "Para factura, anota el RUT y la razón social de la empresa" };
  }
  const docNumber = text(form, "doc_number", 40);
  if (docNumber) customer.doc_number = docNumber;
  for (const key of ["region", "comuna", "address", "note"] as const) {
    const value = text(form, key, key === "note" ? 500 : 160);
    if (value) customer[key] = value;
  }
  const pay = String(form.get("pay_method") ?? "");
  if (PAY_METHODS.includes(pay)) customer.pay_method = pay;
  const delivery = String(form.get("delivery") ?? "") as keyof typeof MANUAL_DELIVERY;
  if (!(delivery in MANUAL_DELIVERY)) return { error: "Elige cómo se entrega" };
  const courier = text(form, "courier", 60);
  if (courier) customer.courier = courier;

  // Productos del catálogo, con el precio real al que se vendió.
  const ids = form.getAll("product_id").map(String);
  const quantities = form.getAll("quantity").map((q) => Math.floor(Number(q)));
  const prices = form.getAll("unit_price").map((p) => intOrNull(p));
  const lines = ids
    .map((id, i) => ({ id, quantity: quantities[i], price: prices[i] }))
    .filter((l) => l.id);
  if (lines.length === 0) return { error: "Agrega al menos un producto" };
  if (new Set(lines.map((l) => l.id)).size !== lines.length) return { error: "Hay un producto repetido: súmalo en la cantidad" };
  for (const l of lines) {
    if (!Number.isFinite(l.quantity) || l.quantity < 1 || l.quantity > 999) return { error: "Revisa las cantidades" };
    if (l.price === null || l.price < 0) return { error: "Revisa los precios (solo números)" };
  }
  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, name, cost, stock, warranty_months, category")
    .in("id", lines.map((l) => l.id));
  if (productsError) return { error: productsError.message };
  const byId = new Map((products ?? []).map((p) => [p.id as string, p]));

  // ¿La plata ya estaba en la Caja? Entonces se une a esa venta y el stock ya se descontó ahí.
  const cash = String(form.get("cash") ?? "nueva");
  let linkedMovement: string | null = null;
  if (sold && cash !== "nueva") {
    const { data: move } = await supabase.from("movements").select("id, category").eq("id", cash).maybeSingle();
    if (!move || move.category !== "venta_directa") return { error: "Esa venta de la Caja no existe" };
    const { data: taken } = await supabase.from("orders").select("id").eq("movement_id", cash).limit(1);
    if ((taken ?? []).length > 0) return { error: "Esa venta de la Caja ya está unida a otro pedido" };
    linkedMovement = move.id as string;
  }

  const items: Order["items"] = [];
  for (const l of lines) {
    const p = byId.get(l.id);
    if (!p) return { error: "Un producto ya no existe" };
    if (sold && !linkedMovement && p.stock < l.quantity) {
      return { error: `No queda stock de ${p.name} (hay ${p.stock}). Súbelo en Productos o elige "ya está en la Caja".` };
    }
    items.push({
      product_id: p.id,
      name: p.name,
      unit_price: l.price!,
      unit_cost: p.cost,
      quantity: l.quantity,
      warranty_months: p.warranty_months,
      ...(isEnergy(p) ? { energy: true } : {}),
    });
  }
  const shippingCost = intOrNull(form.get("shipping_cost")) ?? 0;
  if (shippingCost < 0) return { error: "El envío cobrado no es válido" };
  const subtotal = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  const total = subtotal + shippingCost;
  if (total <= 0) return { error: "El total tiene que ser mayor que cero" };
  const tracking = text(form, "tracking_code", 80);
  const emailsOff = form.get("emails") !== "si";
  const saleAt = chileNoon(date);

  const { data: created, error: insertError } = await supabase
    .from("orders")
    .insert({
      status: "pending",
      channel,
      emails_off: emailsOff,
      customer,
      items,
      shipping_zone: MANUAL_DELIVERY[delivery],
      shipping_cost: shippingCost,
      subtotal,
      total,
      tracking_code: tracking,
      created_at: saleAt,
    })
    .select("*")
    .single();
  if (insertError) {
    return /channel|emails_off|movement_id/.test(insertError.message)
      ? { error: "Falta correr supabase/pedidos-manuales.sql en Supabase (una sola vez)." }
      : { error: insertError.message };
  }
  const order = created as Order;

  if (sold) {
    if (linkedMovement) {
      const { error } = await supabase
        .from("orders")
        .update({ status: "paid", payment_id: "manual", paid_at: saleAt, movement_id: linkedMovement })
        .eq("id", order.id);
      if (error) return { error: error.message };
    } else {
      // Descuenta el stock una sola vez (igual que al marcar Pagado un pedido web).
      const { error } = await supabase.rpc("mark_order_paid", { p_order_id: order.id, p_payment_id: "manual" });
      if (error) return { error: error.message };
      await recordManualSale(order, date, docNumber);
    }
    const { error } = await supabase.from("orders").update({ status, paid_at: saleAt }).eq("id", order.id);
    if (error) return { error: error.message };
    if (status === "delivered") {
      await supabase.from("orders").update({ delivered_at: saleAt }).eq("id", order.id);
    }
  }

  // Sin correos: también se marcan como "revisados" los de seguimiento (día 10 y día 30).
  if (emailsOff) {
    const now = new Date().toISOString();
    await supabase.from("orders").update({ care_email_at: now, referral_email_at: now }).eq("id", order.id);
  } else if (customer.email) {
    const kind: EmailKind | null =
      status === "paid" ? "paid" : status === "shipped" && tracking ? "shipped" : status === "delivered" ? "delivered" : null;
    if (kind) after(() => sendOrderEmailOnce(order.id, kind));
  }

  revalidatePath("/", "layout");
  redirect(`/admin/pedidos/${order.id}?nuevo=1`);
}
