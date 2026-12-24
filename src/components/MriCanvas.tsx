import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Hand,
  SquareDashedMousePointer,
  Ruler,
  RotateCcw,
  FlipHorizontal2,
  Eye,
  EyeOff,
  Download,
  ZoomIn,
  ZoomOut,
  Compass,
  ImageOff,
  Loader2,
} from "lucide-react";
import type {
  CaseAnnotation,
  ColormapId,
  MriCase,
  RoiAnnotation,
  ViewerSettings,
  ViewerTool,
} from "../types/mri";
import { TUMOR_CLASS_LABELS } from "../data/cases";

interface MriCanvasProps {
  activeCase: MriCase;
  settings: ViewerSettings;
  onSettingsChange: (patch: Partial<ViewerSettings>) => void;
  annotations: CaseAnnotation[];
  onAddAnnotation: (ann: CaseAnnotation) => void;
  highlightedRoiId?: string | null;
}

const LUT_STOPS: Record<ColormapId, Array<[number, number, number]>> = {
  grayscale: [
    [0, 0, 0],
    [255, 255, 255],
  ],
  inverted: [
    [255, 255, 255],
    [0, 0, 0],
  ],
  viridis: [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ],
  thermal: [
    [0, 0, 0],
    [130, 12, 16],
    [235, 96, 20],
    [252, 210, 48],
    [255, 255, 240],
  ],
};

function buildLut(colormap: ColormapId): Uint8Array {
  const lut = new Uint8Array(256 * 3);
  const stops = LUT_STOPS[colormap];
  const segments = stops.length - 1;
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const scaled = t * segments;
    const idx = Math.min(Math.floor(scaled), segments - 1);
    const localT = scaled - idx;
    const a = stops[idx];
    const b = stops[idx + 1];
    lut[i * 3] = Math.round(a[0] + (b[0] - a[0]) * localT);
    lut[i * 3 + 1] = Math.round(a[1] + (b[1] - a[1]) * localT);
    lut[i * 3 + 2] = Math.round(a[2] + (b[2] - a[2]) * localT);
  }
  return lut;
}

function getOrientationLabels(plane: MriCase["plane"], flipped: boolean) {
  if (plane === "Axial") {
    return {
      top: "A",
      bottom: "P",
      left: flipped ? "L" : "R",
      right: flipped ? "R" : "L",
    };
  }
  if (plane === "Coronal") {
    return {
      top: "S",
      bottom: "I",
      left: flipped ? "L" : "R",
      right: flipped ? "R" : "L",
    };
  }
  if (plane === "Sagittal") {
    return {
      top: "S",
      bottom: "I",
      left: flipped ? "P" : "A",
      right: flipped ? "A" : "P",
    };
  }
  return null;
}

