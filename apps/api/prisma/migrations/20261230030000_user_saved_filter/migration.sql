-- 목록 필터를 사용자별로 저장(접수 화면부터)
CREATE TABLE "user_saved_filter" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "screen" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_saved_filter_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "user_saved_filter_user_id_screen_name_key" ON "user_saved_filter"("user_id", "screen", "name");
ALTER TABLE "user_saved_filter" ADD CONSTRAINT "user_saved_filter_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
