import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Halfbuilt",
  description: "AI made code free. Halfbuilt sells follow-through.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-display antialiased">{children}</body>
    </html>
  );
}