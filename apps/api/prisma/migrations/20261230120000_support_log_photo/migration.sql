-- A/S 처리 기록에 붙인 사진
CREATE TABLE "support_log_photo" (
  "id" UUID NOT NULL,
  "log_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "media_type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "bytes" BYTEA,
  "storage_key" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_log_photo_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "support_log_photo_log_id_idx" ON "support_log_photo"("log_id");
ALTER TABLE "support_log_photo" ADD CONSTRAINT "support_log_photo_log_id_fkey" FOREIGN KEY ("log_id") REFERENCES "support_log"("id") ON DELETE CASCADE ON UPDATE CASCADE;
