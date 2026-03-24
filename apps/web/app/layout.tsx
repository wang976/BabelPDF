import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "BabelDOC 在线翻译",
  description: "基于 BabelDOC 的 PDF 翻译站点"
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
