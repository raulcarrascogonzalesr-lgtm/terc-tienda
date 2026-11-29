"use client";

import { useState } from "react";

// Link de precio especial listo para mandar: copiar o abrir WhatsApp con el mensaje armado.
export function ShareLink({ link, message, compact = false }: { link: string; message: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const text = `${message}\n${link}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copia el link:", link);
    }
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "text-xs" : "text-sm"}`}>
      <button
        type="button"
        onClick={copy}
        className="rounded-full bg-[#7c3aed] px-3 py-1.5 font-semibold text-white hover:brightness-110"
      >
        {copied ? "¡Copiado! ✓" : "🔗 Copiar link"}
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener"
        className="rounded-full bg-[#16a34a] px-3 py-1.5 font-semibold text-white hover:brightness-110"
      >
        💬 Mandar por WhatsApp
      </a>
    </div>
  );
}
