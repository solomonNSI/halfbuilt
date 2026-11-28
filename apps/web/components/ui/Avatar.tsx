import Image from "next/image";

type AvatarProps = {
  src: string | null;
  login: string;
  size?: "sm" | "md" | "lg";
};

const sizes = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-base",
};

export function Avatar({ src, login, size = "md" }: AvatarProps) {
  const initials = login.slice(0, 2).toUpperCase();
  const cls = sizes[size];
  const ring = "border border-line shadow-[2px_2px_0_#1b2016]";

  if (src) {
    return (
      <Image
        src={src}
        alt={`@${login}`}
        width={size === "lg" ? 56 : size === "md" ? 40 : 32}
        height={size === "lg" ? 56 : size === "md" ? 40 : 32}
        className={`${cls} shrink-0 ${ring} object-cover`}
        unoptimized
      />
    );
  }

  return (
    <div
      className={`${cls} flex shrink-0 items-center justify-center ${ring} bg-panel font-bold text-muted`}
      aria-hidden
    >
      {initials}
    </div>
  );
}