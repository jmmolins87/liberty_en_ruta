import { typography } from "@/components/typography";
import logo from "@/resources/stitch_visual_storytelling_landing_page/captura_de_pantalla_2026_12_17_a_las_20_dd1d0e.png/screen.png";
import Link from "next/link";
import Image from "next/image";

export default function Footer() {
  return (
    <footer className="bg-surface-container-lowest border-t border-outline-variant">
      <div className="max-w-[1200px] mx-auto px-gutter-md md:px-page-margin py-gutter-xl flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <Image
            src={logo}
            alt=""
            width={36}
            height={36}
            className="w-9 h-9 rounded-full object-cover border border-outline-variant"
          />
          <p className="font-body text-body-md text-on-surface-variant" {...typography("body-md")}>
            Liberty en ruta · Historias en autocaravana
          </p>
        </div>
        <div className="flex items-center gap-gutter-md">
          <Link className="text-label-lg text-on-surface-variant hover:underline" prefetch={false} href="/admin">Acceso privado</Link>
          <a href="https://www.instagram.com/liberty_en_ruta/" rel="noreferrer" className="font-mono text-mono-sm text-primary hover:underline" {...typography("mono-sm")}>
            @Liberty_en_ruta
          </a>
        </div>
      </div>
    </footer>
  );
}
