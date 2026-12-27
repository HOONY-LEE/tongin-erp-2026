-- 본인이 자기 정보(연락처 등)를 확인·입력한 시각 — 비어 있으면 로그인 뒤 '내 정보 입력'을 보여 준다
ALTER TABLE "employee" ADD COLUMN "profile_confirmed_at" TIMESTAMPTZ(6);
