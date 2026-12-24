import React, { useState } from "react";
import { Copy, Check, Download, Loader2 } from "lucide-react";
import type { CodeArtifact, MriCase } from "../types/mri";
import { TUMOR_CLASS_LABELS } from "../data/cases";

interface AiLabViewProps {
  cases: MriCase[];
  activeCaseId: string;
  onSelectCase: (id: string) => void;
}

const ML_TASKS = [
  {
    id: "dataset-audit",
    title: "Mars-Shot-X Dataset Audit & Resolution Check",
    detail: "Scan Training/{glioma,meningioma,notumor,pituitary} for counts, image sizes, and aspect ratios.",
  },
  {
    id: "crop-norm",
    title: "Dark-Border Cropping & Normalization",
    detail: "Trim scanner padding around the brain contour, resize cleanly, and apply per-image z-score scaling.",
  },
  {
    id: "classifier",
    title: "4-Class EfficientNet / ResNet Classifier",
    detail: "Transfer-learning PyTorch baseline with class-weighted cross-entropy for all 4 tumor classes.",
  },
  {
    id: "gradcam",
    title: "Grad-CAM Error & Shortcut Inspection",
    detail: "Overlay model attention heatmaps on Mars-Shot-X slices to verify focus on actual lesion regions.",
  },
  {
    id: "dup-check",
    title: "Stratified Split & Near-Duplicate Check",
    detail: "Detect perceptual-hash duplicates before splitting so identical scans don't leak across train/val.",
  },
  {
    id: "eval-cm",
    title: "Confusion Matrix & Per-Class F1 Report",
    detail: "Measure glioma, meningioma, notumor, and pituitary recall and diagnose meningioma↔pituitary errors.",
  },
];

const FRAMEWORKS = ["PyTorch", "timm + PyTorch", "MONAI + PyTorch", "TensorFlow / Keras"];

