import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Монгол Яриа → Текст",
  description: "Монгол хэлний яриаг текст болгох хиймэл оюуны систем",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="mn" className="h-full">
      <body className="min-h-full antialiased bg-gray-950 text-white">
        {children}
      </body>
    </html>
  );
}
