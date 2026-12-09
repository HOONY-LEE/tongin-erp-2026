-- 이사일 마감 기록 + 마감 걸기·풀기를 본사 직원(고객관리부 상담원)에게도
-- CreateTable
CREATE TABLE "move_closure_log" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "org_unit_id" UUID,
    "org_name" TEXT,
    "action" TEXT NOT NULL,
    "by_emp_id" UUID,
    "by_name" TEXT,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "move_closure_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "move_closure_log_date_idx" ON "move_closure_log"("date");

-- CreateIndex
CREATE INDEX "move_closure_log_at_idx" ON "move_closure_log"("at");


INSERT INTO "role_permission" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "role" r, "permission" p
WHERE r."code" = 'HQ_STAFF' AND p."code" = 'LEAD.CLOSURE'
ON CONFLICT DO NOTHING;
