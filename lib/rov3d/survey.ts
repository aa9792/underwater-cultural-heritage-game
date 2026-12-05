export const surveyCells = ["A1", "A2", "A3", "B1", "B2", "B3"] as const;
// Campaign order follows the six classroom wreck cards. Region profiles are
// simulation scenery, not reconstructions of the real archaeological sites.
export const surveys = [
  { area: "澎湖姑婆嶼海域", ship: "博卡喇汽輪", profile:0, seed:104, evidence: [1,4], clues: ["硬幣","乘客用品"] },
  { area: "澎湖查母嶼南方海域", ship: "山藤丸號", profile:0, seed:291, evidence: [0,5], clues: ["船體零件","餐具"] },
  { area: "綠島外海", ship: "綠島一號", profile:1, seed:457, evidence: [2,3], clues: ["玻璃器","陶瓷"] },
  { area: "澎湖將軍嶼東南方海域", ship: "廣丙艦", profile:3, seed:681, evidence: [1,5], clues: ["砲彈","青花瓷片"] },
  { area: "馬祖東引海域", ship: "蘇布倫號", profile:0, seed:907, evidence: [0,4], clues: ["ㄇ字形船件","龍紋雙耳銅爐"] },
  { area: "澎湖將軍澳海域", ship: "將軍一號", profile:1, seed:243, evidence: [2,4], clues: ["瓷器","磚瓦"] },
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
    ship: normalize(ship) === normalize(survey.ship) || (zone === "2" && normalize(ship) === "山藤丸"),
    cells: isSurveyPair(zone, cells) && isSurveyPair(zone, photographedCells),
  };
}
