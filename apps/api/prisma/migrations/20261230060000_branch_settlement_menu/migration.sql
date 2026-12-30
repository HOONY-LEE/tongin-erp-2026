-- 정산서 기간을 자유롭게(한 달에 여러 장도) — 달 대신 끝나는 날이 겹치지 않게
DROP INDEX "branch_statement_org_month_live";
CREATE UNIQUE INDEX "branch_statement_org_cutoff_live" ON "branch_statement"("org_unit_id", "cutoff") WHERE "status" <> 'CANCELED';

-- 가맹점 정산 내역 — 결제정보(프리텍스트)
ALTER TABLE "branch_ledger_entry" ADD COLUMN "payment_info" TEXT;

-- '견적·작업 토스'를 견적 토스(toss)·작업 토스(work-toss) 두 메뉴로 — 있던 자리 바로 뒤(숨긴 사람은 둘 다 숨김)
UPDATE "menu_profile" SET "layout" = replace("layout"::text, '"toss"', '"toss", "work-toss"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"toss"%' AND "layout"::text NOT LIKE '%"work-toss"%';
UPDATE "user_menu_pref" SET "layout" = replace("layout"::text, '"toss"', '"toss", "work-toss"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"toss"%' AND "layout"::text NOT LIKE '%"work-toss"%';

-- '가맹점 정산' 메뉴 — 정산을 보는 구성에만, 가맹점 관리 바로 뒤(없으면 정산·미수금 뒤)
UPDATE "menu_profile" SET "layout" = replace("layout"::text, '"branches"', '"branches", "branch-settlement"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"settlements"%' AND "layout"::text LIKE '%"branches"%' AND "layout"::text NOT LIKE '%"branch-settlement"%';
UPDATE "menu_profile" SET "layout" = replace("layout"::text, '"settlements"', '"settlements", "branch-settlement"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"settlements"%' AND "layout"::text NOT LIKE '%"branch-settlement"%';
