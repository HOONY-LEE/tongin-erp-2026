-- 지점 구분(이사 가맹점 · 리빙 가맹점 · 협력 이사업체) — 기존 지점은 모두 이사 가맹점으로 둔다
ALTER TABLE "org_unit" ADD COLUMN "branch_kind" TEXT;
UPDATE "org_unit" SET "branch_kind" = 'MOVING' WHERE "type" = 'BRANCH';
