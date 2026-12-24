import Image from "next/image";
import logo from "@/resources/liberty.png";

export const minimumDuration = 1200;

export default function BrandSpinner() {
  return (
    <div className="relative grid size-[136px] place-items-center md:size-[168px]">
      <span className="absolute inset-0 rounded-full border-4 border-surface-container-highest border-t-primary motion-safe:animate-spin motion-safe:[animation-duration:1.6s]">
        <span className="absolute -top-2 left-1/2 size-3 -translate-x-1/2 rounded-full bg-sun-amber" />
      </span>
      <Image src={logo} alt="" width={144} height={144} loading="eager" className="size-28 rounded-full object-contain bg-surface-container md:size-36" />
    </div>
  );
}
