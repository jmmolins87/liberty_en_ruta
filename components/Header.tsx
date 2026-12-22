import { CONTACT_ENABLED } from "@/lib/features";
import { typography } from "@/components/typography";
import logo from "@/resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png";
import Link from "next/link";
import Image from "next/image";

export default function Header({ active = "/" }: { active?: "/" | "/historias" | "/contacto" | "/admin" }) {
  return (
    <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
      <div className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <Link href="/" className="flex items-center gap-gutter-sm md:gap-gutter-md group min-w-0">
          <Image
            src={logo}
            alt=""
            width={40}
            height={40}
            className="w-10 h-10 md:w-11 md:h-11 rounded-full object-cover border border-outline-variant shrink-0"
          />
          <div className="flex flex-col min-w-0">
            <span
              className="font-headline text-title-md md:text-title-lg text-on-surface group-hover:text-primary transition-colors duration-state-change ease-state-change"
              {...typography("title-lg")}
            >
              Liberty en ruta
            </span>
            <span
              className="hidden sm:block font-mono text-mono-sm text-on-surface-variant"
              {...typography("mono-sm")}
            >
              @Liberty_en_ruta
            </span>
          </div>
        </Link>

        <nav aria-label="Navegación principal" className="flex items-center gap-gutter-xs md:gap-gutter-md shrink-0">
          {[
            ["/", "Inicio"],
            ["/historias", "Historias"],
            ...(CONTACT_ENABLED ? [["/contacto", "Contacto"]] : []),
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              className={`px-gutter-sm md:px-gutter-md py-gutter-xs md:py-gutter-sm rounded-full font-body text-label-lg transition-colors duration-state-change ease-state-change whitespace-nowrap ${active === href
                ? "bg-primary text-on-primary hover:bg-primary-container"
                : "text-on-surface-variant hover:bg-surface-container-low hover:text-primary"}`}
              aria-current={active === href ? "page" : undefined}
              {...typography("label-lg")}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
