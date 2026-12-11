-- 플래너 앱 — 방문 견적 시각 + 견적 첨부(현장에서 올린 견적서·사진)
-- AlterTable
ALTER TABLE "lead" ADD COLUMN "visit_time" TEXT;

-- CreateTable
CREATE TABLE "estimate_file" (
    "id" UUID NOT NULL,
    "estimate_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "bytes" BYTEA,
    "storage_key" TEXT,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estimate_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "estimate_file_estimate_id_created_at_idx" ON "estimate_file"("estimate_id", "created_at");

-- AddForeignKey
ALTER TABLE "estimate_file" ADD CONSTRAINT "estimate_file_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_file" ADD CONSTRAINT "estimate_file_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
