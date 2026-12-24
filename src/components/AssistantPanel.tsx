import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  Loader2,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  XCircle,
  MessageSquare,
} from "lucide-react";
import type {
  AssistantSubTab,
  CaseAnnotation,
  ChatMessage,
  MriCase,
  RoiAnnotation,
  StructuredReview,
  TumorClass,
  ViewerSettings,
} from "../types/mri";
import { TUMOR_CLASS_LABELS, TUMOR_CLASS_ORDER } from "../data/cases";
import { MarkdownText } from "./MarkdownText";

interface AssistantPanelProps {
  activeCase: MriCase;
  viewerSettings: ViewerSettings;
  annotations: CaseAnnotation[];
  onDeleteAnnotation: (id: string) => void;
  onHighlightRoi: (id: string | null) => void;
  caseNote: string;
  onCaseNoteChange: (note: string) => void;
  subTab: AssistantSubTab;
  onSubTabChange: (tab: AssistantSubTab) => void;
  chatMessages: ChatMessage[];
  onChatMessagesChange: (messages: ChatMessage[]) => void;
  review: StructuredReview | null;
  onReviewChange: (review: StructuredReview | null) => void;
  onSendToLab?: () => void;
  storageLabel?: string;
}

function buildCaseMetaPayload(
  activeCase: MriCase,
  viewerSettings: ViewerSettings,
  annotations: CaseAnnotation[],
  allowReveal: boolean
) {
  return {
    datasetCode: activeCase.datasetCode,
    title: activeCase.title,
    tumorClass: activeCase.tumorClass,
    githubPath: activeCase.githubPath,
    plane: activeCase.plane,
    sequence: activeCase.sequence,
    blindMode: viewerSettings.blindMode && !allowReveal,
    windowWidth: viewerSettings.windowWidth,
    windowLevel: viewerSettings.windowLevel,
    annotations: annotations.map((a) =>
      a.type === "roi"
        ? { type: "roi", label: a.label, note: a.note, x: a.x, y: a.y, w: a.w, h: a.h }
        : { type: "measure", lengthMm: a.lengthMm }
    ),
  };
}

function attachImageSource(payload: Record<string, unknown>, activeCase: MriCase) {
  if (activeCase.localDatasetFile) {
    payload.localDatasetFile = activeCase.localDatasetFile;
  } else if (activeCase.githubPath) {
    payload.githubPath = activeCase.githubPath;
  } else if (activeCase.uploadedDataUrl && activeCase.uploadedMimeType) {
    payload.uploadedImage = {
      data: activeCase.uploadedDataUrl,
      mimeType: activeCase.uploadedMimeType,
    };
  }
}

