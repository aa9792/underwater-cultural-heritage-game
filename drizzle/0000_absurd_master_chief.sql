CREATE TABLE `group_progress` (
	`group_name` text PRIMARY KEY NOT NULL,
	`team_name` text DEFAULT '' NOT NULL,
	`members` text DEFAULT '' NOT NULL,
	`completed` text DEFAULT '[]' NOT NULL,
	`updated_at` text NOT NULL
);
