CREATE TABLE "ApiRateLimit" (
    "bucket_key" TEXT NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ApiRateLimit_pkey" PRIMARY KEY ("bucket_key", "window_start")
);

CREATE INDEX "ApiRateLimit_window_start_idx" ON "ApiRateLimit"("window_start");

CREATE TABLE "RealtimeMessage" (
    "id" BIGSERIAL NOT NULL,
    "source_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "event_name" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RealtimeMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RealtimeMessage_created_at_idx" ON "RealtimeMessage"("created_at");

CREATE TABLE "PlatformAccessTicket" (
    "token_hash" TEXT NOT NULL,
    "credential_id" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformAccessTicket_pkey" PRIMARY KEY ("token_hash"),
    CONSTRAINT "PlatformAccessTicket_credential_id_fkey"
      FOREIGN KEY ("credential_id") REFERENCES "PlatformAdminCredential"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "PlatformAccessTicket_expires_at_idx" ON "PlatformAccessTicket"("expires_at");

CREATE TABLE "CaptchaChallenge" (
    "id" TEXT NOT NULL,
    "answer_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CaptchaChallenge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CaptchaChallenge_expires_at_idx" ON "CaptchaChallenge"("expires_at");
