import fs from "fs";
import Image from "next/image";
import path from "path";

export function BrandMark() {
  const logoPath = path.join(process.cwd(), "public", "logo.png");
  const hasLogo = fs.existsSync(logoPath);

  if (hasLogo) {
    return (
      <div className="sk-mark">
        <Image
          src="/logo.png"
          alt="Halfbuilt"
          width={56}
          height={56}
          className="mb-3 h-14 w-14 object-contain"
          unoptimized
        />
        Halfbuilt
      </div>
    );
  }

  return (
    <div className="sk-mark" aria-label="Halfbuilt">
      halfbuilt
    </div>
  );
}