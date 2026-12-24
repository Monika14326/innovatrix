import React from "react";
import { ArrowUpRight } from "lucide-react";
import { SEQUENCE_COLOR_GUIDE, TUMOR_CLASS_GUIDE } from "../data/cases";
import type { MriCase } from "../types/mri";

interface GuideViewProps {
  cases: MriCase[];
  onOpenCase: (id: string) => void;
}

const DATASET_PITFALLS = [
  {
    title: "01. Mixed Planes & Sequences Inside Folders",
    body: "Mars-Shot-X combines Axial, Coronal, and Sagittal slices — plus both T1 and T2 contrasts (for example, Tr-no_1116 is T2 inside Training/notumor). Always audit contrast distribution per class so your CNN learns pathology rather than sequence shortcuts.",
    caseId: "msx-notumor-1116",
    cta: "Inspect T2 control scan",
  },
  {
    title: "02. Near-Duplicate Slice Leakage",
    body: "Public 2D brain MRI datasets often contain adjacent slices or resaved copies of the same patient. Compute perceptual hashes (pHash) or embeddings to group near-duplicates before splitting into train and validation sets.",
    caseId: "msx-glioma-0000",
    cta: "Open glioma reference",
  },
  {
    title: "03. Resolution & Dark-Border Shortcuts",
    body: "Compare Tr-noTr_0000 and Tr-no_0558: image sharpness, FOV, and curved black padding vary noticeably across scans. Crop dark outer margins and inspect Grad-CAM heatmaps to confirm the model looks inside the brain.",
    caseId: "msx-notumor-0558",
    cta: "Compare lower-res control",
  },
  {
    title: "04. Meningioma ↔ Pituitary Boundary Confusion",
    body: "Parasellar meningiomas sit directly next to the sella turcica and frequently mimic pituitary adenomas on single 2D slices. Inspect your confusion matrix carefully and check hard examples instead of trusting overall accuracy.",
    caseId: "msx-meningioma-0468",
    cta: "Study parasellar meningioma",
  },
];

export function GuideView({ cases, onOpenCase }: GuideViewProps) {
  const validCaseIds = new Set(cases.map((c) => c.id));

  return (
    <div className="h-full overflow-y-auto bg-[#090C10]">
      <div className="max-w-[1080px] mx-auto px-6 py-8 space-y-10">
        <header className="pb-6 border-b border-[#1A222E] max-w-2xl space-y-2">
          <h1 className="text-[28px] font-semibold tracking-tight text-[#F1F5F9] [text-wrap:balance]">
            Mars-Shot-X Field Guide
          </h1>
          <p className="text-[14.5px] leading-relaxed text-[#8A97AA]">
            Practical reference for distinguishing the 4 brain MRI classes, verifying sequence
            contrast, and avoiding real dataset shortcuts when training AI models.
          </p>
        </header>

        {/* 4-Class Visual Guide */}
        <section className="space-y-4">
          <h2 className="text-[18px] font-semibold text-[#F1F5F9]">
            The 4 Classes in Mars-Shot-X
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TUMOR_CLASS_GUIDE.map((item) => (
              <div
                key={item.id}
                className="p-5 rounded-lg border border-[#1E2633] bg-[#0D1118] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[15.5px] font-semibold text-[#F1F5F9]">{item.label}</h3>
                    <span className="font-mono tabular-nums text-[12px] text-cyan-300">
                      {item.count.toLocaleString()} scans
                    </span>
                  </div>
                  <p className="font-mono text-[11.5px] text-[#7E8DA3]">{item.location}</p>
                  <p className="text-[13px] leading-relaxed text-[#CBD5E1]">{item.imagingCues}</p>
                  <p className="text-[12.5px] leading-relaxed text-[#8A97AA]">{item.aiTip}</p>
                </div>
                {validCaseIds.has(item.sampleCaseId) && (
                  <button
                    type="button"
                    onClick={() => onOpenCase(item.sampleCaseId)}
                    className="inline-flex items-center gap-1 text-[12.5px] font-medium text-cyan-400 hover:text-cyan-300 self-start cursor-pointer"
                  >
                    Open {item.label} sample
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Real Dataset Pitfalls */}
        <section className="space-y-4 pt-2 border-t border-[#1A222E]">
          <h2 className="text-[18px] font-semibold text-[#F1F5F9]">
            Dataset Hygiene Pitfalls Observed in This Repo
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {DATASET_PITFALLS.map((p) => (
              <div
                key={p.title}
                className="p-5 rounded-lg border border-[#1E2633] bg-[#0D1118] flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <h3 className="text-[15px] font-semibold text-[#F1F5F9]">{p.title}</h3>
                  <p className="text-[13px] leading-relaxed text-[#9AA6B8]">{p.body}</p>
                </div>
                {validCaseIds.has(p.caseId) && (
                  <button
                    type="button"
                    onClick={() => onOpenCase(p.caseId)}
                    className="inline-flex items-center gap-1 text-[12.5px] font-medium text-cyan-400 hover:text-cyan-300 self-start cursor-pointer"
                  >
                    {p.cta}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Sequence Physics Cheat Sheet */}
        <section className="space-y-4 pt-2 border-t border-[#1A222E]">
          <div>
            <h2 className="text-[18px] font-semibold text-[#F1F5F9]">
              Sequence Contrast Cheat Sheet
            </h2>
            <p className="text-[13px] text-[#8A97AA] mt-0.5">
              Compare ventricular CSF brightness first — it instantly separates T1, T2, and FLAIR.
            </p>
          </div>
          <div className="overflow-x-auto border border-[#1E2633] rounded-lg bg-[#0D1118]">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[12px] text-[#8A97AA]">
                  <th className="py-3 px-4 font-medium">Sequence</th>
                  <th className="py-3 px-4 font-medium">CSF</th>
                  <th className="py-3 px-4 font-medium">Gray Matter</th>
                  <th className="py-3 px-4 font-medium">White Matter</th>
                  <th className="py-3 px-4 font-medium">Primary Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171E29]">
                {SEQUENCE_COLOR_GUIDE.map((row) => (
                  <tr key={row.sequence} className="hover:bg-[#121822] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-cyan-300">{row.sequence}</span>
                      <span className="text-[#7E8DA3] text-[12px] ml-2">{row.fullName}</span>
                    </td>
                    <td className="py-3 px-4 text-[#E6EDF5] whitespace-nowrap">{row.csf}</td>
                    <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">{row.grayMatter}</td>
                    <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">{row.whiteMatter}</td>
                    <td className="py-3 px-4 text-[#9AA6B8] leading-snug">{row.pathologyTip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
