import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { ReferralTracker } from "@/components/layout/ReferralTracker";
import { PwaManager } from "@/components/pwa/PwaManager";
import { LanguageProvider } from "@/lib/language-context";
import { PlatformSettingsProvider } from "@/lib/platform-settings-context";
import { AuthProvider } from "@/lib/auth-context";
import { PurchasedBooksProvider } from "@/lib/purchased-books-context";

export const metadata: Metadata = {
  title: "পড়াশুনা.com | ডিজিটাল ই-বুক মার্কেটপ্লেস ও স্মার্ট রিডার",
  description: "পড়াশুনা.com — বাংলাদেশের সেরা ডিজিটাল ই-বুক প্ল্যাটফর্ম ও আধুনিক ক্লিন DRM রিডার।",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "পড়াশুনা.com",
  },
};

export const viewport = {
  themeColor: "#075E59",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" translate="no" className="notranslate" suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap"
        />
      </head>
      <body suppressHydrationWarning className="font-sans antialiased min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        <LanguageProvider>
          <PlatformSettingsProvider>
            <AuthProvider>
              <PurchasedBooksProvider>
                {/* 10MS Style Sticky Header */}
                <Header />
                <ReferralTracker />

                {/* Main Content Area */}
                <main className="flex-1">
                  {children}
                </main>

                {/* 10MS Style Footer */}
                <Footer />

                {/* 10MS Style Floating WhatsApp Action */}
                <WhatsAppButton />
                <PwaManager />
              </PurchasedBooksProvider>
            </AuthProvider>
          </PlatformSettingsProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
