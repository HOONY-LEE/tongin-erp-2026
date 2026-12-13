-- 배정 규칙(자동 배정 시간·순서, 상담·견적 토스 규칙) + 고치는 권한(LEAD.ASSIGN_RULE)을 '배정·마감 관리' 그룹(본부장)에
CREATE TABLE "assign_setting" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assign_setting_pkey" PRIMARY KEY ("id")
);

INSERT INTO "permission" ("id", "code", "name")
VALUES (gen_random_uuid(), 'LEAD.ASSIGN_RULE', 'LEAD.ASSIGN_RULE')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'DISPATCH_MANAGER' AND p."code" = 'LEAD.ASSIGN_RULE'
ON CONFLICT DO NOTHING;
