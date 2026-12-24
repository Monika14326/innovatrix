export type ActiveTab = "viewer" | "dataset" | "lab" | "guide";

export type AssistantSubTab = "chat" | "review" | "notes";

export type MriPlane = "Axial" | "Sagittal" | "Coronal" | "Auto";

export type MriSequence = "T1" | "T1+C" | "T2" | "FLAIR" | "DWI" | "Auto";

export type TumorClass = "glioma" | "meningioma" | "notumor" | "pituitary" | "custom";

export type DatasetSplit = "train" | "val" | "test";

export type ColormapId = "grayscale" | "inverted" | "viridis" | "thermal";

export type ViewerTool = "pan" | "roi" | "measure";

export interface ReferenceRoi {
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  label: string;
  description: string;
}

export interface MriCase {
  id: string;
  datasetCode: string;
  title: string;
  tumorClass: TumorClass;
  plane: MriPlane;
  sequence: MriSequence;
  split: DatasetSplit;
  difficulty: "Intro" | "Intermediate" | "Advanced";
  imageUrl: string;
  localDatasetFile?: string;
  githubPath?: string;
  isUploaded?: boolean;
  isFeatured?: boolean;
  uploadedDataUrl?: string;
  uploadedMimeType?: string;
  teachingGoal: string;
  keyStructures: string[];
  aiTaskRecommendation: string;
  suggestedPrompts: string[];
  referenceRoi?: ReferenceRoi;
}

export interface DatasetIndexItem {
  path: string;
  fileName: string;
  tumorClass: Exclude<TumorClass, "custom">;
  localDatasetFile?: string;
  imageUrl: string;
}

export interface DatasetIndexResponse {
  source: "github" | "local-fallback";
  repoUrl: string;
  totalCount: number;
  counts: Record<Exclude<TumorClass, "custom">, number>;
  page: number;
  pageSize: number;
  totalFiltered: number;
  totalPages: number;
  items: DatasetIndexItem[];
}

export interface RoiAnnotation {
  id: string;
  caseId: string;
  type: "roi";
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  note: string;
  createdAt: number;
}

export interface MeasureAnnotation {
  id: string;
  caseId: string;
  type: "measure";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthMm: number;
  createdAt: number;
}

export type CaseAnnotation = RoiAnnotation | MeasureAnnotation;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  isError?: boolean;
}

export interface ReviewObservation {
  region: string;
  signalPattern: string;
  finding: string;
  teachingPoint: string;
}

export interface StructuredReview {
  summary: string;
  sequenceCheck: string;
  observations: ReviewObservation[];
  differentialConsiderations: Array<{
    entity: string;
    reasoning: string;
  }>;
  aiPipelineNotes: {
    preprocessing: string;
    modelChoice: string;
    augmentationWarning: string;
    evaluationMetric: string;
  };
  suggestedPrompts: string[];
  learningCheckpoint: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface CodeArtifact {
  title: string;
  filename: string;
  framework: string;
  summary: string;
  code: string;
  caveats: string[];
}

export interface ViewerSettings {
  windowWidth: number;
  windowLevel: number;
  colormap: ColormapId;
  zoom: number;
  panX: number;
  panY: number;
  flipHorizontal: boolean;
  showOrientation: boolean;
  showAnnotations: boolean;
  showReferenceRoi: boolean;
  tool: ViewerTool;
  blindMode: boolean;
}
