-- '제휴·전속' 메뉴를 제휴관리(alliances)·전속관리(exclusives) 두 메뉴로 — 보던 구성은 둘 다 본다
UPDATE "menu_profile" SET "layout" = replace("layout"::text, '"alliances"', '"alliances", "exclusives"')::jsonb, "updated_at" = now()
WHERE "layout"::text LIKE '%"alliances"%' AND "layout"::text NOT LIKE '%"exclusives"%';
