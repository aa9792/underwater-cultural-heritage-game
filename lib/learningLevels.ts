export const levels = { elementary:"國小", middle:"國中", high:"高中", legacy:"原版" } as const;
export type LearningLevel = keyof typeof levels;
export const classroomLevels = ["elementary","middle","high"] as const;
export const isClassroomLevel = (value: unknown): value is typeof classroomLevels[number] =>
  classroomLevels.some(level => level === value);

export const evidenceLink = "用船身字樣辨識船名，再用兩張文物照核對探方位置";
export const contextLink = "記錄文物所在格與朝向，才能保留文物和周圍遺址的關係";
export const evidenceLimit = "照片能記錄字樣與位置，但不能單獨證明沉沒原因";
export const nextEvidence = "查對航海檔案與正式的水下考古調查";
export const safePledge = "我會原地記錄並通報，不自行搬動文物。";
export const unsafePledge = "我會先把文物帶回家，再決定是否通報。";

export function finalEvidenceError(level: LearningLevel, answers: Record<string,string>) {
  if (level !== "legacy" && answers.finalSource !== evidenceLink)
    return "請選出這批照片能支持的判斷。";
  if (level === "elementary")
    return answers.finalPledge === safePledge ? "" : "請選出能保護遺址的守護承諾。";
  if ((answers.finalEvidence?.trim().length ?? 0) < (level === "legacy" ? 10 : 12))
    return level === "legacy" ? "請列出三項支持判斷的證據，至少 10 字。" : "請用船名照及文物照說明判斷，至少 12 字。";
  if (level === "high" && (answers.finalLimit !== evidenceLimit || answers.finalNext !== nextEvidence))
    return "請指出照片不能證明的事，以及還要用什麼資料查證。";
  return (answers.finalPledge?.trim().length ?? 0) < 8 ? "請寫下至少 8 字的守護承諾。" : "";
}
