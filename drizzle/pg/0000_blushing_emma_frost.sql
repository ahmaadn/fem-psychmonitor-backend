CREATE TABLE "daily_moods" (
	"user_id" text NOT NULL,
	"date" text NOT NULL,
	"emotion" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "daily_moods_user_id_date_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
CREATE TABLE "detection_results" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"start_sec" double precision NOT NULL,
	"end_sec" double precision NOT NULL,
	"label" text NOT NULL,
	"confidence" double precision NOT NULL,
	"all_probs" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "detection_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"started_at" bigint NOT NULL,
	"stopped_at" bigint NOT NULL,
	"source_type" text NOT NULL,
	"audio_file_path" text,
	"dominant_emotion" text NOT NULL,
	"dominant_confidence" double precision NOT NULL,
	"note" text,
	"corrected_emotion" text,
	"self_report_emotion" text,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mental_score_log" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"at_ms" bigint NOT NULL,
	"score" integer NOT NULL,
	"reason" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ocean_questions" (
	"id" integer PRIMARY KEY NOT NULL,
	"trait" text NOT NULL,
	"positive_keyed" boolean NOT NULL,
	"statement_en" text NOT NULL,
	"statement_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_resets" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" bigint NOT NULL,
	"used_at" bigint,
	CONSTRAINT "password_resets_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "psych_classes" (
	"class_level" integer PRIMARY KEY NOT NULL,
	"class_name_en" text NOT NULL,
	"class_name_id" text NOT NULL,
	"display_range" text NOT NULL,
	"score_range" text NOT NULL,
	"description_en" text NOT NULL,
	"description_id" text NOT NULL,
	"recommendation_en" text NOT NULL,
	"recommendation_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "psych_meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "psych_options" (
	"id" serial PRIMARY KEY NOT NULL,
	"question_id" integer NOT NULL,
	"code" text NOT NULL,
	"answer_en" text NOT NULL,
	"answer_id" text NOT NULL,
	"score" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "psych_questions" (
	"id" integer PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"category_en" text NOT NULL,
	"category_id" text NOT NULL,
	"question_en" text NOT NULL,
	"question_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"issued_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint,
	CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "saran_default_neutral" (
	"id" integer PRIMARY KEY NOT NULL,
	"sort_order" integer NOT NULL,
	"text_id" text NOT NULL,
	"text_en" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saran_ocean" (
	"id" integer PRIMARY KEY NOT NULL,
	"trait" text NOT NULL,
	"level" text NOT NULL,
	"emotion" text NOT NULL,
	"sort_order" integer NOT NULL,
	"text_id" text NOT NULL,
	"text_en" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"date_of_birth" bigint,
	"avatar_url" text,
	"password_hash" text NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"ocean_o" double precision,
	"ocean_c" double precision,
	"ocean_e" double precision,
	"ocean_a" double precision,
	"ocean_n" double precision,
	"ocean_completed_at" bigint,
	"psych_score" integer,
	"psych_class" text
);
--> statement-breakpoint
ALTER TABLE "daily_moods" ADD CONSTRAINT "daily_moods_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "detection_results" ADD CONSTRAINT "detection_results_session_id_detection_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."detection_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "detection_sessions" ADD CONSTRAINT "detection_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mental_score_log" ADD CONSTRAINT "mental_score_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "psych_options" ADD CONSTRAINT "psych_options_question_id_psych_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."psych_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "detection_results_session_idx" ON "detection_results" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "detection_sessions_user_started_idx" ON "detection_sessions" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "mental_score_log_user_at_idx" ON "mental_score_log" USING btree ("user_id","at_ms");--> statement-breakpoint
CREATE INDEX "password_resets_user_idx" ON "password_resets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_idx" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_issued_idx" ON "refresh_tokens" USING btree ("user_id","issued_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_lower_email_idx" ON "users" USING btree (lower("email"));