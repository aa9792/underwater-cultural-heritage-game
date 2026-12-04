export type RovEvidence = {
  zone: string;
  artifactCell: string;
  photos: { cell: string; png: string }[];
};

export const flightProfiles = {
  cruise: { travel: 7.2, turn: 1.35, vertical: 3.2, current: 1 },
  precision: { travel: 1.7, turn: .52, vertical: .95, current: .25 },
} as const;
