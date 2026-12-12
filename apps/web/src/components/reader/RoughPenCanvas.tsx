"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { PenTool, Eraser, Undo2, Trash2, X } from "lucide-react";

interface Stroke {
  color: string;
  size: number;
  eraser: boolean;
  points: { x: number; y: number }[];
}

interface RoughPenCanvasProps {
  isActive: boolean;
  isHudVisible: boolean;
  onClose: () => void;
}

const PEN_COLORS = [
  { id: "rose", hex: "#fb7185", label: "লাল" },
  { id: "emerald", hex: "#34d399", label: "সবুজ" },
  { id: "sky", hex: "#38bdf8", label: "নীল" },
  { id: "amber", hex: "#facc15", label: "হলুদ" },
];

export function RoughPenCanvas({
  isActive,
  isHudVisible,
  onClose,
}: RoughPenCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  const [penColor, setPenColor] = useState<string>("#fb7185");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [isEraser, setIsEraser] = useState<boolean>(false);
  const [strokeCount, setStrokeCount] = useState<number>(0);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokesRef.current) {
      if (s.points.length === 0) continue;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = s.size;
      if (s.eraser) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = s.color;
      }

      ctx.beginPath();
      if (s.points.length === 1) {
        ctx.fillStyle = s.eraser ? "rgba(0,0,0,1)" : s.color;
        ctx.arc(s.points[0].x, s.points[0].y, s.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }, []);

  // Size canvas cleanly to viewport whenever active/mounted or resized
  useEffect(() => {
    if (!isActive && strokeCount === 0) return;
    const syncSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
      redrawAll();
    };
    syncSize();
    window.addEventListener("resize", syncSize);
    return () => window.removeEventListener("resize", syncSize);
  }, [isActive, strokeCount, redrawAll]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isActive) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getPoint(e);
    activeStrokeRef.current = {
      color: penColor,
      size: isEraser ? strokeWidth * 4 : strokeWidth,
      eraser: isEraser,
      points: [pt],
    };
    strokesRef.current.push(activeStrokeRef.current);
    setStrokeCount(strokesRef.current.length);
    redrawAll();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isActive || !isDrawingRef.current || !activeStrokeRef.current) return;
    e.stopPropagation();
    activeStrokeRef.current.points.push(getPoint(e));
    redrawAll();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.stopPropagation();
    isDrawingRef.current = false;
    activeStrokeRef.current = null;
  };

  const handleUndo = () => {
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redrawAll();
  };

  const handleClear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redrawAll();
  };

  if (!isActive && strokeCount === 0) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`fixed inset-0 w-full h-full z-[25] touch-none ${
          isActive
            ? "pointer-events-auto cursor-crosshair"
            : "pointer-events-none"
        }`}
      />

      {isActive && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`fixed ${
            isHudVisible ? "top-16 sm:top-14" : "top-3"
          } left-1/2 -translate-x-1/2 z-40 max-w-[95vw] flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 bg-slate-900/95 border border-rose-500/40 backdrop-blur-md px-3 py-1.5 rounded-2xl shadow-2xl text-slate-100 animate-in fade-in duration-150 transition-all`}
        >
          <span className="text-[11px] font-semibold text-rose-300 flex items-center gap-1 pr-1 border-r border-slate-800">
            <PenTool className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">রাফ স্কেচ পেন</span>
          </span>

          {/* Color dots */}
          {PEN_COLORS.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setIsEraser(false);
                setPenColor(c.hex);
              }}
              title={c.label}
              className={`w-5 h-5 rounded-full border-2 transition ${
                !isEraser && penColor === c.hex
                  ? "border-white scale-110"
                  : "border-slate-700 opacity-75 hover:opacity-100"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}

          {/* Stroke size toggle */}
          <button
            onClick={() => setStrokeWidth((w) => (w === 3 ? 6 : 3))}
            className="px-2 py-1 rounded-lg bg-slate-800 text-[10px] font-mono text-slate-300 hover:text-white"
            title="কলমের পুরুত্ব"
          >
            {strokeWidth}px
          </button>

          {/* Eraser */}
          <button
            onClick={() => setIsEraser((v) => !v)}
            className={`p-1.5 rounded-lg transition ${
              isEraser
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-slate-800 text-slate-300 hover:text-white"
            }`}
            title="ইরেজার"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>

          {/* Undo */}
          <button
            onClick={handleUndo}
            disabled={strokeCount === 0}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white disabled:opacity-30"
            title="আনডু"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          {/* Clear */}
          <button
            onClick={handleClear}
            disabled={strokeCount === 0}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-rose-300 disabled:opacity-30"
            title="সব মুছুন"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {/* Done */}
          <button
            onClick={onClose}
            className="px-2 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-[11px] font-semibold flex items-center gap-1"
            title="পেন মোড বন্ধ করুন (স্ক্রোল ফিরে পান)"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">সম্পন্ন</span>
          </button>
        </div>
      )}
    </>
  );
}
