import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { datasetItemToMriCase, FEATURED_DATASET_CASES } from "./data/cases";
import type {
  ActiveTab,
  AssistantSubTab,
  CaseAnnotation,
  ChatMessage,
  DatasetIndexItem,
  MriCase,
  StructuredReview,
  TumorClass,
  ViewerSettings,
} from "./types/mri";
import { useAuth } from "./context/AuthContext";
import {
  deleteAnnotationFromFirestore,
  loadUserAnnotations,
  loadUserCaseNotes,
  saveAnnotationToFirestore,
  saveCaseNoteToFirestore,
} from "./lib/firestoreStore";
import { TopBar } from "./components/TopBar";
import { CaseRail } from "./components/CaseRail";
import { MriCanvas } from "./components/MriCanvas";
import { AssistantPanel } from "./components/AssistantPanel";
import { DatasetView } from "./components/DatasetView";
import { AiLabView } from "./components/AiLabView";
import { GuideView } from "./components/GuideView";
import { LoginPage } from "./components/LoginPage";

const STORAGE_KEYS = {
  annotations: "atlasmri_annotations_v2",
  notes: "atlasmri_notes_v2",
};

const DEFAULT_VIEWER_SETTINGS: ViewerSettings = {
  windowWidth: 100,
  windowLevel: 0,
  colormap: "grayscale",
  zoom: 1,
  panX: 0,
  panY: 0,
  flipHorizontal: false,
  showOrientation: true,
  showAnnotations: true,
  showReferenceRoi: false,
  tool: "pan",
  blindMode: false,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const { user, authReady, profileReady, isGuest } = useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTab>("viewer");
  const [assistantSubTab, setAssistantSubTab] = useState<AssistantSubTab>("chat");
  const [extraCases, setExtraCases] = useState<MriCase[]>([]);
  const [activeCaseId, setActiveCaseId] = useState<string>(FEATURED_DATASET_CASES[0].id);
  const [viewerSettings, setViewerSettings] = useState<ViewerSettings>(DEFAULT_VIEWER_SETTINGS);
  const [highlightedRoiId, setHighlightedRoiId] = useState<string | null>(null);
  const [isPickingRandom, setIsPickingRandom] = useState(false);

  const [annotationsByCase, setAnnotationsByCase] = useState<Record<string, CaseAnnotation[]>>(() =>
    readStorage(STORAGE_KEYS.annotations, {})
  );
  const [notesByCase, setNotesByCase] = useState<Record<string, string>>(() =>
    readStorage(STORAGE_KEYS.notes, {})
  );
  const [chatsByCase, setChatsByCase] = useState<Record<string, ChatMessage[]>>({});
  const [reviewsByCase, setReviewsByCase] = useState<Record<string, StructuredReview | null>>({});

  const noteSaveTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!authReady || !user || !profileReady) {
      if (authReady && !user && isGuest) {
        setAnnotationsByCase(readStorage(STORAGE_KEYS.annotations, {}));
        setNotesByCase(readStorage(STORAGE_KEYS.notes, {}));
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const [cloudAnnotations, cloudNotes] = await Promise.all([
          loadUserAnnotations(user.uid),
          loadUserCaseNotes(user.uid),
        ]);
        if (!cancelled) {
          setAnnotationsByCase(cloudAnnotations);
          setNotesByCase(cloudNotes);
        }
      } catch (err) {
        console.error("Failed to load saved workspace data:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, profileReady, isGuest]);

  useEffect(() => {
    if (user || !isGuest) return;
    try {
      localStorage.setItem(STORAGE_KEYS.annotations, JSON.stringify(annotationsByCase));
    } catch {
      // ignore storage quota errors
    }
  }, [annotationsByCase, user, isGuest]);

  useEffect(() => {
    if (user || !isGuest) return;
    try {
      localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notesByCase));
    } catch {
      // ignore storage quota errors
    }
  }, [notesByCase, user, isGuest]);

  useEffect(() => {
    const timers = noteSaveTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const allCases = useMemo(() => [...extraCases, ...FEATURED_DATASET_CASES], [extraCases]);
  const activeCase = useMemo(
    () => allCases.find((c) => c.id === activeCaseId) || allCases[0],
    [allCases, activeCaseId]
  );

  const annotationCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [caseId, list] of Object.entries(annotationsByCase)) {
      counts[caseId] = list.length;
    }
    return counts;
  }, [annotationsByCase]);

  const handleSelectCase = (id: string) => {
    setActiveCaseId(id);
    setViewerSettings((prev) => ({
      ...DEFAULT_VIEWER_SETTINGS,
      showOrientation: prev.showOrientation,
      showAnnotations: prev.showAnnotations,
      blindMode: prev.blindMode,
    }));
    setHighlightedRoiId(null);
  };

  const handleOpenCaseInViewer = (id: string) => {
    handleSelectCase(id);
    setActiveTab("viewer");
  };

  const handleOpenDatasetItem = (item: DatasetIndexItem) => {
    const mapped = datasetItemToMriCase(item);
    const alreadyExists =
      FEATURED_DATASET_CASES.some((c) => c.id === mapped.id) ||
      extraCases.some((c) => c.id === mapped.id);
    if (!alreadyExists) {
      setExtraCases((prev) => [mapped, ...prev.slice(0, 19)]);
    }
    handleSelectCase(mapped.id);
    setActiveTab("viewer");
  };

  const handlePickRandom = async (cls: "all" | Exclude<TumorClass, "custom">) => {
    if (isPickingRandom) return;
    setIsPickingRandom(true);
    try {
      const params = new URLSearchParams({ random: "true", class: cls });
      const res = await fetch(`/api/dataset/index?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.item) {
        handleOpenDatasetItem(json.item as DatasetIndexItem);
      }
    } catch (err) {
      console.error("Failed to fetch random scan:", err);
    } finally {
      setIsPickingRandom(false);
    }
  };

  const handleUpdateSettings = (patch: Partial<ViewerSettings>) => {
    setViewerSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleAddAnnotation = (ann: CaseAnnotation) => {
    setAnnotationsByCase((prev) => ({
      ...prev,
      [ann.caseId]: [...(prev[ann.caseId] || []), ann],
    }));
    if (user && profileReady && !ann.caseId.startsWith("upload-")) {
      saveAnnotationToFirestore(user.uid, ann).catch((err) => {
        console.error("Failed to save annotation:", err);
      });
    }
  };

  const handleDeleteAnnotation = (id: string) => {
    setAnnotationsByCase((prev) => ({
      ...prev,
      [activeCase.id]: (prev[activeCase.id] || []).filter((a) => a.id !== id),
    }));
    if (user && profileReady && !activeCase.id.startsWith("upload-")) {
      deleteAnnotationFromFirestore(user.uid, id).catch((err) => {
        console.error("Failed to delete annotation:", err);
      });
    }
  };

  const handleCaseNoteChange = (note: string) => {
    const targetCaseId = activeCase.id;
    setNotesByCase((prev) => ({ ...prev, [targetCaseId]: note }));

    if (user && profileReady && !targetCaseId.startsWith("upload-")) {
      const existingTimer = noteSaveTimersRef.current[targetCaseId];
      if (existingTimer) window.clearTimeout(existingTimer);
      noteSaveTimersRef.current[targetCaseId] = window.setTimeout(() => {
        saveCaseNoteToFirestore(user.uid, targetCaseId, note).catch((err) => {
          console.error("Failed to save case note:", err);
        });
      }, 1200);
    }
  };

  const handleUploadFile = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Uploaded Scan";
      const newCase: MriCase = {
        id: `upload-${Date.now()}`,
        datasetCode: `LOCAL-${String(extraCases.filter((c) => c.isUploaded).length + 1).padStart(3, "0")}`,
        title: cleanName,
        tumorClass: "custom",
        plane: "Auto",
        sequence: "Auto",
        split: "test",
        difficulty: "Intermediate",
        imageUrl: dataUrl,
        isUploaded: true,
        uploadedDataUrl: dataUrl,
        uploadedMimeType: file.type,
        teachingGoal:
          "Ask the review assistant to identify apparent plane, contrast weighting, and compare visual features against the 4 Mars-Shot-X classes.",
        keyStructures: ["Cortical gray/white matter", "Ventricular CSF", "Midline structures"],
        aiTaskRecommendation:
          "Run a structured review or draw ROI boxes on regions of interest to test your model hypotheses.",
        suggestedPrompts: [
          "What MRI plane and sequence contrast does this uploaded slice appear to be?",
          "Walk me through the visible anatomy and any notable asymmetry.",
          "Which Mars-Shot-X class features should I compare this slice against?",
        ],
      };
      setExtraCases((prev) => [newCase, ...prev]);
      setActiveCaseId(newCase.id);
      setViewerSettings({ ...DEFAULT_VIEWER_SETTINGS, blindMode: false });
      setActiveTab("viewer");
      setAssistantSubTab("chat");
    };
    reader.readAsDataURL(file);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#090C10] text-[#9AA6B8] flex items-center justify-center gap-2.5">
        <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
        <span className="text-[13.5px]">Loading AtlasMRI...</span>
      </div>
    );
  }

  if (!user && !isGuest) {
    return <LoginPage />;
  }

  const storageLabel = user ? "Synced to your account" : "Stored locally in browser";

  return (
    <div className="h-screen flex flex-col bg-[#090C10] text-[#E6EDF5] overflow-hidden">
      <TopBar activeTab={activeTab} onTabChange={setActiveTab} onUploadFile={handleUploadFile} />

      <main className="flex-1 min-h-0 overflow-hidden">
        {activeTab === "viewer" && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-[264px_1fr_390px] xl:grid-cols-[268px_1fr_420px] min-h-0 overflow-y-auto lg:overflow-hidden">
            <div className="hidden lg:flex min-h-0 h-full">
              <CaseRail
                cases={allCases}
                activeCaseId={activeCase.id}
                onSelectCase={handleSelectCase}
                annotationCounts={annotationCounts}
                onUploadFile={handleUploadFile}
                blindMode={viewerSettings.blindMode}
                onToggleBlindMode={() =>
                  handleUpdateSettings({
                    blindMode: !viewerSettings.blindMode,
                    showReferenceRoi: false,
                  })
                }
                onPickRandom={handlePickRandom}
                isPickingRandom={isPickingRandom}
              />
            </div>

            <div className="lg:hidden flex gap-2 overflow-x-auto px-3 py-2 border-b border-[#1C2430] bg-[#0B0F15] shrink-0">
              {allCases.map((c, idx) => {
                const isSelected = c.id === activeCase.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCase(c.id)}
                    className={`px-3 py-1.5 rounded text-[12px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      isSelected
                        ? "border-cyan-400/60 bg-[#131E2B] text-cyan-300"
                        : "border-[#1E2633] bg-[#0D1118] text-[#9AA6B8]"
                    }`}
                  >
                    {viewerSettings.blindMode ? `Scan #${idx + 1}` : c.datasetCode}
                  </button>
                );
              })}
            </div>

            <div className="min-h-[480px] lg:min-h-0 h-full flex flex-col">
              <MriCanvas
                activeCase={activeCase}
                settings={viewerSettings}
                onSettingsChange={handleUpdateSettings}
                annotations={annotationsByCase[activeCase.id] || []}
                onAddAnnotation={handleAddAnnotation}
                highlightedRoiId={highlightedRoiId}
              />
            </div>

            <div className="min-h-[520px] lg:min-h-0 h-full flex flex-col">
              <AssistantPanel
                activeCase={activeCase}
                viewerSettings={viewerSettings}
                annotations={annotationsByCase[activeCase.id] || []}
                onDeleteAnnotation={handleDeleteAnnotation}
                onHighlightRoi={setHighlightedRoiId}
                caseNote={notesByCase[activeCase.id] || ""}
                onCaseNoteChange={handleCaseNoteChange}
                subTab={assistantSubTab}
                onSubTabChange={setAssistantSubTab}
                chatMessages={chatsByCase[activeCase.id] || []}
                onChatMessagesChange={(msgs) =>
                  setChatsByCase((prev) => ({ ...prev, [activeCase.id]: msgs }))
                }
                review={reviewsByCase[activeCase.id] || null}
                onReviewChange={(rev) =>
                  setReviewsByCase((prev) => ({ ...prev, [activeCase.id]: rev }))
                }
                onSendToLab={() => setActiveTab("lab")}
                storageLabel={storageLabel}
              />
            </div>
          </div>
        )}

        {activeTab === "dataset" && (
          <DatasetView
            onOpenDatasetItem={handleOpenDatasetItem}
            onPickRandom={handlePickRandom}
            isPickingRandom={isPickingRandom}
          />
        )}

        {activeTab === "lab" && (
          <AiLabView
            cases={allCases}
            activeCaseId={activeCase.id}
            onSelectCase={handleSelectCase}
          />
        )}

        {activeTab === "guide" && (
          <GuideView cases={allCases} onOpenCase={handleOpenCaseInViewer} />
        )}
      </main>
    </div>
  );
}
