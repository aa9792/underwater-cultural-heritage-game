export const taskCycle = ["rov", "tools", "artifact", "morse", "image", "heritage"] as const;
export const groupRoutes = {
  藍組: { color: "blue", rovRound: 1 },
  黃組: { color: "yellow", rovRound: 3 },
  紅組: { color: "red", rovRound: 4 },
  綠組: { color: "green", rovRound: 6 },
  橙組: { color: "orange", rovRound: 5 },
  紫組: { color: "purple", rovRound: 2 },
} as const;

export const groupNames = Object.keys(groupRoutes) as (keyof typeof groupRoutes)[];
const rotationCycle = ["rov", "artifact", "tools", "morse", "image", "heritage", "review"] as const;
export const roundNumbers = [1,2,3,4,5,6,7] as const;
export const groupRoundSchedules: Record<string, readonly string[]> = Object.fromEntries(
  groupNames.map(name => {
    const { rovRound } = groupRoutes[name];
    return [name, roundNumbers.map(round => rotationCycle[(round-rovRound+rotationCycle.length)%rotationCycle.length])];
  }),
);
export const groupTaskSequences: Record<string, readonly string[]> = Object.fromEntries(
  groupNames.map(name=>[name, groupRoundSchedules[name].filter(slot=>slot!=="review")]),
);
