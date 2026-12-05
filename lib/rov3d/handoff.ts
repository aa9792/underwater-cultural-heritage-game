export type RovEvidence = {
  zone: string;
  artifactCells: string[];
  photos: { cell: string; png: string }[];
};

export const rovEvidencePrefix = "rov-survey-v3/";
