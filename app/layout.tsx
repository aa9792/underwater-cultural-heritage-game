import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "潛進海洋｜海底檔案解密行動",
  description: "透過ROV、影像、電報與文物證據，認識臺灣的水下文化資產。",
  openGraph: {
    title: "潛進海洋｜海底檔案解密行動",
    description: "完成六項水下文化資產任務，收集檔案碎片並重建沉船檔案。",
    type: "website",
    locale: "zh_TW",
    images: [{ url: "/og.png", width: 1672, height: 940, alt: "潛進海洋海底檔案解密行動" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "潛進海洋｜海底檔案解密行動",
    description: "完成六項任務，收集水下文化資產檔案碎片。",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
