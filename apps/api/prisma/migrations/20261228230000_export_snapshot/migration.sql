-- 승인을 기다리는 표 내보내기의 내용 — 대표가 승인한 바로 그 내용만 내려받는다.
-- 거절·취소·기한이 지나면 지운다(고객 정보를 오래 두지 않는다).
CREATE TABLE "export_snapshot" (
  "request_id" UUID NOT NULL,
  "headers" JSONB NOT NULL,
  "rows" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "export_snapshot_pkey" PRIMARY KEY ("request_id"),
  CONSTRAINT "export_snapshot_request_id_fkey" FOREIGN KEY ("request_id")
    REFERENCES "data_access_request"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
