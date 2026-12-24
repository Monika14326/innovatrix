import React, { useEffect, useState } from "react";
import {
  Download,
  ArrowUpRight,
  ExternalLink,
  Search,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import type { DatasetIndexItem, DatasetIndexResponse, TumorClass } from "../types/mri";
import {
  MARS_DATASET_REPO_URL,
  TUMOR_CLASS_LABELS,
  TUMOR_CLASS_ORDER,
} from "../data/cases";

interface DatasetViewProps {
  onOpenDatasetItem: (item: DatasetIndexItem) => void;
  onPickRandom: (cls: "all" | Exclude<TumorClass, "custom">) => Promise<void>;
  isPickingRandom: boolean;
}

const DEFAULT_COUNTS: Record<Exclude<TumorClass, "custom">, number> = {
  glioma: 1321,
  meningioma: 1339,
  notumor: 1595,
  pituitary: 1457,
};

export function DatasetView({
  onOpenDatasetItem,
  onPickRandom,
  isPickingRandom,
}: DatasetViewProps) {
  const [classFilter, setClassFilter] = useState<"all" | Exclude<TumorClass, "custom">>("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DatasetIndexResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams({
      class: classFilter,
      page: String(page),
      pageSize: "24",
    });
    if (searchQuery) params.set("search", searchQuery);

    fetch(`/api/dataset/index?${params.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `Failed (${res.status})`);
        return json as DatasetIndexResponse;
      })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load dataset index.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [classFilter, searchQuery, page]);

  const counts = data?.counts || DEFAULT_COUNTS;
  const totalCount = data?.totalCount || Object.values(counts).reduce((a, b) => a + b, 0);
  const maxClassCount = Math.max(...Object.values(counts), 1);

  return (
    <div className="h-full overflow-y-auto bg-[#090C10]">
      <div className="max-w-[1240px] mx-auto px-6 py-8 space-y-7">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#1A222E]">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-[28px] font-semibold tracking-tight text-[#F1F5F9] [text-wrap:balance]">
              Mars-Shot-X Brain MRI Dataset
            </h1>
            <p className="text-[14px] leading-relaxed text-[#8A97AA]">
              Browse, search, and open any of the{" "}
              <span className="font-mono tabular-nums text-[#CBD5E1]">
                {totalCount.toLocaleString()}
              </span>{" "}
              real MRI scans directly from{" "}
              <a
                href={MARS_DATASET_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
              >
                Sanvitha174/Mars-Shot-X-Dataset-
                <ExternalLink className="w-3 h-3" />
              </a>
              . Every scan loads through a same-origin proxy for live Window/Level inspection and AI
              review.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onPickRandom(classFilter)}
              disabled={isPickingRandom}
              className="flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPickingRandom ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Shuffle className="w-3.5 h-3.5" />
              )}
              Random Scan
            </button>
            <a
              href="/api/dataset/manifest"
              download="mars-shot-x-manifest.json"
              className="flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium text-[#E6EDF5] bg-[#131922] hover:bg-[#1B2432] border border-[#243041] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Manifest JSON
            </a>
          </div>
        </div>

        {/* Real Class Distribution Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pb-6 border-b border-[#1A222E]">
          {TUMOR_CLASS_ORDER.map((cls) => {
            const count = counts[cls] || 0;
            const pct = totalCount > 0 ? ((count / totalCount) * 100).toFixed(1) : "0.0";
            const barWidth = `${Math.round((count / maxClassCount) * 100)}%`;
            const active = classFilter === cls;
            return (
              <button
                key={cls}
                type="button"
                onClick={() => {
                  setClassFilter(active ? "all" : cls);
                  setPage(1);
                }}
                className={`text-left space-y-2 p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? "border-cyan-400/60 bg-[#101926]"
                    : "border-[#1C2430] bg-[#0D1118] hover:border-[#2C394E]"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-medium text-[#E6EDF5]">
                    {TUMOR_CLASS_LABELS[cls]}
                  </span>
                  <span className="font-mono tabular-nums text-[11.5px] text-[#7E8DA3]">{pct}%</span>
                </div>
                <p className="font-mono tabular-nums text-[22px] font-semibold text-[#F1F5F9]">
                  {count.toLocaleString()}
                </p>
                <div className="h-1.5 rounded-full bg-[#19212E] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${active ? "bg-cyan-400" : "bg-cyan-500/65"}`}
                    style={{ width: barWidth }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#0E131B] border border-[#1E2633] overflow-x-auto">
            {(["all", ...TUMOR_CLASS_ORDER] as const).map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => {
                  setClassFilter(cls);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-[12px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  classFilter === cls
                    ? "bg-[#1C2634] text-cyan-300"
                    : "text-[#8A97AA] hover:text-[#E2E8F0]"
                }`}
              >
                {cls === "all" ? "All Classes" : TUMOR_CLASS_LABELS[cls]}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search filename (e.g., Tr-gl_0462)"
              className="w-full pl-8 pr-3 py-1.5 text-[12.5px] bg-[#0D1118] border border-[#232C3B] rounded-md text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {data?.source === "local-fallback" && (
          <div className="px-4 py-2.5 rounded-md border border-amber-500/30 bg-amber-950/25 text-[12.5px] text-amber-200">
            Showing the 12 bundled sample scans while the live GitHub index is temporarily
            unreachable.
          </div>
        )}

        {error && (
          <div className="p-4 rounded-md border border-rose-500/30 bg-[#1F1215] text-[13px] text-rose-200">
            {error}
          </div>
        )}

        {/* Grid */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center gap-2.5 text-[#7E8DA3]">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <p className="text-[13px]">Loading scans from Mars-Shot-X Dataset...</p>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="py-12 text-center border border-[#1E2633] rounded-lg bg-[#0D1118]">
            <p className="text-[14px] text-[#CBD5E1]">No scans match that filter.</p>
            <button
              type="button"
              onClick={() => {
                setClassFilter("all");
                setSearchInput("");
              }}
              className="mt-3 text-[12.5px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {data.items.map((item) => (
                <article
                  key={item.path}
                  onClick={() => onOpenDatasetItem(item)}
                  className="group flex flex-col border border-[#1C2430] hover:border-cyan-500/50 bg-[#0D1118] rounded-md overflow-hidden transition-colors cursor-pointer"
                >
                  <div className="aspect-square bg-[#040608] overflow-hidden relative">
                    <img
                      src={item.imageUrl}
                      alt={`${TUMOR_CLASS_LABELS[item.tumorClass]} — ${item.fileName}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="px-2.5 py-2 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-cyan-300 truncate">
                        {TUMOR_CLASS_LABELS[item.tumorClass]}
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-[#64748B] group-hover:text-cyan-300 shrink-0" />
                    </div>
                    <p className="font-mono text-[10.5px] text-[#8A97AA] truncate">
                      {item.fileName}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1A222E] text-[12.5px]">
              <p className="font-mono tabular-nums text-[#7E8DA3]">
                Showing {(data.page - 1) * data.pageSize + 1}–
                {Math.min(data.page * data.pageSize, data.totalFiltered)} of{" "}
                {data.totalFiltered.toLocaleString()} scans
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#243041] bg-[#0D1118] hover:bg-[#151D29] disabled:opacity-40 text-[#CBD5E1] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <span className="font-mono tabular-nums text-[#CBD5E1] px-2">
                  Page {data.page} / {data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#243041] bg-[#0D1118] hover:bg-[#151D29] disabled:opacity-40 text-[#CBD5E1] cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
