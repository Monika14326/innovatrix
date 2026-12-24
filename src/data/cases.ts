import type { DatasetIndexItem, MriCase, TumorClass } from "../types/mri";

export const MARS_DATASET_REPO_URL = "https://github.com/Sanvitha174/Mars-Shot-X-Dataset-/tree/main";
export const MARS_DATASET_NAME = "Mars-Shot-X Dataset";

export const TUMOR_CLASS_LABELS: Record<Exclude<TumorClass, "custom">, string> = {
  glioma: "Glioma",
  meningioma: "Meningioma",
  notumor: "No Tumor",
  pituitary: "Pituitary",
};

export const TUMOR_CLASS_ORDER: Array<Exclude<TumorClass, "custom">> = [
  "glioma",
  "meningioma",
  "notumor",
  "pituitary",
];

export const TUMOR_CLASS_GUIDE: Array<{
  id: Exclude<TumorClass, "custom">;
  label: string;
  count: number;
  location: string;
  imagingCues: string;
  aiTip: string;
  sampleCaseId: string;
}> = [
  {
    id: "glioma",
    label: "Glioma",
    count: 1321,
    location: "Intra-axial (within brain parenchyma)",
    imagingCues:
      "Often irregular, infiltrative margins with heterogeneous enhancement, cystic/necrotic areas, and surrounding edema.",
    aiTip:
      "Subtle low-grade examples can appear faint on coronal slices — inspect hard errors with Grad-CAM rather than relying on accuracy alone.",
    sampleCaseId: "msx-glioma-0000",
  },
  {
    id: "meningioma",
    label: "Meningioma",
    count: 1339,
    location: "Extra-axial (dural / skull-base surface)",
    imagingCues:
      "Typically well-circumscribed, broad-based attachment to the dura or skull base, homogeneous bright post-contrast enhancement.",
    aiTip:
      "Watch for parasellar or posterior-fossa meningiomas mimicking pituitary or glioma lesions on single 2D slices.",
    sampleCaseId: "msx-meningioma-0000",
  },
  {
    id: "notumor",
    label: "No Tumor",
    count: 1595,
    location: "Symmetric normal parenchyma",
    imagingCues:
      "Preserved midline symmetry, normal ventricular shape, no focal enhancing mass or mass effect. Includes both T1 and T2 slices.",
    aiTip:
      "Largest class in the repo (1,595 images) and contains mixed T1/T2 contrast and varied resolutions — always resize carefully and normalize per image.",
    sampleCaseId: "msx-notumor-1116",
  },
  {
    id: "pituitary",
    label: "Pituitary",
    count: 1457,
    location: "Sella turcica / pituitary fossa",
    imagingCues:
      "Rounded or lobulated mass centered in the sellar/suprasellar cistern between the cavernous sinuses and optic chiasm.",
    aiTip:
      "Because lesions occupy a very small central region near air-filled sphenoid sinus, high input resolution (≥224×224) helps avoid losing signal.",
    sampleCaseId: "msx-pituitary-1019",
  },
];

