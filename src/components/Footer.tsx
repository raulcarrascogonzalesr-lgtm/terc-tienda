import Link from "next/link";
import { energyHref } from "@/lib/energy";
import { SITE, whatsappLink } from "@/lib/site";
import { warrantyLabel } from "@/lib/warranty";
import { StoreIcon, WhatsAppIcon } from "./icons";
import { Logo } from "./Logo";
import { ThemeSwitch } from "./ThemeToggle";
import { TrustStrip } from "./TrustBadges";

export function Footer({
  categories,
  energyCategories = [],
}: {
  categories: string[];
  energyCategories?: { name: string; short: string }[];
}) {
  const whatsapp = whatsappLink("Hola, tengo una consulta sobre TERC");
  return (
    <footer className="bg-pine text-white/75">
      <TrustStrip />
      <div data-reveal className="shell py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4 lg:col-span-2">
          <Logo variant="light" className="h-16 w-auto" />
          <p className="max-w-sm text-sm leading-relaxed">
            Tecnología y Equipos Reacondicionados Chile: revisados uno por uno, con {warrantyLabel(SITE.warrantyMonths)} de garantía y
            soporte por WhatsApp después de la compra. {SITE.slogan}.
          </p>
          <p className="flex items-start gap-2 text-xs text-white/60">
            <StoreIcon name="clock" className="mt-0.5 h-4 w-4 text-gold" />
            <span>
              {SITE.support.name}: {SITE.support.hours.toLowerCase()}.
            </span>
          </p>
        </div>
        {(categories.length > 0 || energyCategories.length > 0) && (
          <div>
            {categories.length > 0 && (
              <>
                <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Equipos</h2>
                <ul className="mt-4 space-y-2 text-sm">
                  {categories.map((c) => (
                    <li key={c}>
                      <Link href={`/?categoria=${encodeURIComponent(c)}#equipos`} className="hover:text-white">
                        {c}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {energyCategories.length > 0 && (
              <>
                <h2 className={`text-xs font-semibold uppercase tracking-[0.18em] text-gold ${categories.length ? "mt-8" : ""}`}>
                  Energía
                </h2>
                <ul className="mt-4 space-y-2 text-sm">
                  {energyCategories.map((c) => (
                    <li key={c.name}>
                      <Link href={energyHref(c)} className="hover:text-white">
                        {c.name}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href="/energia#como-comprar" className="hover:text-white">
                      Cómo comprar Energía
                    </Link>
                  </li>
                </ul>
              </>
            )}
          </div>
        )}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Contacto</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {whatsapp && (
              <li>
                <a href={whatsapp} target="_blank" rel="noopener" className="flex items-center gap-2 hover:text-white">
                  <WhatsAppIcon className="w-4 h-4" /> WhatsApp y soporte
                </a>
              </li>
            )}
            <li>
              <Link href="/por-que-terc" className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="leaf" className="w-4 h-4" /> Por qué TERC
              </Link>
            </li>
            <li>
              <Link href="/empresas" className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="checklist" className="w-4 h-4" /> Empresas y cotizaciones
              </Link>
            </li>
            <li>
              <a href={`mailto:${SITE.email}`} className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="mail" className="w-4 h-4" /> {SITE.email}
              </a>
            </li>
            <li>
              <Link href="/seguimiento" className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="truck" className="w-4 h-4" /> Sigue tu pedido
              </Link>
            </li>
            <li>
              <Link href="/garantia-y-devoluciones" className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="receipt" className="w-4 h-4" /> Garantía y devoluciones
              </Link>
            </li>
            <li>
              <Link href="/terminos" className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="checklist" className="w-4 h-4" /> Términos y condiciones
              </Link>
            </li>
            <li>
              <Link href="/privacidad" className="flex items-center gap-2 hover:text-white">
                <StoreIcon name="shield" className="w-4 h-4" /> Privacidad y cookies
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="shell py-5 text-xs text-white/55 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <ThemeSwitch />
          <p>
            TERC es una marca de {SITE.company}
            {SITE.rut ? `, RUT ${SITE.rut}` : ""}
            {SITE.address ? `, ${SITE.address}` : ""}. Tus boletas y facturas salen a nombre de Wiremax.
            {SITE.whatsapp ? ` Teléfono +${SITE.whatsapp.replace(/^56(9)(\d{4})(\d{4})$/, "56 $1 $2 $3")}.` : ""}
          </p>
          <p>© {new Date().getFullYear()} TERC · Tecnología y Equipos Reacondicionados Chile</p>
        </div>
      </div>
    </footer>
  );
}