export function MriCanvas({
  activeCase,
  settings,
  onSettingsChange,
  annotations,
  onAddAnnotation,
  highlightedRoiId,
}: MriCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rawGrayRef = useRef<Uint8Array | null>(null);
  const imgDimsRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const renderRectRef = useRef<{ x: number; y: number; w: number; h: number }>({
    x: 0,
    y: 0,
    w: 1,
    h: 1,
  });

  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [probe, setProbe] = useState<{ x: number; y: number; intensity: number } | null>(null);

  const [dragState, setDragState] = useState<
    | null
    | { mode: "pan"; startX: number; startY: number; origPanX: number; origPanY: number }
    | { mode: "roi"; x1: number; y1: number; x2: number; y2: number }
    | { mode: "measure"; x1: number; y1: number; x2: number; y2: number }
  >(null);

  const [pendingRoi, setPendingRoi] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [pendingLabel, setPendingLabel] = useState("");
  const [pendingNote, setPendingNote] = useState("");

  useEffect(() => {
    setImageLoaded(false);
    setImageError(false);
    setNaturalDims(null);
    setPendingRoi(null);
    rawGrayRef.current = null;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
      const off = document.createElement("canvas");
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      off.width = w;
      off.height = h;
      const ctx = off.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      const gray = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        gray[i] = Math.round(
          0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2]
        );
      }
      sourceCanvasRef.current = off;
      rawGrayRef.current = gray;
      imgDimsRef.current = { w, h };
      setImageLoaded(true);
    };
    img.onerror = () => {
      setImageError(true);
    };
    img.src = activeCase.uploadedDataUrl || activeCase.imageUrl;
  }, [activeCase.id, activeCase.imageUrl, activeCase.uploadedDataUrl]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const src = sourceCanvasRef.current;
    const gray = rawGrayRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(200, Math.floor(rect.width));
    const ch = Math.max(200, Math.floor(rect.height));

    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#040608";
    ctx.fillRect(0, 0, cw, ch);

    if (!src || !gray) return;

    const { w: iw, h: ih } = imgDimsRef.current;
    const outCtx = src.getContext("2d");
    if (!outCtx) return;
    const imgData = outCtx.createImageData(iw, ih);
    const dst = imgData.data;
    const lut = buildLut(settings.colormap);

    const widthVal = Math.max(10, (settings.windowWidth / 100) * 255);
    const centerVal = 127.5 - (settings.windowLevel / 100) * 255;
    const minVal = centerVal - widthVal / 2;
    const invWidth = 255 / widthVal;

    for (let i = 0; i < gray.length; i++) {
      const normalized = Math.max(0, Math.min(255, Math.round((gray[i] - minVal) * invWidth)));
      const li = normalized * 3;
      const di = i * 4;
      dst[di] = lut[li];
      dst[di + 1] = lut[li + 1];
      dst[di + 2] = lut[li + 2];
      dst[di + 3] = 255;
    }
    outCtx.putImageData(imgData, 0, 0);

    // Preserve real aspect ratio of the dataset scan!
    const fitScale = Math.min((cw * 0.9) / iw, (ch * 0.9) / ih) * settings.zoom;
    const drawW = iw * fitScale;
    const drawH = ih * fitScale;
    const dx = cw / 2 - drawW / 2 + settings.panX;
    const dy = ch / 2 - drawH / 2 + settings.panY;
    renderRectRef.current = { x: dx, y: dy, w: drawW, h: drawH };

    ctx.save();
    if (settings.flipHorizontal) {
      ctx.translate(dx + drawW / 2, dy + drawH / 2);
      ctx.scale(-1, 1);
      ctx.drawImage(src, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.drawImage(src, dx, dy, drawW, drawH);
    }
    ctx.restore();

    const toScreen = (nx: number, ny: number) => {
      const ex = settings.flipHorizontal ? 1 - nx : nx;
      return { sx: dx + ex * drawW, sy: dy + ny * drawH };
    };

    // Reference Teaching ROI (hidden during blind mode)
    if (settings.showReferenceRoi && !settings.blindMode && activeCase.referenceRoi) {
      const r = activeCase.referenceRoi;
      const p1 = toScreen(r.x, r.y);
      const p2 = toScreen(r.x + r.w, r.y + r.h);
      const rx = Math.min(p1.sx, p2.sx);
      const ry = Math.min(p1.sy, p2.sy);
      const rw = Math.abs(p2.sx - p1.sx);
      const rh = Math.abs(p2.sy - p1.sy);

      ctx.save();
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 1.75;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = "rgba(16, 185, 129, 0.10)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      const labelText = `REF: ${r.label}`;
      const tw = ctx.measureText(labelText).width;
      ctx.fillStyle = "rgba(6, 20, 16, 0.88)";
      ctx.fillRect(rx, Math.max(4, ry - 20), tw + 12, 18);
      ctx.fillStyle = "#6EE7B7";
      ctx.fillText(labelText, rx + 6, Math.max(17, ry - 7));
      ctx.restore();
    }

    // Student Annotations
    if (settings.showAnnotations) {
      for (const ann of annotations) {
        if (ann.type === "roi") {
          const p1 = toScreen(ann.x, ann.y);
          const p2 = toScreen(ann.x + ann.w, ann.y + ann.h);
          const rx = Math.min(p1.sx, p2.sx);
          const ry = Math.min(p1.sy, p2.sy);
          const rw = Math.abs(p2.sx - p1.sx);
          const rh = Math.abs(p2.sy - p1.sy);
          const isHl = highlightedRoiId === ann.id;

          ctx.save();
          ctx.strokeStyle = isHl ? "#FBBF24" : "#22D3EE";
          ctx.lineWidth = isHl ? 2.25 : 1.75;
          ctx.fillStyle = isHl ? "rgba(251, 191, 36, 0.14)" : "rgba(34, 211, 238, 0.08)";
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);

          ctx.font = '500 11px "IBM Plex Mono", monospace';
          const tw = ctx.measureText(ann.label).width;
          ctx.fillStyle = "rgba(8, 12, 18, 0.9)";
          ctx.fillRect(rx, Math.max(4, ry - 20), tw + 12, 18);
          ctx.fillStyle = isHl ? "#FDE68A" : "#67E8F9";
          ctx.fillText(ann.label, rx + 6, Math.max(17, ry - 7));
          ctx.restore();
        } else if (ann.type === "measure") {
          const p1 = toScreen(ann.x1, ann.y1);
          const p2 = toScreen(ann.x2, ann.y2);
          ctx.save();
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();

          for (const pt of [p1, p2]) {
            ctx.fillStyle = "#F59E0B";
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }

          const mx = (p1.sx + p2.sx) / 2;
          const my = (p1.sy + p2.sy) / 2;
          const text = `${Math.round(ann.lengthMm)} px`;
          ctx.font = '500 11px "IBM Plex Mono", monospace';
          const tw = ctx.measureText(text).width;
          ctx.fillStyle = "rgba(9, 12, 16, 0.9)";
          ctx.fillRect(mx - tw / 2 - 5, my - 19, tw + 10, 17);
          ctx.fillStyle = "#FCD34D";
          ctx.fillText(text, mx - tw / 2, my - 7);
          ctx.restore();
        }
      }
    }

    // Active draft ROI / Measure preview
    if (pendingRoi || dragState?.mode === "roi") {
      const box = pendingRoi
        ? pendingRoi
        : dragState && dragState.mode === "roi"
        ? {
            x: Math.min(dragState.x1, dragState.x2),
            y: Math.min(dragState.y1, dragState.y2),
            w: Math.abs(dragState.x2 - dragState.x1),
            h: Math.abs(dragState.y2 - dragState.y1),
          }
        : null;
      if (!box) return;
      const p1 = toScreen(box.x, box.y);
      const p2 = toScreen(box.x + box.w, box.y + box.h);
      const rx = Math.min(p1.sx, p2.sx);
      const ry = Math.min(p1.sy, p2.sy);
      const rw = Math.abs(p2.sx - p1.sx);
      const rh = Math.abs(p2.sy - p1.sy);

      ctx.save();
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 1.75;
      ctx.setLineDash([4, 3]);
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    } else if (dragState?.mode === "measure") {
      const p1 = toScreen(dragState.x1, dragState.y1);
      const p2 = toScreen(dragState.x2, dragState.y2);
      const natW = naturalDims?.w || 512;
      const natH = naturalDims?.h || 512;
      const distPx = Math.hypot((dragState.x2 - dragState.x1) * natW, (dragState.y2 - dragState.y1) * natH);
      ctx.save();
      ctx.strokeStyle = "#FBBF24";
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      ctx.font = '500 11px "IBM Plex Mono", monospace';
      const txt = `${Math.round(distPx)} px`;
      const tw = ctx.measureText(txt).width;
      const mx = (p1.sx + p2.sx) / 2;
      const my = (p1.sy + p2.sy) / 2;
      ctx.fillStyle = "rgba(9, 12, 16, 0.92)";
      ctx.fillRect(mx - tw / 2 - 5, my - 19, tw + 10, 17);
      ctx.fillStyle = "#FDE68A";
      ctx.fillText(txt, mx - tw / 2, my - 7);
      ctx.restore();
    }
  }, [activeCase, annotations, dragState, highlightedRoiId, naturalDims, pendingRoi, settings]);

  useEffect(() => {
    drawFrame();
  }, [drawFrame, imageLoaded]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => drawFrame());
    ro.observe(container);
    return () => ro.disconnect();
  }, [drawFrame]);

  const clientToNormalized = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const rr = renderRectRef.current;
    if (rr.w <= 0 || rr.h <= 0) return null;
    let nx = (cx - rr.x) / rr.w;
    const ny = (cy - rr.y) / rr.h;
    if (settings.flipHorizontal) {
      nx = 1 - nx;
    }
    return {
      nx: Math.max(0, Math.min(1, nx)),
      ny: Math.max(0, Math.min(1, ny)),
      inside: nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pendingRoi) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (settings.tool === "pan") {
      setDragState({
        mode: "pan",
        startX: e.clientX,
        startY: e.clientY,
        origPanX: settings.panX,
        origPanY: settings.panY,
      });
      return;
    }
    const pt = clientToNormalized(e.clientX, e.clientY);
    if (!pt) return;
    if (settings.tool === "roi") {
      setDragState({ mode: "roi", x1: pt.nx, y1: pt.ny, x2: pt.nx, y2: pt.ny });
    } else if (settings.tool === "measure") {
      setDragState({ mode: "measure", x1: pt.nx, y1: pt.ny, x2: pt.nx, y2: pt.ny });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = clientToNormalized(e.clientX, e.clientY);
    if (pt && pt.inside && rawGrayRef.current && imgDimsRef.current.w > 0) {
      const { w, h } = imgDimsRef.current;
      const px = Math.min(w - 1, Math.floor(pt.nx * w));
      const py = Math.min(h - 1, Math.floor(pt.ny * h));
      const natW = naturalDims?.w || w;
      const natH = naturalDims?.h || h;
      setProbe({
        x: Math.floor(pt.nx * natW),
        y: Math.floor(pt.ny * natH),
        intensity: rawGrayRef.current[py * w + px],
      });
    } else {
      setProbe(null);
    }

    if (!dragState) return;
    if (dragState.mode === "pan") {
      onSettingsChange({
        panX: dragState.origPanX + (e.clientX - dragState.startX),
        panY: dragState.origPanY + (e.clientY - dragState.startY),
      });
    } else if (pt) {
      setDragState({ ...dragState, x2: pt.nx, y2: pt.ny });
    }
  };

  const handlePointerUp = () => {
    if (!dragState) return;
    if (dragState.mode === "roi") {
      const w = Math.abs(dragState.x2 - dragState.x1);
      const h = Math.abs(dragState.y2 - dragState.y1);
      if (w > 0.025 && h > 0.025) {
        setPendingRoi({
          x: Math.min(dragState.x1, dragState.x2),
          y: Math.min(dragState.y1, dragState.y2),
          w,
          h,
        });
        setPendingLabel(`ROI ${annotations.filter((a) => a.type === "roi").length + 1}`);
        setPendingNote("");
      }
    } else if (dragState.mode === "measure") {
      const natW = naturalDims?.w || 512;
      const natH = naturalDims?.h || 512;
      const distPx = Math.hypot((dragState.x2 - dragState.x1) * natW, (dragState.y2 - dragState.y1) * natH);
      if (distPx > 8) {
        onAddAnnotation({
          id: `meas-${Date.now()}`,
          caseId: activeCase.id,
          type: "measure",
          x1: dragState.x1,
          y1: dragState.y1,
          x2: dragState.x2,
          y2: dragState.y2,
          lengthMm: distPx, // pixel span for JPEG scans lacking DICOM spacing
          createdAt: Date.now(),
        });
      }
    }
    setDragState(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.6, Math.min(4.5, Number((settings.zoom * factor).toFixed(2))));
    onSettingsChange({ zoom: nextZoom });
  };

  const savePendingRoi = () => {
    if (!pendingRoi) return;
    const ann: RoiAnnotation = {
      id: `roi-${Date.now()}`,
      caseId: activeCase.id,
      type: "roi",
      x: pendingRoi.x,
      y: pendingRoi.y,
      w: pendingRoi.w,
      h: pendingRoi.h,
      label: pendingLabel.trim() || "ROI",
      note: pendingNote.trim(),
      createdAt: Date.now(),
    };
    onAddAnnotation(ann);
    setPendingRoi(null);
    setPendingLabel("");
    setPendingNote("");
    onSettingsChange({ showAnnotations: true });
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${activeCase.datasetCode.toLowerCase()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleResetView = () => {
    onSettingsChange({
      windowWidth: 100,
      windowLevel: 0,
      colormap: "grayscale",
      zoom: 1,
      panX: 0,
      panY: 0,
      flipHorizontal: false,
    });
  };

  const orient = getOrientationLabels(activeCase.plane, settings.flipHorizontal);
  const classDisplay =
    activeCase.tumorClass === "custom" ? "Custom Upload" : TUMOR_CLASS_LABELS[activeCase.tumorClass];

  const tools: Array<{ id: ViewerTool; label: string; icon: React.ReactNode }> = [
    { id: "pan", label: "Pan", icon: <Hand className="w-3.5 h-3.5" /> },
    { id: "roi", label: "ROI Box", icon: <SquareDashedMousePointer className="w-3.5 h-3.5" /> },
    { id: "measure", label: "Measure", icon: <Ruler className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070A0E]">
      {/* Viewport Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[#1A222E] bg-[#0D1118]">
        <div className="flex items-center gap-1 bg-[#070A0E] p-0.5 rounded-md border border-[#1E2633]">
          {tools.map((t) => {
            const active = settings.tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSettingsChange({ tool: t.id })}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? "bg-[#1C2634] text-cyan-300" : "text-[#8A97AA] hover:text-[#E2E8F0]"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {activeCase.referenceRoi && !settings.blindMode && (
            <button
              type="button"
              onClick={() => onSettingsChange({ showReferenceRoi: !settings.showReferenceRoi })}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.showReferenceRoi
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                  : "border-[#1E2633] bg-[#0B0F15] text-[#9AA6B8] hover:text-[#E6EDF5]"
              }`}
            >
              {settings.showReferenceRoi ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              {settings.showReferenceRoi ? "Hide Reference" : "Reveal Reference"}
            </button>
          )}

          <button
            type="button"
            title="Flip Horizontal (test laterality)"
            onClick={() => onSettingsChange({ flipHorizontal: !settings.flipHorizontal })}
            className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
              settings.flipHorizontal
                ? "border-amber-500/40 bg-amber-950/40 text-amber-300"
                : "border-[#1E2633] bg-[#0B0F15] text-[#8A97AA] hover:text-[#E6EDF5]"
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          {orient && (
            <button
              type="button"
              title="Toggle orientation markers"
              onClick={() => onSettingsChange({ showOrientation: !settings.showOrientation })}
              className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                settings.showOrientation
                  ? "border-[#2B374A] bg-[#141B26] text-[#CBD5E1]"
                  : "border-[#1E2633] bg-[#0B0F15] text-[#64748B] hover:text-[#CBD5E1]"
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            title="Zoom out"
            onClick={() =>
              onSettingsChange({ zoom: Math.max(0.6, Number((settings.zoom - 0.2).toFixed(2))) })
            }
            className="p-1.5 rounded-md border border-[#1E2633] bg-[#0B0F15] text-[#8A97AA] hover:text-[#E6EDF5] transition-colors cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Zoom in"
            onClick={() =>
              onSettingsChange({ zoom: Math.min(4.5, Number((settings.zoom + 0.2).toFixed(2))) })
            }
            className="p-1.5 rounded-md border border-[#1E2633] bg-[#0B0F15] text-[#8A97AA] hover:text-[#E6EDF5] transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Reset window & view"
            onClick={handleResetView}
            className="p-1.5 rounded-md border border-[#1E2633] bg-[#0B0F15] text-[#8A97AA] hover:text-[#E6EDF5] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Export viewport PNG"
            onClick={handleExportPng}
            className="p-1.5 rounded-md border border-[#1E2633] bg-[#0B0F15] text-[#8A97AA] hover:text-[#E6EDF5] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[320px] overflow-hidden bg-[#040608] select-none"
      >
        {!imageLoaded && !imageError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#7E8DA3] z-10 pointer-events-none">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span className="text-[12px]">Loading MRI slice...</span>
          </div>
        )}

        {imageError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[#7E8DA3] p-6 text-center">
            <ImageOff className="w-10 h-10 text-[#475569]" />
            <p className="text-sm font-medium text-[#CBD5E1]">{activeCase.datasetCode}</p>
            <p className="text-xs max-w-xs">
              This scan slice could not be loaded from the repository right now. Try selecting
              another featured sample or uploading a local PNG/JPEG.
            </p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              setProbe(null);
              if (dragState?.mode === "pan") setDragState(null);
            }}
            onWheel={handleWheel}
            className={`block w-full h-full touch-none ${
              settings.tool === "pan"
                ? dragState?.mode === "pan"
                  ? "cursor-grabbing"
                  : "cursor-grab"
                : "cursor-crosshair"
            }`}
          />
        )}

        {/* Top-left Scan Metadata Overlay */}
        <div className="pointer-events-none absolute top-3 left-3.5 flex flex-col gap-0.5 text-[11px] font-mono tabular-nums text-[#9AA6B8]">
          <span className="text-[#E6EDF5] font-medium">
            {activeCase.datasetCode}
            {settings.blindMode ? " · Blind Practice" : ` · ${classDisplay}`}
          </span>
          <span>
            {activeCase.plane} · {activeCase.sequence}
            {naturalDims ? ` · ${naturalDims.w}×${naturalDims.h} px` : ""}
          </span>
        </div>

        {/* Flip Warning Overlay */}
        {settings.flipHorizontal && (
          <div className="pointer-events-none absolute top-3 right-3.5 text-[11px] font-mono text-amber-300 bg-[#1B1304]/90 border border-amber-500/30 px-2.5 py-1 rounded">
            Flipped horizontally — laterality reversed
          </div>
        )}

        {/* Orientation Markers */}
        {settings.showOrientation && orient && !imageError && (
          <>
            <span className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 font-mono text-[11px] font-semibold text-[#7E8DA3]">
              {orient.top}
            </span>
            <span className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 font-mono text-[11px] font-semibold text-[#7E8DA3]">
              {orient.bottom}
            </span>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-semibold text-[#7E8DA3]">
              {orient.left}
            </span>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-semibold text-[#7E8DA3]">
              {orient.right}
            </span>
          </>
        )}

        {/* Bottom-left Live Intensity Probe */}
        <div className="pointer-events-none absolute bottom-3 left-3.5 text-[11px] font-mono tabular-nums text-[#8A97AA]">
          {probe ? (
            <span>
              X {String(probe.x).padStart(3, " ")} · Y {String(probe.y).padStart(3, " ")} · I{" "}
              {String(probe.intensity).padStart(3, " ")} / 255
            </span>
          ) : (
            <span>Hover scan to inspect pixel intensity</span>
          )}
        </div>

        {/* Bottom-right Window/Zoom Readout */}
        <div className="pointer-events-none absolute bottom-3 right-3.5 text-[11px] font-mono tabular-nums text-[#8A97AA]">
          W {settings.windowWidth}% · L {settings.windowLevel >= 0 ? "+" : ""}
          {settings.windowLevel}% · {settings.zoom.toFixed(2)}×
        </div>

        {/* Inline ROI Save Prompt */}
        {pendingRoi && (
          <div className="absolute bottom-12 left-1/2 -translate-x-1/2 w-[320px] max-w-[calc(100%-24px)] bg-[#11161F] border border-[#2B374A] rounded-lg p-3.5 shadow-xl">
            <p className="text-[12.5px] font-semibold text-[#F1F5F9] mb-2">
              Save ROI Annotation
            </p>
            <div className="space-y-2">
              <input
                type="text"
                value={pendingLabel}
                onChange={(e) => setPendingLabel(e.target.value)}
                placeholder="Label (e.g., enhancing mass)"
                autoFocus
                className="w-full px-2.5 py-1.5 text-[12.5px] bg-[#080B10] border border-[#263142] rounded text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-cyan-400"
              />
              <input
                type="text"
                value={pendingNote}
                onChange={(e) => setPendingNote(e.target.value)}
                placeholder="Optional note or question for AI"
                className="w-full px-2.5 py-1.5 text-[12.5px] bg-[#080B10] border border-[#263142] rounded text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-cyan-400"
                onKeyDown={(e) => {
                  if (e.key === "Enter") savePendingRoi();
                }}
              />
              <div className="flex items-center justify-between pt-1">
                <span className="font-mono text-[10.5px] tabular-nums text-[#7E8DA3]">
                  x:{pendingRoi.x.toFixed(2)} y:{pendingRoi.y.toFixed(2)} w:{pendingRoi.w.toFixed(2)}{" "}
                  h:{pendingRoi.h.toFixed(2)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingRoi(null)}
                    className="px-2.5 py-1 text-[12px] text-[#9AA6B8] hover:text-[#F1F5F9] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={savePendingRoi}
                    className="px-3 py-1 text-[12px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 rounded cursor-pointer"
                  >
                    Save ROI
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Window / Level & LUT Control Strip */}
      <div className="shrink-0 flex flex-wrap items-center gap-x-6 gap-y-2.5 px-4 py-3 border-t border-[#1A222E] bg-[#0D1118]">
        <label className="flex items-center gap-2.5 min-w-[165px] flex-1">
          <span className="text-[11.5px] text-[#8A97AA] whitespace-nowrap shrink-0">
            Window Width
          </span>
          <input
            type="range"
            min={20}
            max={200}
            value={settings.windowWidth}
            onChange={(e) => onSettingsChange({ windowWidth: Number(e.target.value) })}
            className="mri-slider w-full"
          />
          <span className="font-mono tabular-nums text-[11.5px] text-[#CBD5E1] w-9 text-right shrink-0">
            {settings.windowWidth}%
          </span>
        </label>

        <label className="flex items-center gap-2.5 min-w-[165px] flex-1">
          <span className="text-[11.5px] text-[#8A97AA] whitespace-nowrap shrink-0">Level</span>
          <input
            type="range"
            min={-50}
            max={50}
            value={settings.windowLevel}
            onChange={(e) => onSettingsChange({ windowLevel: Number(e.target.value) })}
            className="mri-slider w-full"
          />
          <span className="font-mono tabular-nums text-[11.5px] text-[#CBD5E1] w-10 text-right shrink-0">
            {settings.windowLevel >= 0 ? "+" : ""}
            {settings.windowLevel}%
          </span>
        </label>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11.5px] text-[#8A97AA]">Colormap</span>
          <select
            value={settings.colormap}
            onChange={(e) => onSettingsChange({ colormap: e.target.value as ColormapId })}
            className="bg-[#070A0E] border border-[#232C3B] rounded px-2.5 py-1 text-[12px] text-[#E2E8F0] focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="grayscale">Grayscale</option>
            <option value="inverted">Inverted</option>
            <option value="viridis">Viridis</option>
            <option value="thermal">Thermal</option>
          </select>
        </div>
      </div>
    </div>
  );
}
