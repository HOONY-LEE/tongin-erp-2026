-- 로그인 확인 — 휴대폰은 처음 한 번 문자로, 웹·데스크톱은 휴대폰 앱이 내준 번호로 확인한다.
-- 로그인은 로그아웃할 때까지 유지되므로, 서버에서 끊을 수 있게 로그인(세션)을 남긴다.

-- 문자로 확인한 휴대폰
CREATE TABLE "auth_device" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "label" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    CONSTRAINT "auth_device_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "auth_device_user_id_idx" ON "auth_device"("user_id");

-- 로그인 하나 = 한 줄
CREATE TABLE "auth_session" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "client" TEXT NOT NULL,
    "device_id" UUID,
    "label" TEXT,
    "ip" TEXT,
    "verified_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    CONSTRAINT "auth_session_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "auth_session_user_id_idx" ON "auth_session"("user_id");

-- 비밀번호는 맞았고 번호 입력을 기다리는 로그인
CREATE TABLE "auth_challenge" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "client" TEXT NOT NULL,
    "label" TEXT,
    "ip" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    CONSTRAINT "auth_challenge_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "auth_challenge_user_id_created_at_idx" ON "auth_challenge"("user_id", "created_at");

-- 인증번호(원문은 남기지 않는다)
CREATE TABLE "auth_code" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "challenge_id" UUID,
    "code_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    CONSTRAINT "auth_code_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "auth_code_user_id_created_at_idx" ON "auth_code"("user_id", "created_at");

ALTER TABLE "auth_device" ADD CONSTRAINT "auth_device_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "auth_session" ADD CONSTRAINT "auth_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "auth_challenge" ADD CONSTRAINT "auth_challenge_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "auth_code" ADD CONSTRAINT "auth_code_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 로그인 보안 단계(한 줄, id 'default') — 전체관리자가 계정·권한 > 로그인 보안에서 정한다. 줄이 없으면 비밀번호만
CREATE TABLE "auth_setting" (
    "id" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'PASSWORD',
    "test_login_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "auth_setting_pkey" PRIMARY KEY ("id")
);