export function AiLabView({ cases, activeCaseId, onSelectCase }: AiLabViewProps) {
  const activeCase = cases.find((c) => c.id === activeCaseId) || cases[0];
  const [selectedTask, setSelectedTask] = useState(ML_TASKS[0].title);
  const [framework, setFramework] = useState(FRAMEWORKS[0]);
  const [customGoal, setCustomGoal] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [artifact, setArtifact] = useState<CodeArtifact | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setError(null);

    try {
      const response = await fetch("/api/assistant/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: selectedTask,
          framework,
          customGoal,
          caseMeta: {
            datasetCode: activeCase.datasetCode,
            title: activeCase.title,
            tumorClass: activeCase.tumorClass,
            githubPath: activeCase.githubPath,
            plane: activeCase.plane,
            sequence: activeCase.sequence,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Generation failed (${response.status})`);
      }
      setArtifact(data.artifact);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate code right now.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!artifact) return;
    navigator.clipboard.writeText(artifact.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadPy = () => {
    if (!artifact) return;
    const blob = new Blob([artifact.code], { type: "text/x-python" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = artifact.filename.endsWith(".py")
      ? artifact.filename
      : `${artifact.filename}.py`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeClassLabel =
    activeCase.tumorClass === "custom" ? "Custom" : TUMOR_CLASS_LABELS[activeCase.tumorClass];

  return (
    <div className="h-full overflow-y-auto bg-[#090C10]">
      <div className="max-w-[1200px] mx-auto px-6 py-8">
        <div className="pb-6 border-b border-[#1A222E] max-w-2xl space-y-2">
          <h1 className="text-[28px] font-semibold tracking-tight text-[#F1F5F9] [text-wrap:balance]">
            AI Lab Code Builder
          </h1>
          <p className="text-[14.5px] leading-relaxed text-[#8A97AA]">
            Generate clean, runnable Python scripts built specifically for the{" "}
            <span className="font-mono text-[#CBD5E1]">Mars-Shot-X</span> 4-class directory layout (
            <span className="font-mono text-[#CBD5E1]">
              Training/glioma, meningioma, notumor, pituitary
            </span>
            ).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-7">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <label
                htmlFor="lab-case-select"
                className="block text-[12.5px] font-semibold text-[#CBD5E1]"
              >
                Reference Sample Case
              </label>
              <select
                id="lab-case-select"
                value={activeCase.id}
                onChange={(e) => onSelectCase(e.target.value)}
                className="w-full px-3 py-2 text-[13px] bg-[#0D1118] border border-[#232C3B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                {cases.map((c) => {
                  const lbl = c.tumorClass === "custom" ? "Upload" : TUMOR_CLASS_LABELS[c.tumorClass];
                  return (
                    <option key={c.id} value={c.id}>
                      {c.datasetCode} — {lbl} ({c.title})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-[12.5px] font-semibold text-[#CBD5E1]">ML Pipeline Task</p>
              <div className="space-y-1.5">
                {ML_TASKS.map((t) => {
                  const active = selectedTask === t.title;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t.title)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? "border-cyan-400/60 bg-[#111B27] text-[#F1F5F9]"
                          : "border-[#1E2633] bg-[#0D1118] text-[#CBD5E1] hover:border-[#2E3C52]"
                      }`}
                    >
                      <p className="text-[13px] font-medium">{t.title}</p>
                      <p className="text-[12px] text-[#7E8DA3] mt-0.5 leading-snug">{t.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="lab-framework"
                className="block text-[12.5px] font-semibold text-[#CBD5E1]"
              >
                Framework
              </label>
              <select
                id="lab-framework"
                value={framework}
                onChange={(e) => setFramework(e.target.value)}
                className="w-full px-3 py-2 text-[13px] bg-[#0D1118] border border-[#232C3B] rounded-md text-[#F1F5F9] focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                {FRAMEWORKS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="lab-custom"
                className="block text-[12.5px] font-semibold text-[#CBD5E1]"
              >
                Custom Constraint (Optional)
              </label>
              <textarea
                id="lab-custom"
                rows={2}
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                placeholder="e.g., clone repo directly in Colab, use AMP on T4 GPU, log per-class F1"
                className="w-full px-3 py-2 text-[13px] bg-[#0D1118] border border-[#232C3B] rounded-md text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-cyan-400"
              />
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-[13.5px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Python Script...
                </>
              ) : (
                "Generate Starter Script"
              )}
            </button>
          </div>

          <div className="lg:col-span-7 flex flex-col min-w-0">
            {error && (
              <div className="p-4 mb-4 rounded-md border border-rose-500/30 bg-[#1F1215] text-[13px] text-rose-200">
                {error}
              </div>
            )}

            {!artifact && !isGenerating && (
              <div className="flex-1 min-h-[420px] rounded-lg border border-[#1E2633] bg-[#0D1118] p-8 flex flex-col justify-center items-start gap-3">
                <p className="font-mono text-[11.5px] text-cyan-400">
                  {activeCase.datasetCode} · {activeClassLabel} · Mars-Shot-X
                </p>
                <h2 className="text-[19px] font-semibold text-[#F1F5F9]">
                  Ready to train on 5,712 real MRI scans
                </h2>
                <p className="text-[13.5px] text-[#8A97AA] max-w-md leading-relaxed">
                  {activeCase.aiTaskRecommendation} Pick a task on the left and generate starter
                  code pre-configured for the exact 4-class folder layout.
                </p>
              </div>
            )}

            {isGenerating && (
              <div className="flex-1 min-h-[420px] rounded-lg border border-[#1E2633] bg-[#0D1118] p-8 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
                <p className="text-[14px] font-medium text-[#E6EDF5]">
                  Writing {framework} script for {selectedTask}
                </p>
                <p className="text-[12.5px] text-[#7E8DA3]">
                  Targeting Training/glioma (1,321), meningioma (1,339), notumor (1,595), pituitary
                  (1,457).
                </p>
              </div>
            )}

            {artifact && !isGenerating && (
              <div className="rounded-lg border border-[#1E2633] bg-[#0B0F15] overflow-hidden flex flex-col">
                <div className="px-4 py-3.5 border-b border-[#1A222E] flex flex-wrap items-start justify-between gap-3 bg-[#0D1118]">
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-[#F1F5F9]">{artifact.title}</h2>
                    <p className="font-mono text-[11.5px] text-[#7E8DA3] mt-0.5">
                      {artifact.filename} · {artifact.framework}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium border border-[#243041] bg-[#090C10] hover:bg-[#141C27] text-[#E6EDF5] rounded-md transition-colors cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied ? "Copied" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPy}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .py
                    </button>
                  </div>
                </div>

                <div className="px-4 py-2.5 border-b border-[#1A222E] text-[12.5px] text-[#9AA6B8]">
                  {artifact.summary}
                </div>

                <pre className="p-4 overflow-x-auto text-[12px] leading-[1.65] font-mono text-[#DBE5F1] bg-[#070A0E] max-h-[520px]">
                  <code>{artifact.code}</code>
                </pre>

                {artifact.caveats?.length > 0 && (
                  <div className="px-4 py-3.5 border-t border-[#1A222E] bg-[#0D1118] space-y-1.5">
                    <p className="text-[12px] font-semibold text-amber-300">
                      Engineering Pitfalls to Watch
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[12.5px] text-[#CBD5E1]">
                      {artifact.caveats.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