// 12 verified real MRI scans bundled locally from Sanvitha174/Mars-Shot-X-Dataset- (3 per class)
export const FEATURED_DATASET_CASES: MriCase[] = [
  {
    id: "msx-glioma-0000",
    datasetCode: "Tr-glTr_0000",
    title: "Right Frontal Intra-Axial Mass",
    tumorClass: "glioma",
    plane: "Coronal",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intro",
    imageUrl: "/src/assets/images/dataset/glioma__Tr-glTr_0000.jpg",
    localDatasetFile: "glioma__Tr-glTr_0000.jpg",
    githubPath: "Training/glioma/Tr-glTr_0000.jpg",
    isFeatured: true,
    teachingGoal:
      "Spot the irregular, heterogeneous intra-axial mass inside the right frontal lobe (viewer left in radiological coronal convention).",
    keyStructures: [
      "Right frontal intra-axial lesion",
      "Heterogeneous enhancing foci",
      "Mild surrounding hypointensity",
      "Interhemispheric falx",
    ],
    aiTaskRecommendation:
      "Strong anchor sample for verifying whether Grad-CAM highlights the lesion core instead of curved dark scanner borders.",
    suggestedPrompts: [
      "What visual features distinguish this lesion as intra-axial rather than extra-axial?",
      "Which side of the patient's brain is affected in this coronal view?",
      "How should I crop dark borders before feeding this image into a CNN?",
    ],
    referenceRoi: {
      x: 0.25,
      y: 0.26,
      w: 0.22,
      h: 0.22,
      label: "Glioma lesion region",
      description:
        "Heterogeneous intra-axial mass located within the right frontal lobe parenchyma.",
    },
  },
  {
    id: "msx-glioma-0462",
    datasetCode: "Tr-gl_0462",
    title: "Subtle Left Frontal Focus",
    tumorClass: "glioma",
    plane: "Coronal",
    sequence: "T1+C",
    split: "train",
    difficulty: "Advanced",
    imageUrl: "/src/assets/images/dataset/glioma__Tr-gl_0462.jpg",
    localDatasetFile: "glioma__Tr-gl_0462.jpg",
    githubPath: "Training/glioma/Tr-gl_0462.jpg",
    isFeatured: true,
    teachingGoal:
      "A classic 'hard positive' example — notice the small, faint enhancing focus in the left frontal lobe and lower sharpness/motion blur.",
    keyStructures: [
      "Small left frontal focal hyperintensity",
      "Orbits & maxillary sinuses below",
      "Lower SNR / motion artifact",
    ],
    aiTaskRecommendation:
      "Inspect false negatives like this when debugging recall on glioma; consider gentle brightness/contrast and blur augmentations.",
    suggestedPrompts: [
      "Why is this glioma slice much harder for a classifier than Tr-glTr_0000?",
      "What image quality artifacts are visible here?",
      "What augmentation helps models stay robust to softer/blurrier MRI slices?",
    ],
    referenceRoi: {
      x: 0.50,
      y: 0.30,
      w: 0.14,
      h: 0.13,
      label: "Subtle enhancing focus",
      description: "Small rounded focus of signal change in the left frontal white matter.",
    },
  },
  {
    id: "msx-glioma-0924",
    datasetCode: "Tr-gl_0924",
    title: "Sagittal Temporal Lesion",
    tumorClass: "glioma",
    plane: "Sagittal",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intermediate",
    imageUrl: "/src/assets/images/dataset/glioma__Tr-gl_0924.jpg",
    localDatasetFile: "glioma__Tr-gl_0924.jpg",
    githubPath: "Training/glioma/Tr-gl_0924.jpg",
    isFeatured: true,
    teachingGoal:
      "Notice that the same dataset class folder mixes Coronal, Sagittal, and Axial planes — your model must generalize across views.",
    keyStructures: [
      "Temporal lobe parenchymal region",
      "Orbit (anterior right)",
      "Cortical veins & tentorium",
    ],
    aiTaskRecommendation:
      "Audit plane distribution across all 4 classes so your CNN doesn't accidentally correlate 'sagittal = glioma'!",
    suggestedPrompts: [
      "What anatomical landmarks confirm this is a sagittal slice?",
      "Why can uneven plane ratios across classes cause shortcut learning?",
      "How does this scan differ from a classic axial tumor slice?",
    ],
  },
  {
    id: "msx-meningioma-0000",
    datasetCode: "Tr-meTr_0000",
    title: "Left Anterior Skull-Base Mass",
    tumorClass: "meningioma",
    plane: "Coronal",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intro",
    imageUrl: "/src/assets/images/dataset/meningioma__Tr-meTr_0000.jpg",
    localDatasetFile: "meningioma__Tr-meTr_0000.jpg",
    githubPath: "Training/meningioma/Tr-meTr_0000.jpg",
    isFeatured: true,
    teachingGoal:
      "Observe the bright, broad dural-based mass seated right on the floor of the left anterior cranial fossa — classic extra-axial meningioma.",
    keyStructures: [
      "Broad-based enhancing skull-base mass",
      "Upward displacement of frontal parenchyma",
      "Nasal turbinates & ethmoid region below",
    ],
    aiTaskRecommendation:
      "Compare this broad-based bright boundary directly with intra-axial glioma features during error analysis.",
    suggestedPrompts: [
      "What makes this mass look extra-axial (dural-based)?",
      "How does meningioma enhancement typically differ from glioma?",
      "Which preprocessing step preserves skull-base edge detail best?",
    ],
    referenceRoi: {
      x: 0.49,
      y: 0.36,
      w: 0.24,
      h: 0.16,
      label: "Dural-based enhancing mass",
      description:
        "Broad-based brightly enhancing lesion resting on the left anterior skull base.",
    },
  },
  {
    id: "msx-meningioma-0468",
    datasetCode: "Tr-me_0468",
    title: "Right Parasellar Enhancing Mass",
    tumorClass: "meningioma",
    plane: "Coronal",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intermediate",
    imageUrl: "/src/assets/images/dataset/meningioma__Tr-me_0468.jpg",
    localDatasetFile: "meningioma__Tr-me_0468.jpg",
    githubPath: "Training/meningioma/Tr-me_0468.jpg",
    isFeatured: true,
    teachingGoal:
      "A great confusion-matrix case: this meningioma sits right next to the sella turcica and can easily be confused with a pituitary adenoma.",
    keyStructures: [
      "Well-circumscribed enhancing parasellar mass",
      "Adjacent sphenoid sinus (dark air)",
      "Lateral ventricles superiorly",
    ],
    aiTaskRecommendation:
      "Track meningioma ↔ pituitary confusion specifically in your confusion matrix and review misclassified slices like this one.",
    suggestedPrompts: [
      "Why do AI models sometimes confuse parasellar meningiomas with pituitary tumors?",
      "What clues help separate the two on this coronal T1+C slice?",
      "Which evaluation metrics reveal pairwise class confusion best?",
    ],
    referenceRoi: {
      x: 0.36,
      y: 0.48,
      w: 0.20,
      h: 0.16,
      label: "Parasellar enhancing mass",
      description:
        "Well-circumscribed homogeneously enhancing mass immediately right of midline above the sphenoid sinus.",
    },
  },
  {
    id: "msx-meningioma-0937",
    datasetCode: "Tr-me_0937",
    title: "Left Posterior Fossa Mass",
    tumorClass: "meningioma",
    plane: "Coronal",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intermediate",
    imageUrl: "/src/assets/images/dataset/meningioma__Tr-me_0937.jpg",
    localDatasetFile: "meningioma__Tr-me_0937.jpg",
    githubPath: "Training/meningioma/Tr-me_0937.jpg",
    isFeatured: true,
    teachingGoal:
      "Large, sharply marginated enhancing mass in the left posterior fossa with internal darker non-enhancing areas.",
    keyStructures: [
      "Large left posterior fossa mass",
      "Internal hypointense cystic/necrotic region",
      "Cerebellar hemisphere displacement",
      "Posterior horns of lateral ventricles",
    ],
    aiTaskRecommendation:
      "Tests whether your model generalizes meningioma detection beyond the frontal convexity to the posterior fossa.",
    suggestedPrompts: [
      "Point out the enhancing rim versus the darker internal area here.",
      "Why is the location of this mass unusual compared to typical convexities?",
      "How does this scan illustrate intra-class visual diversity?",
    ],
    referenceRoi: {
      x: 0.48,
      y: 0.51,
      w: 0.20,
      h: 0.24,
      label: "Posterior fossa mass",
      description: "Large well-circumscribed enhancing mass in the left posterior fossa.",
    },
  },
  {
    id: "msx-notumor-0000",
    datasetCode: "Tr-noTr_0000",
    title: "Normal Skull-Base Level (T1)",
    tumorClass: "notumor",
    plane: "Axial",
    sequence: "T1",
    split: "train",
    difficulty: "Intro",
    imageUrl: "/src/assets/images/dataset/notumor__Tr-noTr_0000.jpg",
    localDatasetFile: "notumor__Tr-noTr_0000.jpg",
    githubPath: "Training/notumor/Tr-noTr_0000.jpg",
    isFeatured: true,
    teachingGoal:
      "Establish a healthy axial skull-base reference at the level of the orbits, brainstem, and temporal lobes — no mass or midline shift.",
    keyStructures: [
      "Bilateral globes & orbital fat (bright T1)",
      "Ethmoid & sphenoid air sinuses",
      "Pons & prepontine cistern",
      "Symmetric medial temporal lobes",
    ],
    aiTaskRecommendation:
      "Compare directly with pituitary axial slices at the exact same orbit/sellar level to see how subtle sellar masses are.",
    suggestedPrompts: [
      "Compare this normal skull-base slice to pituitary case Tr-pi_1019.",
      "Why is orbital fat bright on this scan?",
      "Why do AI models often trigger false positives on skull-base air/bone interfaces?",
    ],
  },
  {
    id: "msx-notumor-0558",
    datasetCode: "Tr-no_0558",
    title: "Ventricular Level Control (Low-Res)",
    tumorClass: "notumor",
    plane: "Axial",
    sequence: "T1",
    split: "train",
    difficulty: "Intro",
    imageUrl: "/src/assets/images/dataset/notumor__Tr-no_0558.jpg",
    localDatasetFile: "notumor__Tr-no_0558.jpg",
    githubPath: "Training/notumor/Tr-no_0558.jpg",
    isFeatured: true,
    teachingGoal:
      "Notice the tighter skull crop, lower pixel sharpness, and crisp dark ventricles — real dataset heterogeneity students must handle.",
    keyStructures: [
      "Symmetric lateral ventricles",
      "Sharp gray-white matter contrast",
      "Tighter field-of-view & lower resolution",
    ],
    aiTaskRecommendation:
      "Check image dimensions across all 5,712 JPEGs before training; naive resolution differences can leak class labels!",
    suggestedPrompts: [
      "Why is this image's resolution and background different from Tr-noTr_0000?",
      "How could resolution differences accidentally become a shortcut for a CNN?",
      "What resize and normalization strategy standardizes mixed scans safely?",
    ],
  },
  {
    id: "msx-notumor-1116",
    datasetCode: "Tr-no_1116",
    title: "Normal Ventricular Level (T2)",
    tumorClass: "notumor",
    plane: "Axial",
    sequence: "T2",
    split: "train",
    difficulty: "Intermediate",
    imageUrl: "/src/assets/images/dataset/notumor__Tr-no_1116.jpg",
    localDatasetFile: "notumor__Tr-no_1116.jpg",
    githubPath: "Training/notumor/Tr-no_1116.jpg",
    isFeatured: true,
    teachingGoal:
      "Bright CSF inside the lateral ventricles and cortical sulci proves this is T2-weighted — confirming mixed sequences live inside `Training/notumor`.",
    keyStructures: [
      "Bright CSF in frontal & occipital horns",
      "Basal ganglia & thalami",
      "Symmetric cortical sulci",
    ],
    aiTaskRecommendation:
      "Apply per-image z-score or min-max normalization rather than fixed raw pixel thresholds when mixing T1 and T2 inputs.",
    suggestedPrompts: [
      "How can you immediately tell this scan is T2-weighted instead of T1?",
      "What happens to a CNN if T2 scans only appear inside the notumor class?",
      "Walk through the symmetric deep gray-matter structures visible here.",
    ],
  },
  {
    id: "msx-pituitary-0000",
    datasetCode: "Tr-piTr_0000",
    title: "Sellar Pituitary Region Lesion",
    tumorClass: "pituitary",
    plane: "Axial",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intermediate",
    imageUrl: "/src/assets/images/dataset/pituitary__Tr-piTr_0000.jpg",
    localDatasetFile: "pituitary__Tr-piTr_0000.jpg",
    githubPath: "Training/pituitary/Tr-piTr_0000.jpg",
    isFeatured: true,
    teachingGoal:
      "Subtle axial sellar-level enlargement between the dark carotid flow voids just posterior to the sphenoid sinus.",
    keyStructures: [
      "Pituitary fossa / sella region",
      "Bilateral carotid flow voids",
      "Pons & fourth ventricle posteriorly",
    ],
    aiTaskRecommendation:
      "Notice how small the region of interest is relative to the full 512×512 frame — avoid aggressive downsampling below 224 px.",
    suggestedPrompts: [
      "Where exactly is the pituitary fossa on this axial slice?",
      "Why do aggressive downsampling or heavy random crops hurt pituitary classification?",
      "How does this compare to normal skull-base slice Tr-noTr_0000?",
    ],
    referenceRoi: {
      x: 0.43,
      y: 0.46,
      w: 0.14,
      h: 0.10,
      label: "Sellar / pituitary region",
      description: "Central sellar fullness posterior to the sphenoid sinus and anterior to the pons.",
    },
  },
  {
    id: "msx-pituitary-0509",
    datasetCode: "Tr-pi_0509",
    title: "Central Sellar Fullness",
    tumorClass: "pituitary",
    plane: "Axial",
    sequence: "T1+C",
    split: "train",
    difficulty: "Advanced",
    imageUrl: "/src/assets/images/dataset/pituitary__Tr-pi_0509.jpg",
    localDatasetFile: "pituitary__Tr-pi_0509.jpg",
    githubPath: "Training/pituitary/Tr-pi_0509.jpg",
    isFeatured: true,
    teachingGoal:
      "A subtle borderline example — ideal for practicing careful central anatomy inspection and comparing model confidence calibration.",
    keyStructures: [
      "Expanded pituitary gland / sellar contour",
      "Sphenoid sinus anteriorly",
      "Prepontine cistern",
    ],
    aiTaskRecommendation:
      "Check your model's predicted probabilities and entropy on borderline scans like this to diagnose overconfidence.",
    suggestedPrompts: [
      "Why might a classifier mistake this scan for notumor?",
      "What visual cues in the central sella point toward pituitary involvement?",
      "How does temperature scaling or label smoothing help calibration?",
    ],
    referenceRoi: {
      x: 0.43,
      y: 0.44,
      w: 0.14,
      h: 0.10,
      label: "Central sellar fullness",
      description: "Mildly prominent sellar soft-tissue region between the cavernous sinuses.",
    },
  },
  {
    id: "msx-pituitary-1019",
    datasetCode: "Tr-pi_1019",
    title: "Enhancing Suprasellar Mass",
    tumorClass: "pituitary",
    plane: "Axial",
    sequence: "T1+C",
    split: "train",
    difficulty: "Intro",
    imageUrl: "/src/assets/images/dataset/pituitary__Tr-pi_1019.jpg",
    localDatasetFile: "pituitary__Tr-pi_1019.jpg",
    githubPath: "Training/pituitary/Tr-pi_1019.jpg",
    isFeatured: true,
    teachingGoal:
      "Classic crisp, brightly enhancing round lesion seated directly in the central suprasellar cistern anterior to the midbrain.",
    keyStructures: [
      "Round enhancing suprasellar mass",
      "Midbrain (cerebral peduncles) posteriorly",
      "Sphenoid & ethmoid sinuses anteriorly",
    ],
    aiTaskRecommendation:
      "Great visual anchor for verifying Grad-CAM focus directly on the suprasellar cistern in pituitary predictions.",
    suggestedPrompts: [
      "Identify the midbrain and the enhancing suprasellar mass in this slice.",
      "What makes this classic pituitary presentation easier to recognize?",
      "How would you draw a tight bounding box around the finding here?",
    ],
    referenceRoi: {
      x: 0.45,
      y: 0.42,
      w: 0.12,
      h: 0.10,
      label: "Enhancing suprasellar mass",
      description: "Well-defined round brightly enhancing pituitary/suprasellar lesion anterior to the midbrain.",
    },
  },
];

