import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MCC Education · Pendaftaran Kelas",
  description: "Pilih kelas Pengembangan Web Full Stack atau Data Science dan AI di Muria Computer Club.",
  icons: {
    icon: { url: "/logo-mcc.png", type: "image/png" },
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
