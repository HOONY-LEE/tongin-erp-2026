-- 대표 승인에 '내보내기' 요청을 더한다(kind=EXPORT). params = 승인받은 조건 그대로(승인 뒤 바꿀 수 없다)
ALTER TABLE "data_access_request" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'VIEW';
ALTER TABLE "data_access_request" ADD COLUMN "params" JSONB;
ALTER TABLE "data_access_request" ADD COLUMN "row_count" INTEGER;
ALTER TABLE "data_access_request" ADD COLUMN "downloaded_at" TIMESTAMPTZ(6);
