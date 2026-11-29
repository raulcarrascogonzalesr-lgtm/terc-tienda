"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RECIPES, TOPICS, type Topic } from "./recetas";

// Quita tildes y mayúsculas para que "envio" encuentre "envío".
function plain(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function Guia() {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return RECIPES.filter((r) => {
      if (topic && r.topic !== topic) return false;
      const hay = plain(`${r.title} ${r.keywords} ${r.steps.join(" ")}`);
      return words.every((w) => hay.includes(w));
    });
  }, [query, topic]);

  return (
    <div className="space-y-5">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Escribe qué quieres hacer: descuento, despachar, ocultar, gasto…"
        className="input text-base py-3"
        aria-label="Buscar en la guía"
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTopic(null)}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            topic === null ? "bg-[#0a2a2a] text-white" : "bg-[#f1f0ec] text-[#3b4442] hover:bg-[#e4e2dc]"
          }`}
        >
          Todo ({RECIPES.length})
        </button>
        {(Object.keys(TOPICS) as Topic[]).map((key) => {
          const t = TOPICS[key];
          const active = topic === key;
          const count = RECIPES.filter((r) => r.topic === key).length;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTopic(active ? null : key)}
              style={active ? { background: t.color, color: "#fff" } : { background: t.soft, color: t.color }}
              className="rounded-full px-4 py-2 text-sm font-semibold transition hover:brightness-95"
            >
              {t.emoji} {t.label} ({count})
            </button>
          );
        })}
      </div>

      {shown.length === 0 && (
        <p className="rounded-xl border border-dashed border-[#d6d3ca] p-6 text-center text-sm text-[#6b716f]">
          No encontré nada con esas palabras. Prueba con otra, por ejemplo &quot;precio&quot; o &quot;pedido&quot;.
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-2 items-start">
        {shown.map((r) => {
          const t = TOPICS[r.topic];
          const isOpen = open === r.id || (shown.length === 1);
          return (
            <section
              key={r.id}
              id={r.id}
              className="overflow-hidden rounded-xl border bg-white"
              style={{ borderColor: isOpen ? t.color : "#e4e2dc", borderLeftWidth: 6, borderLeftColor: t.color }}
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : r.id)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 p-4 text-left"
              >
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
                  style={{ background: t.soft }}
                >
                  {t.emoji}
                </span>
                <span className="flex-1 font-semibold text-[#0a2a2a]">{r.title}</span>
                <span
                  aria-hidden
                  className={`text-xl text-[#6b716f] transition-transform ${isOpen ? "rotate-45" : ""}`}
                >
                  +
                </span>
              </button>

              {isOpen && (
                <div className="space-y-4 px-4 pb-5">
                  <ol className="space-y-2.5">
                    {r.steps.map((step, i) => (
                      <li key={i} className="flex gap-3 text-sm text-[#3b4442]">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ background: t.color }}
                        >
                          {i + 1}
                        </span>
                        <span className="pt-0.5">{step}</span>
                      </li>
                    ))}
                  </ol>
                  {r.tip && (
                    <p className="rounded-lg bg-[#ecfdf5] px-3 py-2 text-sm text-[#065f46]">
                      <strong>💡 Dato:</strong> {r.tip}
                    </p>
                  )}
                  {r.warn && (
                    <p className="rounded-lg bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]">
                      <strong>⚠️ Ojo:</strong> {r.warn}
                    </p>
                  )}
                  {r.link && (
                    <Link
                      href={r.link.href}
                      className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
                      style={{ background: t.color }}
                    >
                      {r.link.label} →
                    </Link>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