export function datasetItemToMriCase(item: DatasetIndexItem): MriCase {
  const clsLabel = TUMOR_CLASS_LABELS[item.tumorClass];
  const existingFeatured = FEATURED_DATASET_CASES.find((c) => c.githubPath === item.path);
  if (existingFeatured) return existingFeatured;

  return {
    id: `gh-${item.tumorClass}-${item.fileName.replace(/[^a-zA-Z0-9_-]/g, "_")}`,
    datasetCode: item.fileName.replace(/\.[^.]+$/, ""),
    title: `${clsLabel} — ${item.fileName.replace(/\.[^.]+$/, "")}`,
    tumorClass: item.tumorClass,
    plane: "Auto",
    sequence: "Auto",
    split: "train",
    difficulty: "Intermediate",
    imageUrl: item.imageUrl,
    localDatasetFile: item.localDatasetFile,
    githubPath: item.path,
    teachingGoal: `Real MRI slice loaded directly from ${item.path} in the Mars-Shot-X Dataset. Inspect the image first to identify the imaging plane, contrast weighting, and key anatomy.`,
    keyStructures: [
      "Apparent imaging plane (axial/coronal/sagittal)",
      "CSF & parenchymal contrast",
      "Midline symmetry & focal signal change",
    ],
    aiTaskRecommendation:
      "Use this live repository scan to test classification consistency, Grad-CAM localization, or ROI annotation quality.",
    suggestedPrompts: [
      "What imaging plane and MRI contrast weighting does this slice appear to use?",
      "Describe the main visible anatomical structures and any abnormal region.",
      "What preprocessing checks matter for scans like this in a 4-class CNN?",
    ],
  };
}

