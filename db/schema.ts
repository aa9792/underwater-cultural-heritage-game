import { text, sqliteTable } from "drizzle-orm/sqlite-core";

export const groupProgress = sqliteTable("group_progress", {
  group: text("group_name").primaryKey(),
  teamName: text("team_name").notNull().default(""),
  members: text("members").notNull().default(""),
  completed: text("completed").notNull().default("[]"),
  updatedAt: text("updated_at").notNull(),
});
