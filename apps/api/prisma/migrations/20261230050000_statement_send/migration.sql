-- 정산 기간(시작일 — 끝은 cutoff)과 지점에 문자로 보낸 링크
ALTER TABLE "branch_statement"
  ADD COLUMN "period_from" DATE,
  ADD COLUMN "share_token" TEXT,
  ADD COLUMN "share_expires" TIMESTAMPTZ(6),
  ADD COLUMN "sent_at" TIMESTAMPTZ(6),
  ADD COLUMN "sent_to" TEXT;
CREATE UNIQUE INDEX "branch_statement_share_token_key" ON "branch_statement"("share_token");
