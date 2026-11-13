import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PORASUNA | পড়ালেখা হোক নির্বিঘ্ন ও আনন্দময়",
  description: "Next-Generation Bangladeshi EdTech LMS & Education Commerce Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn">
      <body className="antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}

