import { groupNames } from "./groupRoutes";
import { surveys } from "./rov3d/survey";

// Clues transcribed from the six classroom shipwreck reference cards.
const cases = [
  { id: "bokhara", zone: 1, era: "1892 年", event: "颱風中觸礁", clues: ["絲綢", "茶葉", "硬幣", "乘客生活用品"] },
  { id: "yamafuji", zone: 2, era: "1942 年", event: "戰時徵用，運輸途中觸礁", clues: ["船體零件", "餐具", "軍用品"] },
  { id: "green-island", zone: 3, era: "19 世紀中葉", event: "船舶身分與沉沒原因仍待考證", clues: ["乾隆通寶", "法國酒瓶", "橄欖種子"] },
  { id: "guangbing", zone: 4, era: "1895 年", event: "暴風雨中撞上暗礁", clues: ["砲彈", "日式青花瓷片", "白釉瓷盤"] },
  { id: "sobraon", zone: 5, era: "1901 年", event: "濃霧中觸礁", clues: ["船體零件", "約 800 噸不明貨物（教材記載）"] },
  { id: "jiangjun", zone: 6, era: "清代中期", event: "沉沒原因尚未確定", clues: ["陶器", "瓷器", "磚瓦"] },
] as const;

function shuffle<T>(items: readonly T[], seed: number): T[] {
  const result = [...items];
  let state = seed | 0;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    const j = Math.floor((state >>> 0) / 4294967296 * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function artifactCaseFor(session: number | null, group: string, deliveredZone?: string) {
  const index = groupNames.findIndex(name => name === group);
  if (session === null || !Number.isSafeInteger(session) || session < 1 || index < 0) return null;
  const seed = Math.imul(session, 0x9e3779b9);
  // Previously delivered photos stay valid for this session, even if they
  // predate fixed assignments. A new mission always starts with its assigned case.
  const chosen = cases.find(item => String(item.zone) === deliveredZone) ?? shuffle(cases, seed)[index];
  const survey = surveys[chosen.zone-1];
  const optionsSeed = seed ^ Math.imul(index+1, 0x85ebca6b);
  const distractors = shuffle(cases.filter(item => item !== chosen), optionsSeed).slice(0,3);
  return { ...chosen, ship:survey.ship, area:survey.area, code:`案卷 ${String(chosen.zone).padStart(2,"0")}`,
    answerKey: `artifactShip:${session}:${group}:${chosen.id}`,
    options: shuffle([survey.ship, ...distractors.map(item=>surveys[item.zone-1].ship)], optionsSeed ^ 0x7f4a7c15) };
}
