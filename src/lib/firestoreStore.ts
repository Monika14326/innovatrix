import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { CaseAnnotation } from "../types/mri";
import { db, handleFirestoreError, OperationType } from "./firebase";

const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

function isValidId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && ID_PATTERN.test(id);
}

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, Number(val.toFixed(6))));
}

export async function upsertUserProfile(user: User): Promise<void> {
  if (!isValidId(user.uid) || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const displayName = (user.displayName || user.email?.split("@")[0] || "Student").slice(0, 120);
  const email = (user.email || "").slice(0, 254);
  const photoURL = (user.photoURL || "").slice(0, 1024);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) {
        payload.photoURL = photoURL;
      }
      await setDoc(ref, payload);
    } else {
      const updates: Record<string, unknown> = {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) {
        updates.photoURL = photoURL;
      }
      await updateDoc(ref, updates);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function loadUserAnnotations(uid: string): Promise<Record<string, CaseAnnotation[]>> {
  if (!isValidId(uid)) return {};
  const colPath = `users/${uid}/annotations`;
  try {
    const q = query(collection(db, "users", uid, "annotations"), where("ownerId", "==", uid), limit(150));
    const snap = await getDocs(q);
    const grouped: Record<string, CaseAnnotation[]> = {};

    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const caseId = typeof d.caseId === "string" ? d.caseId : "";
      if (!caseId) return;
      const createdAtMs =
        d.createdAt && typeof d.createdAt.toMillis === "function"
          ? d.createdAt.toMillis()
          : Date.now();

      let ann: CaseAnnotation | null = null;
      if (d.type === "roi") {
        ann = {
          id: docSnap.id,
          caseId,
          type: "roi",
          x: Number(d.x) || 0,
          y: Number(d.y) || 0,
          w: Number(d.w) || 0.05,
          h: Number(d.h) || 0.05,
          label: typeof d.label === "string" ? d.label : "ROI",
          note: typeof d.note === "string" ? d.note : "",
          createdAt: createdAtMs,
        };
      } else if (d.type === "measure") {
        ann = {
          id: docSnap.id,
          caseId,
          type: "measure",
          x1: Number(d.x1) || 0,
          y1: Number(d.y1) || 0,
          x2: Number(d.x2) || 0,
          y2: Number(d.y2) || 0,
          lengthMm: Number(d.lengthMm) || 0,
          createdAt: createdAtMs,
        };
      }

      if (ann) {
        if (!grouped[caseId]) grouped[caseId] = [];
        grouped[caseId].push(ann);
      }
    });

    Object.keys(grouped).forEach((cid) => {
      grouped[cid].sort((a, b) => a.createdAt - b.createdAt);
    });

    return grouped;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveAnnotationToFirestore(
  uid: string,
  ann: CaseAnnotation
): Promise<void> {
  if (!isValidId(uid) || !isValidId(ann.id) || !isValidId(ann.caseId)) return;
  const docPath = `users/${uid}/annotations/${ann.id}`;
  const ref = doc(db, "users", uid, "annotations", ann.id);

  try {
    if (ann.type === "roi") {
      const payload = {
        ownerId: uid,
        caseId: ann.caseId,
        type: "roi",
        label: (ann.label.trim() || "ROI").slice(0, 120),
        note: ann.note.trim().slice(0, 1000),
        x: clamp01(ann.x),
        y: clamp01(ann.y),
        w: Math.max(0.005, clamp01(ann.w)),
        h: Math.max(0.005, clamp01(ann.h)),
        createdAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
    } else {
      const payload = {
        ownerId: uid,
        caseId: ann.caseId,
        type: "measure",
        x1: clamp01(ann.x1),
        y1: clamp01(ann.y1),
        x2: clamp01(ann.x2),
        y2: clamp01(ann.y2),
        lengthMm: Math.max(0, Math.min(1000, Number(ann.lengthMm.toFixed(2)))),
        createdAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteAnnotationFromFirestore(
  uid: string,
  annotationId: string
): Promise<void> {
  if (!isValidId(uid) || !isValidId(annotationId)) return;
  const docPath = `users/${uid}/annotations/${annotationId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "annotations", annotationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function loadUserCaseNotes(uid: string): Promise<Record<string, string>> {
  if (!isValidId(uid)) return {};
  const colPath = `users/${uid}/caseNotes`;
  try {
    const q = query(collection(db, "users", uid, "caseNotes"), where("ownerId", "==", uid), limit(50));
    const snap = await getDocs(q);
    const notes: Record<string, string> = {};
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (typeof d.caseId === "string" && typeof d.note === "string") {
        notes[d.caseId] = d.note;
      }
    });
    return notes;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCaseNoteToFirestore(
  uid: string,
  caseId: string,
  note: string
): Promise<void> {
  if (!isValidId(uid) || !isValidId(caseId)) return;
  const docPath = `users/${uid}/caseNotes/${caseId}`;
  const ref = doc(db, "users", uid, "caseNotes", caseId);
  const clampedNote = note.slice(0, 8000);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        caseId,
        note: clampedNote,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        note: clampedNote,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
