-- 가맹점 정산서를 월 단위 양식(청구내역·입금내역·전월미수·누적잔액·작업비/견적토스료 내역)으로
ALTER TABLE "branch_statement"
  ADD COLUMN "month" VARCHAR(7),
  ADD COLUMN "charge_total" DECIMAL(14,0) NOT NULL DEFAULT 0,
  ADD COLUMN "deposit_total" DECIMAL(14,0) NOT NULL DEFAULT 0,
  ADD COLUMN "prev_balance" DECIMAL(14,0) NOT NULL DEFAULT 0,
  ADD COLUMN "closing" DECIMAL(14,0) NOT NULL DEFAULT 0,
  ADD COLUMN "form" JSONB,
  ADD COLUMN "legacy" BOOLEAN NOT NULL DEFAULT false;
UPDATE "branch_statement" SET "month" = to_char("cutoff", 'YYYY-MM');
ALTER TABLE "branch_statement" ALTER COLUMN "month" SET NOT NULL;
-- 지점마다 한 달에 한 장(취소한 것은 빼고)
CREATE UNIQUE INDEX "branch_statement_org_month_live" ON "branch_statement"("org_unit_id", "month") WHERE "status" <> 'CANCELED';
CREATE INDEX "branch_statement_month_idx" ON "branch_statement"("month");

ALTER TABLE "branch_statement_line"
  ALTER COLUMN "lead_id" DROP NOT NULL,
  ADD COLUMN "div" TEXT,
  ADD COLUMN "option_base" DECIMAL(14,0) NOT NULL DEFAULT 0,
  ADD COLUMN "work_cost" DECIMAL(14,0) NOT NULL DEFAULT 0,
  ADD COLUMN "note" TEXT,
  ADD COLUMN "address" TEXT;

-- 자동으로 모이지 않는 돈(입금·지급·가맹비·보증금·기타·조정) — 사람이 넣는다
CREATE TABLE "branch_ledger_entry" (
  "id" UUID NOT NULL,
  "org_unit_id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "category" TEXT NOT NULL,
  "amount" DECIMAL(14,0) NOT NULL,
  "memo" TEXT,
  "statement_id" UUID,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_ledger_entry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_ledger_entry_org_unit_id_fkey" FOREIGN KEY ("org_unit_id") REFERENCES "org_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "branch_ledger_entry_statement_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "branch_statement"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "branch_ledger_entry_org_unit_id_date_idx" ON "branch_ledger_entry"("org_unit_id", "date");
CREATE INDEX "branch_ledger_entry_statement_id_idx" ON "branch_ledger_entry"("statement_id");
