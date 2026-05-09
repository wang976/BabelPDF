import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "BabelPDF翻译",
  applicationName: "BabelPDF翻译",
  description: "BabelPDF翻译，基于 BabelDOC 的 PDF 翻译站点",
  icons: {
    icon: "/icon.svg"
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
