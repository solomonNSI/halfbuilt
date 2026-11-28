import type { Metadata, Viewport } from "next";
import { ReloadOnStaleBuild } from "@/components/ui/ReloadOnStaleBuild";
import "./globals.css";

export const metadata: Metadata = {
  title: "Halfbuilt",
  description: "AI made code free. Halfbuilt sells follow-through.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0d0b",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen overflow-x-hidden font-mono antialiased">
        <ReloadOnStaleBuild />
        {children}
      </body>
    </html>
  );
}