export const SEQUENCE_COLOR_GUIDE = [
  {
    sequence: "T1",
    fullName: "T1-Weighted",
    csf: "Dark",
    grayMatter: "Medium gray",
    whiteMatter: "Bright",
    fat: "Very bright",
    pathologyTip: "Best for crisp structural anatomy, cortex thickness, and volumetric registration.",
  },
  {
    sequence: "T1+C",
    fullName: "T1 Post-Contrast",
    csf: "Dark",
    grayMatter: "Medium gray",
    whiteMatter: "Bright",
    fat: "Very bright",
    pathologyTip: "Gadolinium brightens blood-brain barrier breakdown (gliomas, meningiomas, pituitary adenomas).",
  },
  {
    sequence: "T2",
    fullName: "T2-Weighted",
    csf: "Very bright",
    grayMatter: "Light gray",
    whiteMatter: "Dark gray",
    fat: "Bright",
    pathologyTip: "High fluid sensitivity; delineates ventricles, cysts, edema, and sulcal outlines.",
  },
  {
    sequence: "FLAIR",
    fullName: "Fluid-Attenuated IR",
    csf: "Dark (nulled)",
    grayMatter: "Light gray",
    whiteMatter: "Dark gray",
    fat: "Moderate",
    pathologyTip: "Suppresses ventricular CSF so periventricular plaques and tumor edema stand out.",
  },
  {
    sequence: "DWI",
    fullName: "Diffusion-Weighted",
    csf: "Dark",
    grayMatter: "Low-medium",
    whiteMatter: "Low-medium",
    fat: "Suppressed",
    pathologyTip: "Highlights acute restricted water diffusion (ischemic infarct). Pair with ADC map.",
  },
];
