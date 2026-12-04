export const taskCycle = ["rov", "tools", "artifact", "morse", "image", "heritage"] as const;
export const groupRoutes = {
  藍組: { color: "blue", start: 0 },
  黃組: { color: "yellow", start: 4 },
  紅組: { color: "red", start: 3 },
  綠組: { color: "green", start: 1 },
  橙組: { color: "orange", start: 2 },
  紫組: { color: "purple", start: 5 },
} as const;

export const groupNames = Object.keys(groupRoutes) as (keyof typeof groupRoutes)[];
export const groupTaskSequences: Record<string, readonly string[]> = Object.fromEntries(
  groupNames.map(name => {
    const { start } = groupRoutes[name];
    return [name, [...taskCycle.slice(start), ...taskCycle.slice(0, start)]];
  }),
);
