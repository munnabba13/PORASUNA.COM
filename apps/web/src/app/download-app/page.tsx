import type { Metadata } from "next";
import { DownloadAppClient } from "./DownloadAppClient";

export const metadata: Metadata = {
  title: "অ্যাপ ডাউনলোড | পড়াশুনা.com — Android APK ও iOS PWA",
  description:
    "Android ডিভাইসের জন্য অফিসিয়াল Porasuna APK ডাউনলোড করুন অথবা Safari দিয়ে iPhone/iPad-এ পড়াশুনা Web App (PWA) ইনস্টল করুন।",
};

export default function DownloadAppPage() {
  return <DownloadAppClient />;
}
