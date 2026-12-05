import { groupNames } from "./groupRoutes";

// Clues transcribed from the six classroom shipwreck reference cards.
const cases = [
  { id: "bokhara", ship: "博卡喇汽輪", clues: ["絲綢", "茶葉", "硬幣", "乘客生活用品"] },
  { id: "yamafuji", ship: "山藤丸號", clues: ["船體零件", "餐具", "軍用品"] },
  { id: "green-island", ship: "綠島一號", clues: ["乾隆通寶", "法國酒瓶", "橄欖種子"] },
  { id: "guangbing", ship: "廣丙艦", clues: ["砲彈", "日式青花瓷片", "白釉瓷盤"] },
  { id: "sobraon", ship: "蘇布倫號", clues: ["船體零件", "約 800 噸不明貨物（教材記載）"] },
  { id: "jiangjun", ship: "將軍一號", clues: ["陶器", "瓷器", "磚瓦"] },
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

export function artifactCaseFor(session: number | null, group: string) {
  const index = groupNames.findIndex(name => name === group);
  if (session === null || !Number.isSafeInteger(session) || session < 1 || index < 0) return null;
  const seed = Math.imul(session, 0x9e3779b9);
  const chosen = shuffle(cases, seed)[index];
  const optionsSeed = seed ^ Math.imul(index+1, 0x85ebca6b);
  const distractors = shuffle(cases.filter(item => item !== chosen), optionsSeed).slice(0,3);
  return { ...chosen, answerKey: `artifactShip:${session}:${group}:${chosen.id}`,
    options: shuffle([chosen.ship, ...distractors.map(item=>item.ship)], optionsSeed ^ 0x7f4a7c15) };
}
