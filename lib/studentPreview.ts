import type { LearningLevel } from "./learningLevels";
import type { RovEvidence } from "./rov3d/handoff";
import { surveyCells, surveys } from "./rov3d/survey";

export type StudentPreview = {
  level: LearningLevel;
  station: string;
  photos: boolean;
  finalView: "questions" | "passed" | "selfie";
};

// Synthetic illustrations created for the preview; no real group photos or IDs.
export const previewZone = 1;
export const previewSurvey = surveys[previewZone - 1];
function frame(cell: string, index: number) {
  const grid = surveyCells.map((code,i) => {
    const x=160+(i%3)*105, y=120+Math.floor(i/3)*75;
    return `<rect x="${x}" y="${y}" width="105" height="75" fill="${code===cell?"#ad813d":"#143745"}" stroke="#d5e6e4"/><text x="${x+52}" y="${y+45}" text-anchor="middle" fill="#fff">${code}</text>`;
  }).join("");
  const scene = index < 0
    ? `<path d="M90 206 Q300 235 580 170 L520 258 L151 265 Z" fill="#744a38" stroke="#c39167" stroke-width="3"/><text x="335" y="236" fill="#ffe3ba" text-anchor="middle">${previewSurvey.ship}</text>`
    : `<text x="160" y="108" fill="#fff">↑ N</text>${grid}<text x="325" y="307" fill="#ffe4ab" text-anchor="middle">${previewSurvey.clues[index]}</text>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 350" width="640" height="350"><rect width="640" height="350" fill="#0c3044"/><g font-family="sans-serif" font-size="21"><text x="24" y="38" fill="#ffe4ab">教師預覽｜示意影像</text>${scene}</g></svg>`);
}
const artifactCells = previewSurvey.evidence.map(index=>surveyCells[index]);
export const previewEvidence: RovEvidence = {
  zone:String(previewZone),
  artifactCells,
  photos:[{cell:"船名",png:frame("船名",-1)}, ...artifactCells.map((cell,index)=>({cell,png:frame(cell,index)}))],
};
