CREATE TABLE `daily_moods` (
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`emotion` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `date`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `detection_results` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`start_sec` real NOT NULL,
	`end_sec` real NOT NULL,
	`label` text NOT NULL,
	`confidence` real NOT NULL,
	`all_probs` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `detection_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `detection_results_session_idx` ON `detection_results` (`session_id`);--> statement-breakpoint
CREATE TABLE `detection_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`started_at` integer NOT NULL,
	`stopped_at` integer NOT NULL,
	`source_type` text NOT NULL,
	`audio_file_path` text,
	`dominant_emotion` text NOT NULL,
	`dominant_confidence` real NOT NULL,
	`note` text,
	`corrected_emotion` text,
	`self_report_emotion` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `detection_sessions_user_started_idx` ON `detection_sessions` (`user_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `mental_score_log` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`at_ms` integer NOT NULL,
	`score` integer NOT NULL,
	`reason` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `mental_score_log_user_at_idx` ON `mental_score_log` (`user_id`,`at_ms`);--> statement-breakpoint
CREATE TABLE `ocean_questions` (
	`id` integer PRIMARY KEY NOT NULL,
	`trait` text NOT NULL,
	`positive_keyed` integer NOT NULL,
	`statement_en` text NOT NULL,
	`statement_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `password_resets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `password_resets_token_hash_unique` ON `password_resets` (`token_hash`);--> statement-breakpoint
CREATE INDEX `password_resets_user_idx` ON `password_resets` (`user_id`);--> statement-breakpoint
CREATE TABLE `psych_classes` (
	`class_level` integer PRIMARY KEY NOT NULL,
	`class_name_en` text NOT NULL,
	`class_name_id` text NOT NULL,
	`display_range` text NOT NULL,
	`score_range` text NOT NULL,
	`description_en` text NOT NULL,
	`description_id` text NOT NULL,
	`recommendation_en` text NOT NULL,
	`recommendation_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `psych_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `psych_options` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`question_id` integer NOT NULL,
	`code` text NOT NULL,
	`answer_en` text NOT NULL,
	`answer_id` text NOT NULL,
	`score` integer NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `psych_questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `psych_questions` (
	`id` integer PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`category_en` text NOT NULL,
	`category_id` text NOT NULL,
	`question_en` text NOT NULL,
	`question_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `refresh_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`issued_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `refresh_tokens_token_hash_unique` ON `refresh_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_user_idx` ON `refresh_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_issued_idx` ON `refresh_tokens` (`user_id`,`issued_at`);--> statement-breakpoint
CREATE TABLE `saran_default_neutral` (
	`id` integer PRIMARY KEY NOT NULL,
	`sort_order` integer NOT NULL,
	`text_id` text NOT NULL,
	`text_en` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `saran_ocean` (
	`id` integer PRIMARY KEY NOT NULL,
	`trait` text NOT NULL,
	`level` text NOT NULL,
	`emotion` text NOT NULL,
	`sort_order` integer NOT NULL,
	`text_id` text NOT NULL,
	`text_en` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`full_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`date_of_birth` integer,
	`avatar_url` text,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ocean_o` real,
	`ocean_c` real,
	`ocean_e` real,
	`ocean_a` real,
	`ocean_n` real,
	`ocean_completed_at` integer,
	`psych_score` integer,
	`psych_class` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);