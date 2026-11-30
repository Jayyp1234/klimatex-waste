import Image from "next/image";

const shadow = "shadow-[0_30px_70px_-30px_rgb(11_63_42/0.35)]";

/** A real product screenshot in a plain browser frame. */
export function BrowserFrame({ src, alt, width, height, className = "", priority = false }: { src: string; alt: string; width: number; height: number; className?: string; priority?: boolean }) {
  return (
    <figure className={`overflow-hidden rounded-xl border border-line bg-white ${shadow} ${className}`}>
      <div aria-hidden className="flex h-8 items-center gap-1.5 border-b border-line bg-[#f6f8f5] px-3">
        <span className="h-2 w-2 rounded-full bg-[#d5dcd4]" /><span className="h-2 w-2 rounded-full bg-[#d5dcd4]" /><span className="h-2 w-2 rounded-full bg-[#d5dcd4]" />
      </div>
      <Image src={src} alt={alt} width={width} height={height} priority={priority} sizes="(min-width: 1024px) 720px, 100vw" className="block h-auto w-full" />
    </figure>
  );
}

/** A real phone-browser capture in a plain phone frame. */
export function PhoneFrame({ src, alt, className = "", priority = false }: { src: string; alt: string; className?: string; priority?: boolean }) {
  return (
    <figure className={`w-[236px] shrink-0 rounded-[34px] border border-[#cfd7ce] bg-[#10201a] p-[7px] ${shadow} ${className}`}>
      <div className="overflow-hidden rounded-[27px] bg-white">
        <Image src={src} alt={alt} width={780} height={1690} priority={priority} sizes="236px" className="block h-auto w-full" />
      </div>
    </figure>
  );
}
