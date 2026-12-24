-- 접수결과 링크 문자 — 고객이 로그인 없이 링크에서 이사일·주소를 확인하고 고친다
ALTER TABLE "lead" ADD COLUMN "edit_token" TEXT;
ALTER TABLE "lead" ADD COLUMN "edit_token_expires_at" TIMESTAMPTZ(6);
ALTER TABLE "lead" ADD COLUMN "customer_edited_at" TIMESTAMPTZ(6);
CREATE UNIQUE INDEX "lead_edit_token_key" ON "lead"("edit_token");
