import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const DATASET_OWNER = "Sanvitha174";
const DATASET_REPO = "Mars-Shot-X-Dataset-";
const DATASET_BRANCH = "main";
const DATASET_HTML_URL = `https://github.com/${DATASET_OWNER}/${DATASET_REPO}/tree/${DATASET_BRANCH}`;
const DATASET_TREE_API = `https://api.github.com/repos/${DATASET_OWNER}/${DATASET_REPO}/git/trees/${DATASET_BRANCH}?recursive=1`;
const DATASET_RAW_BASE = `https://raw.githubusercontent.com/${DATASET_OWNER}/${DATASET_REPO}/${DATASET_BRANCH}/`;

const ALLOWED_CLASSES = new Set(["glioma", "meningioma", "notumor", "pituitary"]);
const REPO_PATH_REGEX =
  /^Training\/(glioma|meningioma|notumor|pituitary)\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png))$/i;
const LOCAL_FILE_REGEX = /^[a-z]+__[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png)$/i;
const ALLOWED_UPLOAD_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

interface DatasetEntry {
  path: string;
  fileName: string;
  tumorClass: "glioma" | "meningioma" | "notumor" | "pituitary";
}

interface DatasetIndexCache {
  fetchedAt: number;
  items: DatasetEntry[];
  counts: Record<string, number>;
}

let datasetIndexCache: DatasetIndexCache | null = null;
const imageBufferCache = new Map<string, { buf: Buffer; mimeType: string }>();
const MAX_IMAGE_CACHE = 80;
const INDEX_TTL_MS = 60 * 60 * 1000; // 1 hour

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

function getLocalDatasetDirCandidates(): string[] {
  return [
    path.resolve(__dirname, "src", "assets", "images", "dataset"),
    path.resolve(__dirname, "dist", "src", "assets", "images", "dataset"),
  ];
}

function loadLocalDatasetEntries(): DatasetEntry[] {
  for (const dir of getLocalDatasetDirCandidates()) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir);
    const items: DatasetEntry[] = [];
    for (const f of files) {
      const m = f.match(/^(glioma|meningioma|notumor|pituitary)__(.+\.(?:jpg|jpeg|png))$/i);
      if (!m) continue;
      const cls = m[1].toLowerCase() as DatasetEntry["tumorClass"];
      items.push({
        path: `Training/${cls}/${m[2]}`,
        fileName: m[2],
        tumorClass: cls,
      });
    }
    if (items.length > 0) return items;
  }
  return [];
}

function readLocalDatasetFile(localFileName: string): { buf: Buffer; mimeType: string } | null {
  if (!LOCAL_FILE_REGEX.test(localFileName)) return null;
  for (const dir of getLocalDatasetDirCandidates()) {
    const fullPath = path.resolve(dir, path.basename(localFileName));
    if (fullPath.startsWith(dir + path.sep) && fs.existsSync(fullPath)) {
      const buf = fs.readFileSync(fullPath);
      const mimeType = localFileName.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
      return { buf, mimeType };
    }
  }
  return null;
}

function repoPathToLocalFile(repoPath: string): string | null {
  const m = repoPath.match(REPO_PATH_REGEX);
  if (!m) return null;
  return `${m[1].toLowerCase()}__${m[2]}`;
}

async function getDatasetIndex(): Promise<{
  items: DatasetEntry[];
  counts: Record<string, number>;
  source: "github" | "local-fallback";
}> {
  if (datasetIndexCache && Date.now() - datasetIndexCache.fetchedAt < INDEX_TTL_MS) {
    return {
      items: datasetIndexCache.items,
      counts: datasetIndexCache.counts,
      source: "github",
    };
  }

  try {
    const response = await fetch(DATASET_TREE_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "AtlasMRI-App",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new Error(`GitHub API responded with ${response.status}`);
    }
    const data = (await response.json()) as {
      tree?: Array<{ path?: string; type?: string }>;
    };
    const items: DatasetEntry[] = [];
    const counts: Record<string, number> = {
      glioma: 0,
      meningioma: 0,
      notumor: 0,
      pituitary: 0,
    };
    for (const node of data.tree || []) {
      if (node.type !== "blob" || typeof node.path !== "string") continue;
      const m = node.path.match(REPO_PATH_REGEX);
      if (!m) continue;
      const cls = m[1].toLowerCase() as DatasetEntry["tumorClass"];
      items.push({
        path: node.path,
        fileName: m[2],
        tumorClass: cls,
      });
      counts[cls] = (counts[cls] || 0) + 1;
    }

    if (items.length > 0) {
      datasetIndexCache = { fetchedAt: Date.now(), items, counts };
      return { items, counts, source: "github" };
    }
  } catch (err) {
    console.warn("GitHub dataset index fetch failed, using bundled samples:", err);
  }

  const localItems = loadLocalDatasetEntries();
  const counts: Record<string, number> = {
    glioma: 0,
    meningioma: 0,
    notumor: 0,
    pituitary: 0,
  };
  for (const item of localItems) {
    counts[item.tumorClass] = (counts[item.tumorClass] || 0) + 1;
  }
  return { items: localItems, counts, source: "local-fallback" };
}