export function AssistantPanel({
  activeCase,
  viewerSettings,
  annotations,
  onDeleteAnnotation,
  onHighlightRoi,
  caseNote,
  onCaseNoteChange,
  subTab,
  onSubTabChange,
  chatMessages,
  onChatMessagesChange,
  review,
  onReviewChange,
  onSendToLab,
  storageLabel = "Stored locally",
}: AssistantPanelProps) {
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [blindGuess, setBlindGuess] = useState<Exclude<TumorClass, "custom"> | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isStreaming]);

  useEffect(() => {
    setSelectedQuizOption(null);
    setAnalyzeError(null);
  }, [activeCase.id, review]);

  useEffect(() => {
    setBlindGuess(null);
  }, [activeCase.id, viewerSettings.blindMode]);

  const sendChatMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    onSubTabChange("chat");
    setInput("");
    setIsStreaming(true);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: Date.now() + 1,
    };

    const priorHistory = chatMessages
      .filter((m) => !m.isError && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));

    const nextBase = [...chatMessages, userMsg, placeholderMsg];
    onChatMessagesChange(nextBase);

    try {
      const payload: Record<string, unknown> = {
        message: trimmed,
        history: priorHistory,
        caseMeta: buildCaseMetaPayload(
          activeCase,
          viewerSettings,
          annotations,
          blindGuess !== null
        ),
      };
      attachImageSource(payload, activeCase);

      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${response.status})`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response stream available.");

      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.delta) {
              accumulated += parsed.delta;
              onChatMessagesChange(
                nextBase.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
              );
            }
          } catch (innerErr) {
            if (innerErr instanceof Error && innerErr.message && jsonStr.includes('"error"')) {
              throw innerErr;
            }
          }
        }
      }

      if (!accumulated.trim()) {
        onChatMessagesChange(
          nextBase.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: "No response text was returned. Please try asking again.",
                  isError: true,
                }
              : m
          )
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reach the assistant.";
      onChatMessagesChange(
        nextBase.map((m) => (m.id === assistantId ? { ...m, content: msg, isError: true } : m))
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const runStructuredReview = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);

    try {
      const payload: Record<string, unknown> = {
        caseMeta: buildCaseMetaPayload(
          activeCase,
          viewerSettings,
          annotations,
          blindGuess !== null
        ),
      };
      attachImageSource(payload, activeCase);

      const response = await fetch("/api/assistant/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Analysis failed (${response.status})`);
      }
      onReviewChange(data.review);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : "Unable to generate structured review.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleExportLabels = () => {
    const exportObj = {
      dataset: "Mars-Shot-X-Dataset",
      github_path: activeCase.githubPath || null,
      file_code: activeCase.datasetCode,
      class_label: activeCase.tumorClass,
      plane: activeCase.plane,
      sequence: activeCase.sequence,
      note: caseNote,
      annotations: annotations.map((a) =>
        a.type === "roi"
          ? {
              type: "bbox_norm_xywh",
              label: a.label,
              note: a.note,
              bbox: [
                Number(a.x.toFixed(4)),
                Number(a.y.toFixed(4)),
                Number(a.w.toFixed(4)),
                Number(a.h.toFixed(4)),
              ],
            }
          : {
              type: "distance_px",
              length_px: Math.round(a.lengthMm),
              points_norm: [
                [Number(a.x1.toFixed(4)), Number(a.y1.toFixed(4))],
                [Number(a.x2.toFixed(4)), Number(a.y2.toFixed(4))],
              ],
            }
      ),
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeCase.datasetCode.toLowerCase()}-annotations.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const askAboutRoi = (roi: RoiAnnotation) => {
    const prompt = `Review my ROI box labeled "${roi.label}" (x=${roi.x.toFixed(2)}, y=${roi.y.toFixed(
      2
    )}, w=${roi.w.toFixed(2)}, h=${roi.h.toFixed(2)})${
      roi.note ? ` — note: "${roi.note}"` : ""
    }. Am I localizing the right structure/finding, and how tight should my bounding box be for training or Grad-CAM auditing?`;
    sendChatMessage(prompt);
  };

  const roiCount = annotations.length;
  const classDisplay =
    activeCase.tumorClass === "custom" ? "Upload" : TUMOR_CLASS_LABELS[activeCase.tumorClass];
  const showBlindQuiz = viewerSettings.blindMode && activeCase.tumorClass !== "custom";

  return (
    <aside className="flex flex-col h-full min-h-0 border-l border-[#1C2430] bg-[#0D1118]">
      {/* Assistant Header & Segmented Tabs */}
      <div className="shrink-0 px-4 pt-3.5 pb-3 border-b border-[#1A222E]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-semibold text-[#F1F5F9] truncate">
              Review Assistant
            </h2>
            <p className="text-[11.5px] text-[#7E8DA3] truncate">
              {activeCase.datasetCode} ·{" "}
              {viewerSettings.blindMode ? "Blind Practice" : classDisplay}
            </p>
          </div>
          {subTab === "chat" && chatMessages.length > 0 && (
            <button
              type="button"
              onClick={() => onChatMessagesChange([])}
              className="text-[11.5px] text-[#7E8DA3] hover:text-[#E2E8F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#070A0E] border border-[#1E2633]">
          <button
            type="button"
            onClick={() => onSubTabChange("chat")}
            className={`py-1.5 text-[12px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "chat"
                ? "bg-[#1A2331] text-[#F1F5F9]"
                : "text-[#8A97AA] hover:text-[#D5DFE9]"
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => onSubTabChange("review")}
            className={`py-1.5 text-[12px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "review"
                ? "bg-[#1A2331] text-[#F1F5F9]"
                : "text-[#8A97AA] hover:text-[#D5DFE9]"
            }`}
          >
            Review
          </button>
          <button
            type="button"
            onClick={() => onSubTabChange("notes")}
            className={`py-1.5 text-[12px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "notes"
                ? "bg-[#1A2331] text-[#F1F5F9]"
                : "text-[#8A97AA] hover:text-[#D5DFE9]"
            }`}
          >
            Notes{roiCount > 0 ? ` (${roiCount})` : ""}
          </button>
        </div>
      </div>

      {/* Blind Study Mode 4-Class Quick Quiz */}
      {showBlindQuiz && (
        <div className="shrink-0 px-4 py-3 border-b border-[#1A222E] bg-[#0B1017] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-semibold text-amber-300">
              Blind Classification Quiz
            </p>
            {blindGuess && (
              <span className="font-mono text-[10.5px] text-[#9AA6B8]">
                Label: {classDisplay}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {TUMOR_CLASS_ORDER.map((cls) => {
              const isPicked = blindGuess === cls;
              const isTrue = activeCase.tumorClass === cls;
              let style =
                "border-[#232C3B] bg-[#0E131B] text-[#CBD5E1] hover:border-cyan-500/40";
              if (blindGuess && isTrue) {
                style = "border-emerald-500/50 bg-emerald-950/40 text-emerald-200";
              } else if (blindGuess && isPicked && !isTrue) {
                style = "border-rose-500/50 bg-rose-950/40 text-rose-200";
              }
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setBlindGuess(cls)}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium rounded border transition-colors cursor-pointer ${style}`}
                >
                  {blindGuess && isTrue && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  {blindGuess && isPicked && !isTrue && <XCircle className="w-3.5 h-3.5 text-rose-400" />}
                  {TUMOR_CLASS_LABELS[cls]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CHAT TAB */}
      {subTab === "chat" && (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {chatMessages.length === 0 ? (
              <div className="space-y-4">
                <div>
                  <p className="text-[13px] font-medium text-[#E6EDF5] mb-1">
                    {viewerSettings.blindMode ? "Unlabeled Practice Scan" : activeCase.title}
                  </p>
                  <p className="text-[12.5px] leading-relaxed text-[#8A97AA]">
                    {viewerSettings.blindMode
                      ? "Inspect the slice first, pick a class guess above, or ask the assistant for visual clues without spoiling the folder label."
                      : activeCase.teachingGoal}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#1A222E]">
                  <p className="text-[11.5px] font-medium text-[#7E8DA3] mb-2">
                    Try asking about this slice
                  </p>
                  <div className="space-y-1.5">
                    {(viewerSettings.blindMode
                      ? [
                          "Give me visual clues about whether a lesion is present, without naming the class.",
                          "What imaging plane and contrast weighting does this slice appear to use?",
                          "Which region should I inspect most closely to distinguish tumor classes?",
                        ]
                      : activeCase.suggestedPrompts
                    ).map((prompt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => sendChatMessage(prompt)}
                        className="w-full text-left px-3 py-2 text-[12.5px] leading-snug text-[#CBD5E1] bg-[#11161F] hover:bg-[#17202D] border border-[#1E2633] hover:border-cyan-500/35 rounded-md transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#1A222E]">
                  <p className="text-[11.5px] text-[#64748B] leading-relaxed">
                    Educational review assistant for the Mars-Shot-X Dataset — not intended for
                    clinical diagnosis.
                  </p>
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "user"
                      ? "ml-6 bg-[#16202E] border border-[#243247] rounded-md px-3.5 py-2.5 text-[13px] leading-relaxed text-[#F1F5F9]"
                      : msg.isError
                      ? "bg-[#1F1215] border border-rose-500/30 rounded-md px-3.5 py-2.5 text-[12.5px] text-rose-200"
                      : "pb-3 border-b border-[#18202B] last:border-b-0"
                  }
                >
                  {msg.role === "assistant" && !msg.isError ? (
                    msg.content ? (
                      <MarkdownText content={msg.content} />
                    ) : (
                      <div className="flex items-center gap-2 text-[12.5px] text-[#8A97AA]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                        Inspecting scan slice...
                      </div>
                    )
                  ) : (
                    msg.content
                  )}
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendChatMessage(input);
            }}
            className="shrink-0 p-3 border-t border-[#1A222E] bg-[#0B0F15]"
          >
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendChatMessage(input);
                  }
                }}
                placeholder="Ask about anatomy, tumor cues, or AI preprocessing..."
                className="flex-1 resize-none px-3 py-2 text-[13px] bg-[#070A0E] border border-[#232C3B] rounded-md text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-cyan-400 leading-snug"
              />
              <button
                type="submit"
                disabled={isStreaming || !input.trim()}
                aria-label="Send message"
                className="h-10 w-10 shrink-0 flex items-center justify-center rounded-md bg-cyan-400 hover:bg-cyan-300 disabled:bg-[#1C2430] disabled:text-[#64748B] text-[#061016] transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {isStreaming ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STRUCTURED REVIEW TAB */}
      {subTab === "review" && (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12.5px] text-[#8A97AA]">
              Generate a structured radiology & ML review of this slice.
            </p>
            <button
              type="button"
              onClick={runStructuredReview}
              disabled={isAnalyzing}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-[#061016] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing
                </>
              ) : review ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-run
                </>
              ) : (
                "Analyze Slice"
              )}
            </button>
          </div>

          {analyzeError && (
            <div className="p-3 rounded-md border border-rose-500/30 bg-[#1F1215] text-[12.5px] text-rose-200">
              {analyzeError}
            </div>
          )}

          {!review && !isAnalyzing && !analyzeError && (
            <div className="p-4 rounded-md border border-[#1E2633] bg-[#0B0F15] space-y-2.5 text-[12.5px] text-[#8A97AA]">
              <p className="font-medium text-[#CBD5E1]">What the structured review includes:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Apparent plane & contrast weighting verification</li>
                <li>Region-by-region visual observations</li>
                <li>Educational differential considerations</li>
                <li>Mars-Shot-X preprocessing, model & metric notes</li>
                <li>A quick multiple-choice self-check question</li>
              </ul>
            </div>
          )}

          {isAnalyzing && (
            <div className="p-6 rounded-md border border-[#1E2633] bg-[#0B0F15] flex flex-col items-center gap-2.5 text-center">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
              <p className="text-[13px] font-medium text-[#E6EDF5]">
                Reviewing {activeCase.datasetCode}
              </p>
              <p className="text-[12px] text-[#7E8DA3]">
                Checking anatomical landmarks, signal patterns, and ML pipeline notes.
              </p>
            </div>
          )}

          {review && !isAnalyzing && (
            <div className="space-y-5">
              <section className="space-y-1.5">
                <h3 className="text-[12px] font-semibold text-[#9AA6B8]">Educational Impression</h3>
                <p className="text-[13px] leading-relaxed text-[#E6EDF5]">{review.summary}</p>
                <p className="text-[12px] text-[#7E8DA3]">{review.sequenceCheck}</p>
              </section>

              <section className="pt-4 border-t border-[#1A222E] space-y-2.5">
                <h3 className="text-[12px] font-semibold text-[#9AA6B8]">Key Observations</h3>
                <div className="space-y-2.5">
                  {review.observations.map((obs, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-md border border-[#1E2633] bg-[#0B0F15] space-y-1"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[13px] font-medium text-[#F1F5F9]">{obs.region}</span>
                        <span className="font-mono text-[11px] text-cyan-300 shrink-0">
                          {obs.signalPattern}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#CBD5E1] leading-snug">{obs.finding}</p>
                      <p className="text-[12px] text-[#7E8DA3] leading-snug">{obs.teachingPoint}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="pt-4 border-t border-[#1A222E] space-y-2">
                <h3 className="text-[12px] font-semibold text-[#9AA6B8]">
                  Study Differentials (Non-diagnostic)
                </h3>
                <ul className="space-y-2">
                  {review.differentialConsiderations.map((diff, i) => (
                    <li key={i} className="text-[12.5px] leading-relaxed">
                      <span className="font-medium text-[#E6EDF5]">{diff.entity}</span>
                      <span className="text-[#64748B]"> — </span>
                      <span className="text-[#9AA6B8]">{diff.reasoning}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="pt-4 border-t border-[#1A222E] space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[12px] font-semibold text-[#9AA6B8]">AI Pipeline Guidance</h3>
                  {onSendToLab && (
                    <button
                      type="button"
                      onClick={onSendToLab}
                      className="text-[11.5px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      Open AI Lab →
                    </button>
                  )}
                </div>
                <dl className="space-y-2 text-[12.5px]">
                  <div>
                    <dt className="text-[#7E8DA3] font-medium">Preprocessing</dt>
                    <dd className="text-[#CBD5E1] leading-snug">
                      {review.aiPipelineNotes.preprocessing}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7E8DA3] font-medium">Model Architecture</dt>
                    <dd className="text-[#CBD5E1] leading-snug">
                      {review.aiPipelineNotes.modelChoice}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7E8DA3] font-medium">Augmentation Caution</dt>
                    <dd className="text-amber-200/90 leading-snug">
                      {review.aiPipelineNotes.augmentationWarning}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7E8DA3] font-medium">Evaluation Metric</dt>
                    <dd className="text-[#CBD5E1] leading-snug">
                      {review.aiPipelineNotes.evaluationMetric}
                    </dd>
                  </div>
                </dl>
              </section>

              {review.learningCheckpoint && (
                <section className="pt-4 border-t border-[#1A222E] space-y-2.5">
                  <h3 className="text-[12px] font-semibold text-[#9AA6B8]">Quick Check</h3>
                  <p className="text-[13px] text-[#F1F5F9] leading-snug">
                    {review.learningCheckpoint.question}
                  </p>
                  <div className="space-y-1.5">
                    {review.learningCheckpoint.options.map((opt, idx) => {
                      const answered = selectedQuizOption !== null;
                      const isPicked = selectedQuizOption === idx;
                      const isCorrect = idx === review.learningCheckpoint.correctIndex;
                      let style =
                        "border-[#1E2633] bg-[#0B0F15] text-[#CBD5E1] hover:border-[#324258]";
                      if (answered && isCorrect) {
                        style = "border-emerald-500/50 bg-emerald-950/35 text-emerald-200";
                      } else if (answered && isPicked && !isCorrect) {
                        style = "border-rose-500/50 bg-rose-950/35 text-rose-200";
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedQuizOption(idx)}
                          className={`w-full text-left flex items-start gap-2 px-3 py-2 text-[12.5px] rounded-md border transition-colors cursor-pointer ${style}`}
                        >
                          {answered && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          )}
                          {answered && isPicked && !isCorrect && (
                            <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {selectedQuizOption !== null && (
                    <p className="text-[12px] leading-relaxed text-[#9AA6B8] bg-[#0B0F15] border border-[#1E2633] rounded-md p-2.5">
                      {review.learningCheckpoint.explanation}
                    </p>
                  )}
                </section>
              )}

              {review.suggestedPrompts?.length > 0 && (
                <section className="pt-4 border-t border-[#1A222E] space-y-2">
                  <h3 className="text-[12px] font-semibold text-[#9AA6B8]">Follow-up Questions</h3>
                  <div className="space-y-1.5">
                    {review.suggestedPrompts.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => sendChatMessage(p)}
                        className="w-full text-left px-3 py-2 text-[12px] text-cyan-200 bg-[#0B0F15] hover:bg-[#131C28] border border-[#1E2633] rounded-md transition-colors cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* ANNOTATIONS & NOTES TAB */}
      {subTab === "notes" && (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[#F1F5F9]">Saved Annotations</h3>
              <p className="text-[11.5px] text-[#7E8DA3]">
                {storageLabel} · sent automatically with chat questions
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportLabels}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium border border-[#243041] bg-[#0B0F15] hover:bg-[#141C27] text-[#CBD5E1] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>

          {annotations.length === 0 ? (
            <div className="p-4 rounded-md border border-[#1E2633] bg-[#0B0F15] text-[12.5px] text-[#8A97AA] leading-relaxed">
              No regions marked yet. Select <span className="text-[#E6EDF5]">ROI Box</span> or{" "}
              <span className="text-[#E6EDF5]">Measure</span> in the viewer toolbar and drag across
              the MRI slice to label findings for training or AI feedback.
            </div>
          ) : (
            <div className="space-y-2">
              {annotations.map((ann) =>
                ann.type === "roi" ? (
                  <div
                    key={ann.id}
                    onMouseEnter={() => onHighlightRoi(ann.id)}
                    onMouseLeave={() => onHighlightRoi(null)}
                    className="p-3 rounded-md border border-[#1E2633] hover:border-cyan-500/40 bg-[#0B0F15] space-y-2 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#F1F5F9] truncate">
                          {ann.label}
                        </p>
                        <p className="font-mono tabular-nums text-[11px] text-[#7E8DA3]">
                          x:{ann.x.toFixed(2)} y:{ann.y.toFixed(2)} w:{ann.w.toFixed(2)} h:
                          {ann.h.toFixed(2)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(ann.id)}
                        aria-label={`Delete ${ann.label}`}
                        className="p-1 text-[#64748B] hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {ann.note && <p className="text-[12px] text-[#CBD5E1]">{ann.note}</p>}
                    <button
                      type="button"
                      onClick={() => askAboutRoi(ann)}
                      className="flex items-center gap-1.5 text-[11.5px] font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" />
                      Ask assistant about this ROI
                    </button>
                  </div>
                ) : (
                  <div
                    key={ann.id}
                    className="px-3 py-2.5 rounded-md border border-[#1E2633] bg-[#0B0F15] flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-[12.5px] font-medium text-amber-300">Pixel span</p>
                      <p className="font-mono tabular-nums text-[12px] text-[#CBD5E1]">
                        {Math.round(ann.lengthMm)} px
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(ann.id)}
                      aria-label="Delete measurement"
                      className="p-1 text-[#64748B] hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              )}
            </div>
          )}

          <div className="pt-4 border-t border-[#1A222E] space-y-2">
            <label htmlFor="case-note" className="block text-[12.5px] font-semibold text-[#CBD5E1]">
              Personal Study Notes
            </label>
            <textarea
              id="case-note"
              rows={5}
              value={caseNote}
              onChange={(e) => onCaseNoteChange(e.target.value)}
              placeholder="Record observations, preprocessing ideas, or questions for your team..."
              className="w-full px-3 py-2 text-[12.5px] bg-[#070A0E] border border-[#232C3B] rounded-md text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-cyan-400 leading-relaxed resize-y"
            />
          </div>
        </div>
      )}
    </aside>
  );
}
