import Image from "next/image";

export function BrandMark() {
  return (
    <div className="sk-mark">
      <Image src="/logo.svg" alt="" width={40} height={40} className="h-10 w-10" unoptimized priority />
      Halfbuilt
    </div>
  );
}
