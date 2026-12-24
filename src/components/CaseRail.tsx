import React, { useMemo, useRef, useState } from "react";
import { Upload, Shuffle, EyeOff, Eye, ExternalLink, Loader2 } from "lucide-react";
import type { MriCase, TumorClass } from "../types/mri";
import { MARS_DATASET_REPO_URL, TUMOR_CLASS_LABELS } from "../data/cases";

interface CaseRailProps {
  cases: MriCase[];
  activeCaseId: string;
  onSelectCase: (id: string) => void;
  annotationCounts: Record<string, number>;
  onUploadFile: (file: File) => void;
  blindMode: boolean;
  onToggleBlindMode: () => void;
  onPickRandom: (cls: "all" | Exclude<TumorClass, "custom">) => Promise<void>;
  isPickingRandom: boolean;
}

const FILTER_OPTIONS: Array<{ id: "all" | Exclude<TumorClass, "custom">; label: string }> = [
  { id: "all", label: "All" },
  { id: "glioma", label: "Glioma" },
  { id: "meningioma", label: "Meningioma" },
  { id: "notumor", label: "No Tumor" },
  { id: "pituitary", label: "Pituitary" },
];

export function CaseRail({
  cases,
  activeCaseId,
  onSelectCase,
  annotationCounts,
  onUploadFile,
  blindMode,
  onToggleBlindMode,
  onPickRandom,
  isPickingRandom,
}: CaseRailProps) {
  const activeCase = cases.find((c) => c.id === activeCaseId) || cases[0];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [classFilter, setClassFilter] = useState<"all" | Exclude<TumorClass, "custom">>("all");

  const filteredCases = useMemo(() => {
    if (classFilter === "all" || blindMode) return cases;
    return cases.filter((c) => c.tumorClass === classFilter || c.isUploaded);
  }, [cases, classFilter, blindMode]);

  const rawGitHubLink = activeCase?.githubPath
    ? `https://github.com/Sanvitha174/Mars-Shot-X-Dataset-/blob/main/${activeCase.githubPath}`
    : MARS_DATASET_REPO_URL;

  return (
    <aside className="flex flex-col h-full min-h-0 border-r border-[#1C2430] bg-[#0B0F15] w-full lg:w-[264px] shrink-0">
      <div className="shrink-0 px-3.5 py-3 border-b border-[#1A222E] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[12.5px] font-semibold text-[#CBD5E1] truncate">
              Mars-Shot-X Cases
            </h2>
            <p className="text-[11px] text-[#7E8DA3] mt-0.5 tabular-nums">
              {cases.length} loaded · 5,712 in repo
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadFile(file);
                  e.target.value = "";
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload your own MRI slice"
              className="p-1.5 rounded-md border border-[#232C3B] bg-[#0F151E] hover:border-cyan-500/40 text-[#9AA6B8] hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Blind Study & Random Sample Actions */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onPickRandom(classFilter)}
            disabled={isPickingRandom}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11.5px] font-medium rounded-md border border-[#232C3B] bg-[#0F151E] hover:border-cyan-500/40 text-[#CBD5E1] hover:text-cyan-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {isPickingRandom ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Shuffle className="w-3 h-3" />
            )}
            Random
          </button>
          <button
            type="button"
            onClick={onToggleBlindMode}
            className={`flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11.5px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              blindMode
                ? "border-amber-500/50 bg-amber-950/40 text-amber-300"
                : "border-[#232C3B] bg-[#0F151E] text-[#9AA6B8] hover:text-[#E6EDF5]"
            }`}
          >
            {blindMode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            Blind Mode
          </button>
        </div>

        {/* Class Filter Pills (hidden during blind mode to avoid spoiling) */}
        {!blindMode && (
          <div className="flex flex-wrap gap-1">
            {FILTER_OPTIONS.map((opt) => {
              const active = classFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setClassFilter(opt.id)}
                  className={`px-2 py-1 text-[10.5px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-[#1C2838] text-cyan-300"
                      : "text-[#7E8DA3] hover:text-[#CBD5E1] hover:bg-[#121822]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Case List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#151C26]">
        {filteredCases.map((item, idx) => {
          const isActive = item.id === activeCaseId;
          const count = annotationCounts[item.id] || 0;
          const classLabel =
            item.tumorClass === "custom" ? "Upload" : TUMOR_CLASS_LABELS[item.tumorClass];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectCase(item.id)}
              className={`w-full text-left flex items-center gap-3 px-3.5 py-2.5 transition-colors cursor-pointer ${
                isActive ? "bg-[#131B26] text-[#F1F5F9]" : "hover:bg-[#101620] text-[#CBD5E1]"
              }`}
            >
              <div className="w-11 h-11 shrink-0 rounded bg-[#040608] border border-[#1E2633] overflow-hidden">
                <img
                  src={item.uploadedDataUrl || item.imageUrl}
                  alt={blindMode ? `Unlabeled scan ${idx + 1}` : item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[12.5px] font-medium truncate ${
                    isActive ? "text-cyan-300" : "text-[#E6EDF5]"
                  }`}
                >
                  {blindMode ? `Mystery Scan #${idx + 1}` : item.title}
                </p>
                <p className="font-mono text-[10.5px] text-[#7E8DA3] truncate mt-0.5">
                  {blindMode
                    ? `${item.datasetCode} · label hidden`
                    : `${classLabel} · ${item.plane === "Auto" ? "Repo Scan" : `${item.plane} · ${item.sequence}`}`}
                </p>
                {count > 0 && (
                  <p className="font-mono text-[10.5px] text-amber-300/90 mt-0.5 tabular-nums">
                    {count} annotation{count === 1 ? "" : "s"}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Case Source Info */}
      {activeCase && (
        <div className="shrink-0 p-3.5 border-t border-[#1A222E] bg-[#090C10] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-medium text-[#CBD5E1]">Source Metadata</p>
            {!blindMode && activeCase.githubPath && (
              <a
                href={rawGitHubLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10.5px] text-cyan-400 hover:text-cyan-300"
              >
                GitHub
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums">
            <dt className="text-[#64748B]">Class</dt>
            <dd className="text-[#CBD5E1] text-right truncate">
              {blindMode
                ? "Hidden"
                : activeCase.tumorClass === "custom"
                ? "Custom"
                : TUMOR_CLASS_LABELS[activeCase.tumorClass]}
            </dd>
            <dt className="text-[#64748B]">Plane</dt>
            <dd className="text-[#CBD5E1] text-right">{activeCase.plane}</dd>
            <dt className="text-[#64748B]">Contrast</dt>
            <dd className="text-[#CBD5E1] text-right">{activeCase.sequence}</dd>
            <dt className="text-[#64748B]">File</dt>
            <dd className="text-[#CBD5E1] text-right truncate" title={activeCase.datasetCode}>
              {activeCase.datasetCode}
            </dd>
          </dl>
        </div>
      )}
    </aside>
  );
}
