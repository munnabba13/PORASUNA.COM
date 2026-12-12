import React from "react";
import { EBookDetailsView } from "@/components/catalog/ebook-details";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function EBookDetailPage({ params }: PageProps) {
  const resolvedParams = await params;
  return <EBookDetailsView slug={resolvedParams.slug} />;
}
