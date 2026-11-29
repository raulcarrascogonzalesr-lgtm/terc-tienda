"use client";

import { useEffect } from "react";
import { useCart } from "@/components/CartProvider";
import { clearPendingCoupon } from "@/lib/coupon-link";

export function ClearCartOnSuccess() {
  const { clear } = useCart();
  useEffect(() => {
    clear();
    clearPendingCoupon();
  }, [clear]);
  return null;
}
