import { CONTACT_ENABLED } from "@/lib/features";
import { typography } from "@/components/typography";
import logo from "@/resources/liberty.png";
import Link from "next/link";
import Image from "next/image";
import MobileMenu from "@/components/MobileMenu";

export default function Header({ active = "/", actions }: { active?: "/" | "/historias" | "/contacto" | "/admin"; actions?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
      <div className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-2">
        <Link href="/" className="flex items-center gap-gutter-sm md:gap-gutter-md group min-w-0">
          <Image
            src={logo}
            alt=""
            width={40}
            height={40}
            className="w-10 h-10 md:w-11 md:h-11 rounded-full object-cover shrink-0"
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
        <MobileMenu />

        <nav aria-label="Navegación principal" className="hidden md:flex order-last flex w-full flex-wrap items-center justify-center gap-gutter-xs md:order-none md:ml-auto md:w-auto lg:gap-gutter-md">
          {[
            ["/", "Inicio"],
            ["/historias", "Historias"],
            ...(CONTACT_ENABLED ? [["/contacto", "Contacto"]] : []),
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              className={`px-gutter-sm lg:px-gutter-md py-gutter-sm rounded-full font-body text-label-lg transition-colors duration-state-change ease-state-change whitespace-nowrap ${active === href
                ? "bg-primary text-on-primary hover:bg-primary-container"
                : "text-on-surface-variant hover:bg-surface-container-low hover:text-primary"}`}
              aria-current={active === href ? "page" : undefined}
              {...typography("label-lg")}
            >
              {label}
            </Link>
          ))}
        </nav>
        {actions || (active !== "/admin" && (
          <a href="/admin" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 py-2 text-label-lg text-on-primary hover:bg-primary-container">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="7" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            Acceder
          </a>
        ))}
      </div>
    </header>
  );
}
