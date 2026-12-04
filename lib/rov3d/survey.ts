import { regions } from "./regions";

export const surveyCells = ["A1", "A2", "A3", "B1", "B2", "B3"] as const;
export const surveys = [
  { area: "東北角岩礁", ship: "東北角海巡號", evidence: [1,4], clues: regions[0].clues },
  { area: "澎湖玄武岩", ship: "澎湖玄武號", evidence: [0,5], clues: regions[1].clues },
  { area: "臺灣西部砂泥", ship: "西岸潮汐號", evidence: [2,3], clues: regions[2].clues },
  { area: "綠島珊瑚礁", ship: "綠島珊瑚號", evidence: [1,5], clues: regions[3].clues },
  { area: "恆春半島礁谷", ship: "恆春礁谷號", evidence: [0,4], clues: regions[4].clues },
  { area: "東北角沙脊", ship: "北角沙脊號", evidence: [2,4], clues: ["船肋", "銅環"] },
] as const;

const normalize = (value = "") => value.normalize("NFKC").replace(/\s/g, "").replace(/台/g, "臺");
export const isEvidenceDistance = (meters: number) => meters >= 1.5 && meters <= 12;
export const hullPhotoCell = "船名";

export function evidencePhotos<T extends { zone: number; cell: string; png: string }>(index: number, photos: T[]) {
  const matches = photos.filter(item => item?.zone === index+1 && typeof item.png === "string");
  const hull = matches.find(item => item.cell === hullPhotoCell);
  const artifact = matches.find(item => surveys[index]?.evidence.some(i => item.cell === surveyCells[i]));
  return [hull, artifact].filter((item): item is T => !!item);
}
export function checkSurvey(zone: string, area: string, ship: string, cell: string, photographedCell: string) {
  const survey = /^[1-6]$/.test(zone) ? surveys[Number(zone)-1] : undefined;
  if (!survey) return { recorded: false, area: false, ship: false, cells: false };
  return {
    recorded: survey.evidence.some(index => surveyCells[index] === photographedCell),
    area: normalize(area) === normalize(survey.area),
    ship: normalize(ship) === normalize(survey.ship),
    cells: cell === photographedCell && survey.evidence.some(index => surveyCells[index] === cell),
  };
}
