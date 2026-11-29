// Link de precio especial (Raúl, 29-11-2026): en vez de dictarle un código al cliente, el panel
// arma un link a la ficha del equipo con ?cupon=CODIGO. La ficha guarda el código en el
// navegador y el carrito lo aplica solo. Se borra cuando la compra termina.
// Solo se usa en el navegador (localStorage); todo se revisa igual en el servidor al pagar.

const KEY = "terc-cupon-link";

export type AppliedCoupon = {
  code: string;
  productId: string | null;
  productName: string | null;
  discount: number;
  freeShipping?: boolean;
};

export function couponLink(siteUrl: string, slug: string, code: string): string {
  return `${siteUrl.replace(/\/$/, "")}/producto/${slug}?cupon=${encodeURIComponent(code)}`;
}

export function savePendingCoupon(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {}
}

export function readPendingCoupon(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearPendingCoupon() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

// Pregunta a la tienda si el código sirve para estos productos.
export async function checkCouponCode(
  code: string,
  productIds: string[],
  email?: string,
): Promise<{ ok: true; coupon: AppliedCoupon } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/cupon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, productIds, email }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error ?? "No se pudo revisar el cupón" };
    return { ok: true, coupon: data as AppliedCoupon };
  } catch {
    return { ok: false, error: "No se pudo revisar el cupón" };
  }
}
