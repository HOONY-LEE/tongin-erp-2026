-- 지점에 넘긴(토스) 사람·시각 — 접수 목록·상세에 보인다(마지막 토스 기준)
ALTER TABLE "lead" ADD COLUMN "tossed_at" TIMESTAMPTZ(6),
ADD COLUMN "tossed_by_emp_id" UUID;
ALTER TABLE "lead" ADD CONSTRAINT "lead_tossed_by_emp_id_fkey" FOREIGN KEY ("tossed_by_emp_id") REFERENCES "employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 이미 넘긴 건은 이벤트 기록(lead.org_changed, toss=true)에서 채운다
UPDATE "lead" l
SET "tossed_at" = e."occurred_at",
    "tossed_by_emp_id" = CASE WHEN e."payload"->>'by' ~ '^[0-9a-f-]{36}$'
                              AND EXISTS (SELECT 1 FROM "employee" x WHERE x."id" = (e."payload"->>'by')::uuid)
                              THEN (e."payload"->>'by')::uuid END
FROM (
  SELECT DISTINCT ON ("aggregate_id") "aggregate_id", "occurred_at", "payload"
  FROM "domain_event"
  WHERE "event_type" = 'lead.org_changed' AND "payload"->>'toss' = 'true'
  ORDER BY "aggregate_id", "occurred_at" DESC
) e
WHERE l."id" = e."aggregate_id";

-- 토스 권한: 대표가 사람을 넣고 빼는 '토스 권한' 그룹만 갖는다.
-- 본사 직원 그룹·'배정·마감 관리' 그룹에서는 뺀다(마감 관리는 그대로).
INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'LEAD.TOSS_GRANT', 'LEAD.TOSS_GRANT'),
       (gen_random_uuid(), 'DATA_ACCESS.APPROVE', 'DATA_ACCESS.APPROVE')
ON CONFLICT ("code") DO NOTHING;

DELETE FROM "role_permission" rp
USING "role" r, "permission" p
WHERE rp."role_id" = r."id" AND rp."permission_id" = p."id"
  AND p."code" = 'LEAD.TOSS' AND r."code" IN ('HQ_STAFF', 'DISPATCH_MANAGER');

UPDATE "role" SET "name" = '마감 관리',
  "description" = '모든 지점의 이사일 마감을 걸고 푼다'
WHERE "code" = 'DISPATCH_MANAGER';

INSERT INTO "role" ("id", "code", "name", "description", "is_system", "field_app", "sort_order")
VALUES (gen_random_uuid(), 'TOSS_MANAGER', '토스 권한',
        '본사 접수(반려 건 포함)를 지점에 넘긴다 — 사람은 대표가 정한다', false, false, 56),
       (gen_random_uuid(), 'CEO', '대표',
        '토스 권한을 주고, 1년 지난 데이터 열람 요청을 승인한다', false, false, 2)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "role" r, "permission" p
WHERE (r."code" = 'TOSS_MANAGER' AND p."code" = 'LEAD.TOSS')
   OR (r."code" = 'CEO' AND p."code" IN ('LEAD.TOSS_GRANT', 'DATA_ACCESS.APPROVE'))
ON CONFLICT DO NOTHING;

-- 토스 권한 그룹에 있던 사람을 그대로 옮긴다('배정·마감 관리'에 있던 사람은 토스 권한도 갖고 있었다)
INSERT INTO "user_role" ("id", "user_id", "role_id", "data_scope", "org_scope_id")
SELECT gen_random_uuid(), ur."user_id", t."id", 'ALL', NULL
FROM "user_role" ur
JOIN "role" d ON d."id" = ur."role_id" AND d."code" = 'DISPATCH_MANAGER'
CROSS JOIN "role" t
WHERE t."code" = 'TOSS_MANAGER'
  AND NOT EXISTS (SELECT 1 FROM "user_role" x WHERE x."user_id" = ur."user_id" AND x."role_id" = t."id");

-- 1년 지난 데이터 열람 요청(대표 승인)
-- CreateTable
CREATE TABLE "data_access_request" (
    "id" UUID NOT NULL,
    "requester_user_id" UUID NOT NULL,
    "menu" TEXT,
    "reason" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_note" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_access_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_access_request_requester_user_id_status_idx" ON "data_access_request"("requester_user_id", "status");

-- CreateIndex
CREATE INDEX "data_access_request_status_created_at_idx" ON "data_access_request"("status", "created_at");

-- AddForeignKey
ALTER TABLE "data_access_request" ADD CONSTRAINT "data_access_request_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_access_request" ADD CONSTRAINT "data_access_request_decided_by_user_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

