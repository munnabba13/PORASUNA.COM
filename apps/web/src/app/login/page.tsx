import React from "react";
import { LoginForm } from "@/components/auth/login-form";

export const metadata = {
  title: "লগইন | পড়াশুনা - আধুনিক EdTech প্ল্যাটফর্ম",
  description: "আপনার অ্যাকাউন্টে সাইন ইন করুন",
};

export default function LoginPage() {
  return (
    <main className="w-full bg-[#F0FAF7]">
      <LoginForm />
    </main>
  );
}
