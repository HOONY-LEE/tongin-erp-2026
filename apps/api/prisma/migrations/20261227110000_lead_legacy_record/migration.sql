-- 옛 CS에서 옮긴 접수의 나머지 기록(품목·사다리차·메모·평수·AS 등)
CREATE TABLE "lead_legacy_record" (
    "lead_id" UUID NOT NULL,
    "data" JSONB NOT NULL,
    CONSTRAINT "lead_legacy_record_pkey" PRIMARY KEY ("lead_id")
);
ALTER TABLE "lead_legacy_record" ADD CONSTRAINT "lead_legacy_record_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
