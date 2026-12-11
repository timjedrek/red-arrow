import type { Timestamp } from "firebase-admin/firestore";

export type SoloStatus = "requested" | "authorized" | "declined";

export interface ReviewMap {
  notes: string;
  byUid: string;
  byName: string;
  at: Timestamp;
}

/* CFI certificate data is captured fresh at every solo sign — never stored on profiles. */
export interface SoloMap {
  cert: string;
  certExp: string;
  attest: true;
  signedAt: Timestamp;
  signedBy: string;
  signedByName: string;
}

export interface Sheet {
  id: string;
  uid: string;
  studentName: string;
  studentEmail: string;
  flightDate: string;
  tail: string;
  instructorUid: string;
  instructorName: string;
  submittedAt: Timestamp;
  summary: Record<string, unknown>;
  data: Record<string, unknown>;
  reviewed: boolean;
  review: ReviewMap | null;
  soloStatus: SoloStatus | null;
  solo: SoloMap | null;
  ip: string;
  ipHash: string;
  notifiedAt: Timestamp | null;
}

export interface FleetDoc {
  tail: string;
  bewW: number;
  bewArm: number;
  maxW: number;
  utilW: number;
  insp: Record<string, unknown>;
  byUid: string;
  byName: string;
  updatedAt: Timestamp;
}

export interface InstructorOption {
  uid: string;
  email: string;
  name: string;
}
