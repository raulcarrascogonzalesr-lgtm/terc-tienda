"use client";

import { useEffect, useState } from "react";
import { checkCouponCode, clearPendingCoupon, readPendingCoupon, savePendingCoupon } from "@/lib/coupon-link";
import { formatCLP } from "@/lib/format";

// Aviso en la ficha cuando el cliente llega con un link de precio especial (?cupon=CODIGO).
// Guarda el código para que el carrito lo aplique solo.
export function CouponFromLink({ productId, price }: { productId: string; price: number }) {
  const [state, setState] = useState<{ code: string; discount: number } | { error: string } | null>(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("cupon")?.trim().toUpperCase();
    const code = fromUrl || readPendingCoupon();
    if (!code) return;
    checkCouponCode(code, [productId]).then((result) => {
      if (result.ok && result.coupon.productId === productId) {
        savePendingCoupon(code);
        setState({ code, discount: result.coupon.discount });
      } else if (fromUrl) {
        // Solo se avisa del error si el cliente llegó con el link; un código guardado de otro equipo no molesta.
        clearPendingCoupon();
        setState({ error: result.ok ? "Este link es para otro equipo." : result.error });
      }
    });
  }, [productId]);

  if (!state) return null;
  if ("error" in state) {
    return (
      <p className="mb-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
        Tu link de precio especial ya no sirve: {state.error} Escríbenos por WhatsApp y lo vemos.
      </p>
    );
  }
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-mint-50 px-4 py-3 text-sm text-pine-700 ring-1 ring-pine-700/20">
      <span className="text-xl" aria-hidden>
        🎁
      </span>
      <p className="flex-1 min-w-[12rem]">
        <strong>Tienes un precio especial:</strong> {formatCLP(state.discount)} menos. Pagas{" "}
        <strong>{formatCLP(price - state.discount)}</strong> por transferencia. Se aplica solo en el carrito.
      </p>
    </div>
  );
}
