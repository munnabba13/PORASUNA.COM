import React from "react";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata = {
  title: "রেজিস্ট্রেশন | পড়াশুনা - আধুনিক EdTech প্ল্যাটফর্ম",
  description: "বিনামূল্যে নতুন শিক্ষার্থী অ্যাকাউন্ট খুলুন",
};

export default function RegisterPage() {
  return (
    <main className="w-full bg-[#F0FAF7]">
      <RegisterForm />
    </main>
  );
}
