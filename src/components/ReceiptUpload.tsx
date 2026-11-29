"use client";

import { useRef, useState } from "react";
import { StoreIcon } from "@/components/icons";

// Botón para que el cliente suba el comprobante de su transferencia (foto o PDF).
export function ReceiptUpload({ orderId }: { orderId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send(file: File) {
    setState("sending");
    setError(null);
    const body = new FormData();
    body.set("id", orderId);
    body.set("file", file);
    try {
      const res = await fetch("/api/comprobante", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "No se pudo subir");
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir");
      setState("idle");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  if (state === "done") {
    return (
      <div className="rounded-2xl bg-mint-50 px-5 py-4 text-left ring-1 ring-pine-700/20">
        <p className="flex items-center gap-2 font-bold text-pine-700">
          <StoreIcon name="check" className="h-5 w-5" /> ¡Recibimos tu comprobante!
        </p>
        <p className="mt-1 text-sm text-muted">
          Apenas veamos la transferencia en el banco te confirmamos por correo y preparamos tu pedido.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) send(file);
        }}
      />
      <button
        type="button"
        disabled={state === "sending"}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-2 rounded-full bg-pine px-5 py-3 text-sm font-bold text-white hover:bg-cta disabled:opacity-60"
      >
        <StoreIcon name="check" className="h-4 w-4" />
        {state === "sending" ? "Subiendo…" : "Ya transferí: subir comprobante"}
      </button>
      <p className="text-xs text-muted">Foto o PDF, hasta 8 MB.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
