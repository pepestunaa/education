import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MCC Education · Pendaftaran Kelas",
  description: "Pilih kelas Web/FS atau DS/AI dan belajar bersama study group Muria Computer Club selama satu semester.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased">{children}</body>
    </html>
  );
}
