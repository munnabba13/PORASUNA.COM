import type { Metadata } from "next";
import { AiAssistantFeaturesClient } from "./AiAssistantFeaturesClient";

export const metadata: Metadata = {
  title: "এআই অ্যাসিস্ট্যান্ট এর বৈশিষ্ট্য ও ব্যবহারবিধি | পড়াশুনা.com",
  description:
    "পড়াশুনা.com-এর Google Gemini AI স্টাডি অ্যাসিস্ট্যান্টের বৈশিষ্ট্য, গ্রাফিক্যাল ফ্লো, Book-Wide RAG সাইটেশন, দৈনিক কোটা হিসাব, নিরাপত্তা স্তর ও সহজ ব্যবহারবিধি জানুন।",
  openGraph: {
    title: "এআই অ্যাসিস্ট্যান্ট এর বৈশিষ্ট্য ও ব্যবহারবিধি | পড়াশুনা.com",
    description:
      "বই পড়তে পড়তেই সহজ বাংলা ব্যাখ্যা, সূত্র, MCQ, CQ গাইডলাইন ও পুরো বই ভিত্তিক ক্লিকেবল সাইটেশন — DRM সুরক্ষিত।",
  },
};

export default function AiAssistantFeaturesPage() {
  return <AiAssistantFeaturesClient />;
}
