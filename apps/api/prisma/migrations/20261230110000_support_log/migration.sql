-- A/S 처리 기록(메모·상태·담당자 변경)과 담당자 연결
CREATE TABLE "support_log" (
  "id" UUID NOT NULL,
  "ticket_id" UUID NOT NULL,
  "kind" TEXT NOT NULL,
  "body" TEXT,
  "from_value" TEXT,
  "to_value" TEXT,
  "emp_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_log_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "support_log_ticket_id_created_at_idx" ON "support_log"("ticket_id", "created_at");
ALTER TABLE "support_log" ADD CONSTRAINT "support_log_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_log" ADD CONSTRAINT "support_log_emp_id_fkey" FOREIGN KEY ("emp_id") REFERENCES "employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE "support_ticket" t SET "assignee_emp_id" = NULL
WHERE "assignee_emp_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "employee" e WHERE e."id" = t."assignee_emp_id");
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_assignee_emp_id_fkey" FOREIGN KEY ("assignee_emp_id") REFERENCES "employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 이미 있는 A/S의 접수·상태 변경은 남아 있던 이벤트에서 옮긴다
INSERT INTO "support_log" ("id", "ticket_id", "kind", "from_value", "to_value", "emp_id", "created_at")
SELECT gen_random_uuid(), t."id",
  CASE WHEN d."event_type" = 'support.created' THEN 'CREATED' ELSE 'STATUS' END,
  d."payload" ->> 'from', d."payload" ->> 'to', e."id", d."occurred_at"
FROM "domain_event" d
JOIN "support_ticket" t ON t."id"::text = d."aggregate_id"::text
LEFT JOIN "app_user" u ON u."id"::text = d."payload" ->> 'actorUserId'
LEFT JOIN "employee" e ON e."id" = u."employee_id"
WHERE d."aggregate_type" = 'support_ticket'
  AND (d."event_type" = 'support.created' OR d."payload" ? 'to');
