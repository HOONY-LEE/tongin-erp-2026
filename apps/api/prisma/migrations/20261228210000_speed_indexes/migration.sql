-- 옛 CS 이관으로 접수 45만·고객 36만 건 — 대시보드·접수 목록이 표를 통째로 읽지 않게, 필요한 칸만 담은 색인으로 읽는다.
-- 운영에는 배포 전에 CONCURRENTLY로 미리 만들어 둔다(그래서 IF NOT EXISTS).
CREATE INDEX IF NOT EXISTS "lead_from_sido_idx" ON "lead"("from_sido");
CREATE INDEX IF NOT EXISTS "lead_owner_emp_id_status_idx" ON "lead"("owner_emp_id", "status");
CREATE INDEX IF NOT EXISTS "lead_created_at_org_unit_id_status_id_idx" ON "lead"("created_at", "org_unit_id", "status", "id");
CREATE INDEX IF NOT EXISTS "lead_id_status_idx" ON "lead"("id", "status");
CREATE INDEX IF NOT EXISTS "customer_created_at_idx" ON "customer"("created_at");
CREATE INDEX IF NOT EXISTS "customer_grade_idx" ON "customer"("grade");

-- 색인만으로 답하려면 표 정리(VACUUM)가 자주 돌아야 한다 — 기본값은 표의 20%가 바뀌어야 돈다
ALTER TABLE "lead" SET (autovacuum_vacuum_scale_factor = 0.01, autovacuum_vacuum_insert_scale_factor = 0.01);
ALTER TABLE "customer" SET (autovacuum_vacuum_scale_factor = 0.01, autovacuum_vacuum_insert_scale_factor = 0.01);
