"use client";

import React, { useEffect, useState } from "react";

interface AnnotationLayerProps {
  page: any;
  pdfDoc: any;
  viewport: any;
  onNavigate: (pageNumber: number) => void;
}

interface RenderedAnnotation {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  isExternal: boolean;
  url?: string;
  dest?: any;
  title?: string;
}

export function AnnotationLayer({
  page,
  pdfDoc,
  viewport,
  onNavigate,
}: AnnotationLayerProps) {
  const [annotations, setAnnotations] = useState<RenderedAnnotation[]>([]);

  useEffect(() => {
    let isCancelled = false;

    async function loadAnnotations() {
      if (!page || !viewport) return;
      try {
        const rawAnnotations = await page.getAnnotations({ intent: "display" });
        if (isCancelled || !rawAnnotations) return;

        const linkAnnotations: RenderedAnnotation[] = [];

        for (let i = 0; i < rawAnnotations.length; i++) {
          const annot = rawAnnotations[i];
          if (annot.subtype !== "Link" || !annot.rect) continue;

          // Convert PDF coordinates to viewport coordinates
          const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(annot.rect);
          const left = Math.min(x1, x2);
          const top = Math.min(y1, y2);
          const width = Math.max(2, Math.abs(x2 - x1));
          const height = Math.max(2, Math.abs(y2 - y1));

          // Check if external URL
          const rawUrl = annot.url || annot.unsafeUrl;
          if (rawUrl) {
            // Validate URL to prevent unsafe schemes (e.g. javascript:, data:)
            const cleanUrl = rawUrl.trim();
            if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
              linkAnnotations.push({
                id: `annot-ext-${i}`,
                left,
                top,
                width,
                height,
                isExternal: true,
                url: cleanUrl,
                title: `লিংক খুলুন: ${cleanUrl}`,
              });
            }
          } else if (annot.dest || annot.action) {
            // Internal destination
            linkAnnotations.push({
              id: `annot-int-${i}`,
              left,
              top,
              width,
              height,
              isExternal: false,
              dest: annot.dest || annot.action,
              title: "নির্ধারিত অংশে যান",
            });
          }
        }

        if (!isCancelled) {
          setAnnotations(linkAnnotations);
        }
      } catch (err) {
        console.warn("Could not load page annotations:", err);
      }
    }

    loadAnnotations();

    return () => {
      isCancelled = true;
    };
  }, [page, viewport]);

  if (annotations.length === 0) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden z-10"
      style={{
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
      }}
    >
      {annotations.map((annot) => {
        if (annot.isExternal && annot.url) {
          return (
            <a
              key={annot.id}
              href={annot.url}
              target="_blank"
              rel="noopener noreferrer"
              title={annot.title}
              className="absolute pointer-events-auto cursor-pointer rounded-xs transition-colors duration-150 hover:bg-blue-500/20 hover:ring-1 hover:ring-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              style={{
                left: `${annot.left}px`,
                top: `${annot.top}px`,
                width: `${annot.width}px`,
                height: `${annot.height}px`,
              }}
              onClick={(e) => {
                // Ensure external link opens without disrupting reader reading position
                e.stopPropagation();
              }}
            />
          );
        }

        return (
          <button
            key={annot.id}
            type="button"
            title={annot.title}
            className="absolute pointer-events-auto cursor-pointer rounded-xs transition-colors duration-150 hover:bg-emerald-500/20 hover:ring-1 hover:ring-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            style={{
              left: `${annot.left}px`,
              top: `${annot.top}px`,
              width: `${annot.width}px`,
              height: `${annot.height}px`,
            }}
            onClick={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (annot.dest) {
                const targetPage = await resolveDestinationPage(pdfDoc, annot.dest);
                if (targetPage) {
                  onNavigate(targetPage);
                }
              }
            }}
          />
        );
      })}
    </div>
  );
}

/**
 * Resolves any named destination, dest array, or named action to a 1-based page number.
 */
export async function resolveDestinationPage(
  pdfDoc: any,
  dest: any
): Promise<number | null> {
  if (!pdfDoc || !dest) return null;
  try {
    // 1. Direct number destination
    if (typeof dest === "number") {
      return dest + 1;
    }

    let explicitDest = dest;

    // 2. Named destination string lookup
    if (typeof dest === "string") {
      explicitDest = await pdfDoc.getDestination(dest);
      if (!explicitDest) {
        if (dest.startsWith("/")) {
          explicitDest = await pdfDoc.getDestination(dest.substring(1));
        } else {
          explicitDest = await pdfDoc.getDestination(`/${dest}`);
        }
      }
    } else if (dest && typeof dest === "object" && dest.dest) {
      // Nested dest object
      return resolveDestinationPage(pdfDoc, dest.dest);
    }

    // 3. Dest array: [ref, { name: "XYZ" }, left, top, zoom]
    if (Array.isArray(explicitDest) && explicitDest.length > 0) {
      const pageRef = explicitDest[0];
      if (typeof pageRef === "object" && pageRef !== null) {
        const pageIndex = await pdfDoc.getPageIndex(pageRef);
        return pageIndex + 1; // 1-based page number
      } else if (typeof pageRef === "number") {
        return pageRef + 1;
      }
    }
  } catch (err) {
    console.warn("Could not resolve destination:", dest, err);
  }
  return null;
}
