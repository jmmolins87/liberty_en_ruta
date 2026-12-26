import { CookieSettings } from "@/components/CookiePreferences";
import { typography } from "@/components/typography";
import logo from "@/resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png";
import Image from "next/image";

export default function Footer() {
  return (
    <footer className="bg-surface-container-lowest border-t border-outline-variant">
      <div data-reveal className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin pt-gutter-xl pb-gutter-md flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <Image
            src={logo}
            alt=""
            width={36}
            height={36}
            className="w-9 h-9 rounded-full object-contain bg-surface-container border border-outline-variant"
          />
          <p className="font-body text-body-md text-on-surface-variant" {...typography("body-md")}>
            Liberty en ruta · Historias en autocaravana
          </p>
        </div>
        <div className="flex items-center gap-gutter-md">
          <a tabIndex={0} href="https://www.instagram.com/liberty_en_ruta/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center px-2 font-mono text-mono-sm text-primary hover:underline" {...typography("mono-sm")}>
            @Liberty_en_ruta<span className="sr-only"> en Instagram (abre en otra pestaña)</span>
          </a>
        </div>
      </div>
      <div data-reveal="fade" className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-x-5 border-t border-outline-variant px-gutter-md py-3 text-label-lg text-primary">
        <a tabIndex={0} className="inline-flex min-h-11 items-center hover:underline" href="/aviso-legal">Aviso legal</a>
        <a tabIndex={0} className="inline-flex min-h-11 items-center hover:underline" href="/privacidad">Política de privacidad</a>
        <a tabIndex={0} className="inline-flex min-h-11 items-center hover:underline" href="/cookies">Política de cookies</a>
        <CookieSettings />
      </div>
    </footer>
  );
}
