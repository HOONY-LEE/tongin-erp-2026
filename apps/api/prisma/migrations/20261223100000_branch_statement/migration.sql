-- 가맹점 정산서(토스수수료·이사수수료) + 정산 설정
CREATE TABLE "settlement_setting" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_setting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "branch_statement" (
    "id" UUID NOT NULL,
    "statement_no" TEXT NOT NULL,
    "org_unit_id" UUID NOT NULL,
    "cutoff" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "toss_count" INTEGER NOT NULL,
    "toss_fee" DECIMAL(14,0) NOT NULL,
    "move_count" INTEGER NOT NULL,
    "move_fee" DECIMAL(14,0) NOT NULL,
    "deposit_offset" DECIMAL(14,0) NOT NULL,
    "total" DECIMAL(14,0) NOT NULL,
    "memo" TEXT,
    "issued_by" UUID,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),
    "canceled_at" TIMESTAMPTZ(6),

    CONSTRAINT "branch_statement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "branch_statement_statement_no_key" ON "branch_statement"("statement_no");
CREATE INDEX "branch_statement_org_unit_id_idx" ON "branch_statement"("org_unit_id");
ALTER TABLE "branch_statement" ADD CONSTRAINT "branch_statement_org_unit_id_fkey" FOREIGN KEY ("org_unit_id") REFERENCES "org_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "branch_statement_line" (
    "id" UUID NOT NULL,
    "statement_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "lead_id" UUID NOT NULL,
    "lead_no" TEXT NOT NULL,
    "contract_id" UUID,
    "customer_name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "date" DATE,
    "base" DECIMAL(14,0),
    "rate" DECIMAL(6,4),
    "fee" DECIMAL(14,0) NOT NULL,
    "deposit" DECIMAL(14,0) NOT NULL,
    "amount" DECIMAL(14,0) NOT NULL,

    CONSTRAINT "branch_statement_line_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "branch_statement_line_statement_id_idx" ON "branch_statement_line"("statement_id");
CREATE INDEX "branch_statement_line_lead_id_kind_idx" ON "branch_statement_line"("lead_id", "kind");
ALTER TABLE "branch_statement_line" ADD CONSTRAINT "branch_statement_line_statement_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "branch_statement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
