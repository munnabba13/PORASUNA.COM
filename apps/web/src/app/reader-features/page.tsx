import type { Metadata } from "next";
import { ReaderFeaturesClient } from "./ReaderFeaturesClient";

export const metadata: Metadata = {
  title: "রিডারের বৈশিষ্ট্য ও ব্যবহারবিধি | পড়াশুনা.com",
  description:
    "পড়াশুনা.com-এর স্মার্ট HTML ও PDF রিডারের সকল বৈশিষ্ট্য জানুন — ৫টি থিম, রিফ্লো মোড, নারী ও পুরুষ HD অডিও, টিচার হোয়াইটবোর্ড, কথোপকথন ডুয়েট, রিভিশন ফ্ল্যাশকার্ড, সূচিপত্র, নোট ও অফলাইন ভল্ট।",
  openGraph: {
    title: "রিডারের বৈশিষ্ট্য ও ব্যবহারবিধি | পড়াশুনা.com",
    description:
      "প্রতিটি বাটনের লাইভ ডেমো ও সহজ ব্যবহারবিধি — মোবাইল ও ডেস্কটপে ক্লিন, ওয়াটারমার্ক-মুক্ত ডিজিটাল পড়াশোনার অভিজ্ঞতা।",
  },
};

export default function ReaderFeaturesPage() {
  return <ReaderFeaturesClient />;
}