async function fetchDatasetImageBuffer(
  repoPath: string
): Promise<{ buf: Buffer; mimeType: string } | null> {
  if (!REPO_PATH_REGEX.test(repoPath)) return null;

  // 1. Check bundled local copy first (instant)
  const localName = repoPathToLocalFile(repoPath);
  if (localName) {
    const localHit = readLocalDatasetFile(localName);
    if (localHit) return localHit;
  }

  // 2. Check in-memory cache
  const cached = imageBufferCache.get(repoPath);
  if (cached) return cached;

  // 3. Fetch safely from raw.githubusercontent.com
  const rawUrl = `${DATASET_RAW_BASE}${repoPath}`;
  const response = await fetch(rawUrl, {
    headers: { "User-Agent": "AtlasMRI-App" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;

  const contentType = response.headers.get("content-type") || "image/jpeg";
  if (!contentType.startsWith("image/")) return null;

  const buf = Buffer.from(await response.arrayBuffer());
  const entry = {
    buf,
    mimeType: contentType.split(";")[0].trim() || "image/jpeg",
  };

  if (imageBufferCache.size >= MAX_IMAGE_CACHE) {
    const firstKey = imageBufferCache.keys().next().value;
    if (firstKey) imageBufferCache.delete(firstKey);
  }
  imageBufferCache.set(repoPath, entry);
  return entry;
}

async function resolveImageInput(body: {
  localDatasetFile?: string;
  githubPath?: string;
  uploadedImage?: { data?: string; mimeType?: string };
}): Promise<{ data: string; mimeType: string } | null> {
  if (typeof body.localDatasetFile === "string" && body.localDatasetFile) {
    const local = readLocalDatasetFile(body.localDatasetFile);
    if (local) return { data: local.buf.toString("base64"), mimeType: local.mimeType };
  }
  if (typeof body.githubPath === "string" && body.githubPath) {
    const fetched = await fetchDatasetImageBuffer(body.githubPath);
    if (fetched) return { data: fetched.buf.toString("base64"), mimeType: fetched.mimeType };
  }
  if (
    body.uploadedImage &&
    typeof body.uploadedImage.data === "string" &&
    typeof body.uploadedImage.mimeType === "string"
  ) {
    const mime = body.uploadedImage.mimeType.toLowerCase();
    if (!ALLOWED_UPLOAD_MIMES.has(mime)) return null;
    const stripped = body.uploadedImage.data.replace(/^data:[^;]+;base64,/, "").trim();
    if (!stripped || stripped.length > 14_000_000) return null;
    return { data: stripped, mimeType: mime };
  }
  return null;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown error");
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message:
        "Gemini API key check failed. Verify that GEMINI_API_KEY is configured in Settings > Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        "Rate limit or quota reached for the Gemini API. Wait a moment and retry, or check billing in Settings > Secrets.",
    };
  }
  return {
    status: 500,
    message: raw || "Unable to complete the AI review request right now.",
  };
}

const ASSISTANT_SYSTEM_INSTRUCTION = `You are AtlasMRI, a sharp, encouraging neuroimaging review assistant built for university students who are learning to read brain MRI scans and build medical AI models on the open **Mars-Shot-X Dataset** (https://github.com/Sanvitha174/Mars-Shot-X-Dataset-, 5,712 images across 4 classes: glioma, meningioma, notumor, and pituitary).

Guidelines:
- Always ground your visual answers directly in what is actually visible in the attached MRI slice.
- Identify the apparent imaging plane (axial, coronal, or sagittal) and apparent contrast/weighting (T1, T1+C post-contrast, T2, etc.) from the image itself — do not assume all scans share one sequence because this real-world dataset mixes planes and sequences!
- When discussing axial or coronal laterality, use standard radiological convention (viewer left = patient right, viewer right = patient left) and remind students briefly.
- Bridge visual observations with practical ML/AI engineering for this 4-class dataset: image resizing/aspect-ratio distortion, dark scanner-margin cropping, intensity normalization, class imbalance (1,321 glioma vs 1,595 notumor), near-duplicate slice leakage between train/val splits, Grad-CAM sanity checks (to make sure the CNN isn't keying on skull shape or black padding), and augmentation cautions.
- If the context indicates Blind Study Mode is ON, DO NOT reveal or spoil the folder class label directly — instead describe visual features (intra-axial vs extra-axial, dural base, sellar/pituitary region, symmetry) so the student can reason toward their own answer.
- Keep explanations crisp, structured, scannable, and educational.
- When students draw ROI boxes or measurements, explicitly evaluate those coordinates/regions.
- Never claim to provide a clinical diagnosis; frame everything as educational study observations on a de-identified public dataset.`;

function buildContextSummary(meta: {
  datasetCode?: string;
  title?: string;
  tumorClass?: string;
  githubPath?: string;
  plane?: string;
  sequence?: string;
  blindMode?: boolean;
  annotations?: Array<{
    type: string;
    label?: string;
    note?: string;
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    lengthMm?: number;
  }>;
  windowWidth?: number;
  windowLevel?: number;
}): string {
  const lines = [
    `Dataset: Mars-Shot-X-Dataset (4 classes: glioma [1,321], meningioma [1,339], notumor [1,595], pituitary [1,457] — 5,712 total)`,
    meta.blindMode
      ? `Blind Study Mode: ACTIVE — Do NOT disclose the folder class label directly; teach visual reasoning instead.`
      : `Dataset Class Label: ${meta.tumorClass || "Unknown"}`,
    `Active Scan: ${meta.githubPath || meta.datasetCode || "CUSTOM-UPLOAD"} — ${
      meta.blindMode ? "Unlabeled Practice Slice" : meta.title || "Brain MRI Slice"
    }`,
  ];
  if (meta.plane && meta.plane !== "Auto") lines.push(`Observed Plane: ${meta.plane}`);
  if (meta.sequence && meta.sequence !== "Auto") lines.push(`Observed Contrast: ${meta.sequence}`);
  if (typeof meta.windowWidth === "number" && typeof meta.windowLevel === "number") {
    lines.push(
      `Viewer Window/Level: Width ${meta.windowWidth}%, Level ${meta.windowLevel >= 0 ? "+" : ""}${meta.windowLevel}%`
    );
  }
  if (Array.isArray(meta.annotations) && meta.annotations.length > 0) {
    lines.push("Student Annotations on this slice (normalized 0..1 coordinates from top-left):");
    meta.annotations.forEach((ann, idx) => {
      if (ann.type === "roi") {
        lines.push(
          `  ${idx + 1}. ROI "${ann.label || "Region"}" at x=${ann.x?.toFixed(2)}, y=${ann.y?.toFixed(
            2
          )}, w=${ann.w?.toFixed(2)}, h=${ann.h?.toFixed(2)}${ann.note ? ` — Note: ${ann.note}` : ""}`
        );
      } else if (ann.type === "measure") {
        lines.push(`  ${idx + 1}. Caliper measurement ≈ ${ann.lengthMm?.toFixed(1)} px/mm-est`);
      }
    });
  }
  return lines.join("\n");
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "20mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Mars-Shot-X Dataset paginated index
  app.get("/api/dataset/index", async (req, res) => {
    try {
      const { items, counts, source } = await getDatasetIndex();
      const classParam = String(req.query.class || "all").toLowerCase();
      const searchParam = String(req.query.search || "").trim().toLowerCase();
      const randomParam = String(req.query.random || "") === "true";
      const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
      const pageSize = Math.min(48, Math.max(1, parseInt(String(req.query.pageSize || "24"), 10) || 24));

      let filtered = items;
      if (classParam !== "all" && ALLOWED_CLASSES.has(classParam)) {
        filtered = filtered.filter((item) => item.tumorClass === classParam);
      }
      if (searchParam) {
        filtered = filtered.filter(
          (item) =>
            item.fileName.toLowerCase().includes(searchParam) ||
            item.tumorClass.toLowerCase().includes(searchParam)
        );
      }

      const mapItem = (entry: DatasetEntry) => {
        const localName = repoPathToLocalFile(entry.path);
        const hasLocal = localName ? readLocalDatasetFile(localName) !== null : false;
        return {
          path: entry.path,
          fileName: entry.fileName,
          tumorClass: entry.tumorClass,
          localDatasetFile: hasLocal ? localName : undefined,
          imageUrl: hasLocal
            ? `/src/assets/images/dataset/${localName}`
            : `/api/dataset/image?path=${encodeURIComponent(entry.path)}`,
        };
      };

      if (randomParam) {
        if (filtered.length === 0) {
          res.status(404).json({ error: "No matching scans available." });
          return;
        }
        const pick = filtered[Math.floor(Math.random() * filtered.length)];
        res.json({
          source,
          repoUrl: DATASET_HTML_URL,
          totalCount: items.length,
          counts,
          item: mapItem(pick),
        });
        return;
      }

      const totalFiltered = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * pageSize;
      const pageItems = filtered.slice(start, start + pageSize).map(mapItem);

      res.json({
        source,
        repoUrl: DATASET_HTML_URL,
        totalCount: items.length,
        counts,
        page: safePage,
        pageSize,
        totalFiltered,
        totalPages,
        items: pageItems,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to load dataset index.",
      });
    }
  });

  // Same-origin image proxy for Mars-Shot-X GitHub raw images (enables CORS-clean HTML5 Canvas LUT)
  app.get("/api/dataset/image", async (req, res) => {
    try {
      const repoPath = String(req.query.path || "");
      if (!REPO_PATH_REGEX.test(repoPath)) {
        res.status(400).json({ error: "Invalid dataset image path." });
        return;
      }
      const data = await fetchDatasetImageBuffer(repoPath);
      if (!data) {
        res.status(404).json({ error: "Dataset image not found." });
        return;
      }
      res.setHeader("Content-Type", data.mimeType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(data.buf);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to fetch dataset image.",
      });
    }
  });

  // Full manifest export
  app.get("/api/dataset/manifest", async (_req, res) => {
    try {
      const { items, counts, source } = await getDatasetIndex();
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="mars-shot-x-manifest.json"');
      res.send(
        JSON.stringify(
          {
            dataset: "Mars-Shot-X-Dataset",
            repository: DATASET_HTML_URL,
            source,
            total_images: items.length,
            class_counts: counts,
            classes: ["glioma", "meningioma", "notumor", "pituitary"],
            images: items.map((item) => ({
              path: item.path,
              filename: item.fileName,
              label: item.tumorClass,
              raw_url: `${DATASET_RAW_BASE}${item.path}`,
            })),
          },
          null,
          2
        )
      );
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to export manifest.",
      });
    }
  });

  // Streaming multimodal chat endpoint
  app.post("/api/assistant/chat", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in the server environment.",
        });
        return;
      }

      const {
        message,
        history = [],
        caseMeta = {},
        localDatasetFile,
        githubPath,
        uploadedImage,
      } = req.body ?? {};

      if (typeof message !== "string" || !message.trim()) {
        res.status(400).json({ error: "Please enter a question about this scan." });
        return;
      }

      const image = await resolveImageInput({ localDatasetFile, githubPath, uploadedImage });
      const contextText = buildContextSummary(caseMeta);

      const trimmedHistory = Array.isArray(history) ? history.slice(-10) : [];
      const stepsInput: Array<Record<string, unknown>> = [];

      if (trimmedHistory.length === 0) {
        const userParts: Array<Record<string, unknown>> = [];
        if (image) {
          userParts.push({
            type: "image",
            mime_type: image.mimeType,
            data: image.data,
          });
        }
        userParts.push({
          type: "text",
          text: `${contextText}\n\nStudent question: ${message.trim()}`,
        });
        stepsInput.push({ type: "user_input", content: userParts });
      } else {
        trimmedHistory.forEach((turn, idx) => {
          if (!turn || typeof turn.content !== "string" || !turn.content.trim()) return;
          if (turn.role === "user") {
            const parts: Array<Record<string, unknown>> = [];
            if (idx === 0 && image) {
              parts.push({
                type: "image",
                mime_type: image.mimeType,
                data: image.data,
              });
              parts.push({
                type: "text",
                text: `${contextText}\n\nStudent question: ${turn.content.trim()}`,
              });
            } else {
              parts.push({ type: "text", text: turn.content.trim() });
            }
            stepsInput.push({ type: "user_input", content: parts });
          } else if (turn.role === "assistant") {
            stepsInput.push({
              type: "model_output",
              content: [{ type: "text", text: turn.content.trim() }],
            });
          }
        });

        stepsInput.push({
          type: "user_input",
          content: [
            {
              type: "text",
              text: `[Current viewer context]\n${contextText}\n\nStudent follow-up: ${message.trim()}`,
            },
          ],
        });
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const stream = await ai.interactions.create({
        model: "gemini-helium",
        input: stepsInput as never,
        system_instruction: ASSISTANT_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: "low",
        },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
          res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const { status, message } = formatApiError(err);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Structured JSON multimodal analysis endpoint
  app.post("/api/assistant/analyze", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in the server environment.",
        });
        return;
      }

      const { caseMeta = {}, localDatasetFile, githubPath, uploadedImage } = req.body ?? {};
      const image = await resolveImageInput({ localDatasetFile, githubPath, uploadedImage });
      if (!image) {
        res.status(400).json({ error: "No valid MRI image was provided for review." });
        return;
      }

      const contextText = buildContextSummary(caseMeta);
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: ASSISTANT_SYSTEM_INSTRUCTION,
        input: [
          {
            type: "image",
            mime_type: image.mimeType,
            data: image.data,
          },
          {
            type: "text",
            text: `Perform a structured educational review of this brain MRI slice from the Mars-Shot-X 4-class dataset (glioma, meningioma, notumor, pituitary).\n\n${contextText}\n\nReturn concise observations strictly based on the visible image, apparent plane & contrast verification, practical ML pipeline guidance, 3 thoughtful follow-up prompts, and 1 multiple-choice self-check question.`,
          },
        ],
        generation_config: {
          thinking_level: "low",
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: {
                type: "string",
                description: "Concise 2-3 sentence educational impression of the visible MRI slice.",
              },
              sequenceCheck: {
                type: "string",
                description:
                  "One sentence identifying the apparent plane (axial/coronal/sagittal) and sequence contrast from visible CSF, cortex, and white matter.",
              },
              observations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    region: { type: "string" },
                    signalPattern: { type: "string" },
                    finding: { type: "string" },
                    teachingPoint: { type: "string" },
                  },
                  required: ["region", "signalPattern", "finding", "teachingPoint"],
                },
              },
              differentialConsiderations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    entity: { type: "string" },
                    reasoning: { type: "string" },
                  },
                  required: ["entity", "reasoning"],
                },
              },
              aiPipelineNotes: {
                type: "object",
                properties: {
                  preprocessing: { type: "string" },
                  modelChoice: { type: "string" },
                  augmentationWarning: { type: "string" },
                  evaluationMetric: { type: "string" },
                },
                required: [
                  "preprocessing",
                  "modelChoice",
                  "augmentationWarning",
                  "evaluationMetric",
                ],
              },
              suggestedPrompts: {
                type: "array",
                items: { type: "string" },
              },
              learningCheckpoint: {
                type: "object",
                properties: {
                  question: { type: "string" },
                  options: {
                    type: "array",
                    items: { type: "string" },
                  },
                  correctIndex: { type: "integer" },
                  explanation: { type: "string" },
                },
                required: ["question", "options", "correctIndex", "explanation"],
              },
            },
            required: [
              "summary",
              "sequenceCheck",
              "observations",
              "differentialConsiderations",
              "aiPipelineNotes",
              "suggestedPrompts",
              "learningCheckpoint",
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || "";
      if (!rawText) {
        res.status(502).json({ error: "The assistant returned an empty analysis." });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ review: parsed });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Tailored Python / PyTorch / MONAI code generator for the Mars-Shot-X Dataset
  app.post("/api/assistant/code", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in the server environment.",
        });
        return;
      }

      const { task, framework = "PyTorch", customGoal = "", caseMeta = {} } = req.body ?? {};
      if (typeof task !== "string" || !task.trim()) {
        res.status(400).json({ error: "Please select a coding task." });
        return;
      }

      const contextText = buildContextSummary(caseMeta);
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You are a senior medical imaging ML engineer mentoring students working on the Mars-Shot-X Brain Tumor MRI dataset (https://github.com/Sanvitha174/Mars-Shot-X-Dataset-, folder structure: Training/glioma [1,321], Training/meningioma [1,339], Training/notumor [1,595], Training/pituitary [1,457], total 5,712 images). Produce clean, runnable, well-commented Python code students can use in Colab or Jupyter. Use ImageFolder or explicit folder paths pointing at Training/, and highlight real pitfalls (mixed planes/sequences, dark margin cropping, near-duplicate leakage, and class imbalance).",
        input: `Generate a clean, runnable Python script for this task: "${task.trim()}".
Preferred framework/tooling: ${framework}.
Student customization request: ${customGoal.trim() || "None — use clean best-practice defaults."}

Active reference scan context:
${contextText}`,
        generation_config: {
          thinking_level: "low",
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              filename: { type: "string" },
              framework: { type: "string" },
              summary: { type: "string" },
              code: { type: "string" },
              caveats: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["title", "filename", "framework", "summary", "code", "caveats"],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || "";
      if (!rawText) {
        res.status(502).json({ error: "The assistant returned an empty code response." });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ artifact: parsed });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AtlasMRI server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
