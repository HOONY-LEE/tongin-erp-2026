-- 임시 비밀번호(관리자가 정해 준 것)로 들어오면 먼저 자기 비밀번호로 바꾸게 한다
ALTER TABLE "app_user" ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false;
