import type { SupabaseClient } from "@supabase/supabase-js";

// Comprobantes de transferencia que sube el cliente (Raúl, 29-11-2026). Van a una carpeta
// PRIVADA de Supabase, una subcarpeta por pedido: comprobantes/<id del pedido>/<archivo>.
// Solo el panel los ve, con links que vencen en una hora. No necesita columnas nuevas.

export const RECEIPTS_BUCKET = "comprobantes";
export const RECEIPT_MAX_BYTES = 8 * 1024 * 1024;
export const RECEIPT_MAX_FILES = 3;
export const RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};

export type Receipt = { name: string; url: string; isPdf: boolean; uploadedAt: string | null };

// La primera vez crea la carpeta privada (si ya existe, Supabase responde error y no pasa nada).
export async function ensureReceiptsBucket(supabase: SupabaseClient) {
  await supabase.storage.createBucket(RECEIPTS_BUCKET, {
    public: false,
    fileSizeLimit: RECEIPT_MAX_BYTES,
    allowedMimeTypes: Object.keys(RECEIPT_TYPES),
  });
}

export async function countReceipts(supabase: SupabaseClient, orderId: string): Promise<number> {
  const { data } = await supabase.storage.from(RECEIPTS_BUCKET).list(orderId, { limit: 20 });
  return (data ?? []).filter((f) => f.name && !f.name.startsWith(".")).length;
}

export async function listReceipts(supabase: SupabaseClient, orderId: string): Promise<Receipt[]> {
  const { data } = await supabase.storage.from(RECEIPTS_BUCKET).list(orderId, {
    limit: 20,
    sortBy: { column: "created_at", order: "asc" },
  });
  const files = (data ?? []).filter((f) => f.name && !f.name.startsWith("."));
  if (!files.length) return [];
  const { data: signed } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrls(files.map((f) => `${orderId}/${f.name}`), 60 * 60);
  return files.map((f, i) => ({
    name: f.name,
    url: signed?.[i]?.signedUrl ?? "",
    isPdf: f.name.endsWith(".pdf"),
    uploadedAt: f.created_at ?? null,
  }));
}

// Ids de los pedidos que tienen al menos un comprobante (para marcarlos en la lista de pedidos).
export async function ordersWithReceipts(supabase: SupabaseClient): Promise<Set<string>> {
  const { data } = await supabase.storage.from(RECEIPTS_BUCKET).list("", { limit: 1000 });
  return new Set((data ?? []).map((f) => f.name).filter(Boolean));
}
