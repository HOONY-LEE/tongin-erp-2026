-- 입금확인·정산·미수금 메뉴를 '고객 정산' 하나로 — 저장된 구성의 두 메뉴를 새 메뉴로 바꾼다(겹치면 앞자리만 남긴다: 읽을 때 정리)
UPDATE "menu_profile" SET "layout" = replace(replace("layout"::text, '"payments-confirm"', '"customer-settlement"'), '"settlements"', '"customer-settlement"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"payments-confirm"%' OR "layout"::text LIKE '%"settlements"%';
UPDATE "user_menu_pref" SET "layout" = replace(replace("layout"::text, '"payments-confirm"', '"customer-settlement"'), '"settlements"', '"customer-settlement"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"payments-confirm"%' OR "layout"::text LIKE '%"settlements"%';
