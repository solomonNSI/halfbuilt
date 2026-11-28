import fs from "fs";
import Image from "next/image";
import path from "path";

export function BrandMark() {
  const logoPath = path.join(process.cwd(), "public", "logo.png");
  const hasLogo = fs.existsSync(logoPath);

  if (hasLogo) {
    return (
      <div className="flex items-center gap-3">
        <Image src="/logo.png" alt="Halfbuilt" width={48} height={48} className="h-12 w-12 object-contain" unoptimized />
      </div>
    );
  }

  return (
    <div className="sk-mark" aria-label="Halfbuilt">
      <span className="sk-mark-glyph" aria-hidden />
      halfbuilt
    </div>
  );
}