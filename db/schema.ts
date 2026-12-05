import { integer, text, sqliteTable } from "drizzle-orm/sqlite-core";

export const groupProgress = sqliteTable("group_progress", {
  group: text("group_name").primaryKey(),
  claimant: text("claimant").notNull().default(""),
  rovEvidence: text("rov_evidence").notNull().default(""),
  teamName: text("team_name").notNull().default(""),
  members: text("members").notNull().default(""),
  completed: text("completed").notNull().default("[]"),
  updatedAt: text("updated_at").notNull(),
});

export const activitySession = sqliteTable("activity_session", {
  key: text("key").primaryKey(),
  sessionNumber: integer("session_number").notNull().default(1),
  level: text("level").notNull().default("legacy"),
  updatedAt: text("updated_at").notNull(),
});
