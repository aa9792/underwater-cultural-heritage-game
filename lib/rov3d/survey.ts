import { regions } from "./regions";

export const surveyCells = ["A1", "A2", "A3", "B1", "B2", "B3"] as const;
export const surveys = [
  { area: "東北角岩礁", ship: "遠穗號", evidence: [1,4], clues: regions[0].clues },
  { area: "澎湖玄武岩", ship: "順泰丸", evidence: [0,5], clues: regions[1].clues },
  { area: "臺灣西部砂泥", ship: "旭風號", evidence: [2,3], clues: regions[2].clues },
  { area: "綠島珊瑚礁", ship: "銀帆號", evidence: [1,5], clues: regions[3].clues },
  { area: "恆春半島礁谷", ship: "豐年號", evidence: [0,4], clues: regions[4].clues },
  { area: "東北角沙脊", ship: "長望號", evidence: [2,4], clues: ["船肋", "銅環"] },
] as const;

const normalize = (value = "") => value.normalize("NFKC").replace(/\s/g, "").replace(/台/g, "臺");
export const isEvidenceDistance = (meters: number) => meters >= 1.5 && meters <= 12;
export const hullPhotoCell = "船名";

export function evidencePhotos<T extends { zone: number; cell: string; png: string }>(index: number, photos: T[]) {
  const matches = photos.filter(item => item?.zone === index+1 && typeof item.png === "string");
  const hull = matches.find(item => item.cell === hullPhotoCell);
  const artifacts = (surveys[index]?.evidence ?? []).map(i => matches.find(item => item.cell === surveyCells[i]));
  return [hull, ...artifacts].filter((item): item is T => !!item);
}
export function isSurveyPair(zone: string, cells: unknown): cells is string[] {
  const survey = /^[1-6]$/.test(zone) ? surveys[Number(zone)-1] : undefined;
  return Boolean(survey && Array.isArray(cells) && cells.length === 2 && survey.evidence.every(index => cells.includes(surveyCells[index])));
}
export function checkSurvey(zone: string, area: string, ship: string, cells: string[], photographedCells: string[]) {
  const survey = /^[1-6]$/.test(zone) ? surveys[Number(zone)-1] : undefined;
  if (!survey) return { recorded: false, area: false, ship: false, cells: false };
  return {
    recorded: isSurveyPair(zone, photographedCells),
    area: normalize(area) === normalize(survey.area),
    ship: normalize(ship) === normalize(survey.ship),
    cells: isSurveyPair(zone, cells) && isSurveyPair(zone, photographedCells),
  };
}
