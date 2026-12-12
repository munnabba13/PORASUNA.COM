import React from "react";
import { ReaderPageClient } from "@/components/reader/ReaderPageClient";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function ReaderRoutePage({ params, searchParams }: PageProps) {
  let resolvedParams: { id?: string } = {};
  let resolvedSearch: Record<string, string | string[] | undefined> = {};

  try {
    resolvedParams = (await params) || {};
  } catch {
    resolvedParams = {};
  }

  try {
    resolvedSearch = searchParams ? (await searchParams) || {} : {};
  } catch {
    resolvedSearch = {};
  }

  const ebookId = resolvedParams?.id || "";
  const initialIsSample = resolvedSearch?.sample === "true" || resolvedSearch?.is_sample === "true";
  const requestedAdminPreview = resolvedSearch?.preview === "admin";
  const fileId = typeof resolvedSearch?.file_id === "string" ? resolvedSearch.file_id : undefined;

  return (
    <ReaderPageClient
      ebookId={ebookId}
      fileId={fileId}
      isSample={initialIsSample}
      requestedAdminPreview={requestedAdminPreview}
    />
  );
}
