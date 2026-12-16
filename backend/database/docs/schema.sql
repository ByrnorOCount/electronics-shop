-- Complete PostgreSQL schema snapshot derived from all Knex migration scripts.
-- This file is documentation/reference only. Apply migrations with Knex.

DROP TABLE IF EXISTS "loyalty_point_transactions";
DROP TABLE IF EXISTS "promotional_campaign_uses";
DROP TABLE IF EXISTS "promotional_campaigns";
DROP TABLE IF EXISTS "two_factor_challenges";
DROP TABLE IF EXISTS "oauth_login_states";
DROP TABLE IF EXISTS "oauth_link_states";
DROP TABLE IF EXISTS "social_accounts";
DROP TABLE IF EXISTS "product_reviews";
DROP TABLE IF EXISTS "order_status_history";
DROP TABLE IF EXISTS "stripe_webhook_events";
DROP TABLE IF EXISTS "stripe_checkout_sessions";
DROP TABLE IF EXISTS "stripe_payment_events";
DROP TABLE IF EXISTS "support_ticket_replies";
DROP TABLE IF EXISTS "support_tickets";
DROP TABLE IF EXISTS "newsletter_subscriptions";
DROP TABLE IF EXISTS "notifications";
DROP TABLE IF EXISTS "wishlists";
DROP TABLE IF EXISTS "cart_items";
DROP TABLE IF EXISTS "order_items";
DROP TABLE IF EXISTS "orders";
DROP TABLE IF EXISTS "products";
DROP TABLE IF EXISTS "users";
DROP TABLE IF EXISTS "categories";

CREATE TABLE "categories" (
  "id" SERIAL PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL UNIQUE,
  "description" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "users" (
  "id" SERIAL PRIMARY KEY,
  "first_name" VARCHAR(255) NOT NULL,
  "last_name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "password_hash" VARCHAR(255),
  "role" VARCHAR(255) NOT NULL DEFAULT 'Customer',
  "is_verified" BOOLEAN DEFAULT false,
  "email_verification_token" VARCHAR(255),
  "password_reset_token" VARCHAR(255),
  "password_reset_expires" TIMESTAMPTZ,
  "password_changed_at" TIMESTAMPTZ,
  "otp_hash" VARCHAR(255),
  "otp_expires" TIMESTAMPTZ,
  "provider" VARCHAR(255) NOT NULL DEFAULT 'local',
  "provider_id" VARCHAR(255),
  "saved_checkout_information" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "loyalty_points" INTEGER NOT NULL DEFAULT 0,
  "totp_secret" TEXT,
  "totp_pending_secret" TEXT,
  "totp_enabled" BOOLEAN NOT NULL DEFAULT false,
  "totp_recovery_codes" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("provider", "provider_id")
);

CREATE TABLE "products" (
  "id" SERIAL PRIMARY KEY,
  "name" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "price" DECIMAL(10, 2) NOT NULL,
  "stock" INTEGER NOT NULL DEFAULT 0
    CONSTRAINT "products_stock_nonnegative" CHECK ("stock" >= 0),
  "image_url" VARCHAR(255),
  "category_id" INTEGER REFERENCES "categories"("id") ON DELETE SET NULL,
  "is_featured" BOOLEAN DEFAULT false,
  "specifications" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "orders" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "total_amount" DECIMAL(10, 2) NOT NULL,
  "status" VARCHAR(255) NOT NULL DEFAULT 'Pending',
  "shipping_address" TEXT NOT NULL,
  "payment_method" VARCHAR(255) NOT NULL DEFAULT 'cod',
  "payment_details" JSONB,
  "shipping_fee" DECIMAL(10, 2) NOT NULL DEFAULT 0,
  "delivery_zone" VARCHAR(255),
  "shipping_address_details" JSONB,
  "shipping_quote" JSONB,
  "shipping_provider" VARCHAR(255) NOT NULL DEFAULT 'local',
  "ghn_order_code" VARCHAR(255),
  "ghn_status" VARCHAR(255),
  "estimated_delivery" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "order_items" (
  "id" SERIAL PRIMARY KEY,
  "order_id" INTEGER NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "product_id" INTEGER REFERENCES "products"("id") ON DELETE SET NULL,
  "quantity" INTEGER NOT NULL,
  "price" DECIMAL(10, 2) NOT NULL
);

CREATE TABLE "cart_items" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "quantity" INTEGER NOT NULL DEFAULT 1
    CONSTRAINT "cart_items_quantity_positive" CHECK ("quantity" >= 1),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("user_id", "product_id")
);

CREATE TABLE "wishlists" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  UNIQUE ("user_id", "product_id")
);

CREATE TABLE "notifications" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "message" TEXT NOT NULL,
  "link" VARCHAR(255),
  "is_read" BOOLEAN DEFAULT false,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "newsletter_subscriptions" (
  "id" SERIAL PRIMARY KEY,
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "support_tickets" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "subject" VARCHAR(255) NOT NULL,
  "message" TEXT NOT NULL,
  "status" VARCHAR(255) NOT NULL DEFAULT 'Open',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "support_ticket_replies" (
  "id" SERIAL PRIMARY KEY,
  "ticket_id" INTEGER NOT NULL REFERENCES "support_tickets"("id") ON DELETE CASCADE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "message" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "stripe_payment_events" (
  "event_id" VARCHAR(255) PRIMARY KEY,
  "session_id" VARCHAR(255) NOT NULL UNIQUE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "order_id" INTEGER REFERENCES "orders"("id") ON DELETE SET NULL,
  "status" VARCHAR(255) NOT NULL DEFAULT 'processing',
  "failure_code" VARCHAR(255),
  "failure_message" TEXT,
  "unavailable_items" JSONB,
  "confirmation_sent_at" TIMESTAMPTZ,
  "attempt_count" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "stripe_checkout_sessions" (
  "session_id" VARCHAR(255) PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "stripe_status" VARCHAR(255),
  "payment_status" VARCHAR(255),
  "payment_intent_id" VARCHAR(255),
  "amount_total" BIGINT,
  "currency" VARCHAR(3),
  "webhook_status" VARCHAR(255) NOT NULL DEFAULT 'not_received',
  "last_event_id" VARCHAR(255),
  "last_event_type" VARCHAR(255),
  "last_event_at" TIMESTAMPTZ,
  "order_id" INTEGER REFERENCES "orders"("id") ON DELETE SET NULL,
  "failure_code" VARCHAR(255),
  "last_stripe_checked_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "stripe_webhook_events" (
  "event_id" VARCHAR(255) PRIMARY KEY,
  "event_type" VARCHAR(255) NOT NULL,
  "session_id" VARCHAR(255),
  "payment_intent_id" VARCHAR(255),
  "user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL,
  "livemode" BOOLEAN NOT NULL DEFAULT false,
  "amount_total" BIGINT,
  "currency" VARCHAR(3),
  "stripe_created_at" TIMESTAMPTZ,
  "status" VARCHAR(255) NOT NULL DEFAULT 'received',
  "failure_code" VARCHAR(255),
  "failure_message" TEXT,
  "order_id" INTEGER REFERENCES "orders"("id") ON DELETE SET NULL,
  "confirmation_status" VARCHAR(255),
  "delivery_count" INTEGER NOT NULL DEFAULT 1,
  "last_received_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "processed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "stripe_webhook_events_session_id_idx"
  ON "stripe_webhook_events" ("session_id");
CREATE INDEX "stripe_webhook_events_payment_intent_id_idx"
  ON "stripe_webhook_events" ("payment_intent_id");

CREATE TABLE "order_status_history" (
  "id" SERIAL PRIMARY KEY,
  "order_id" INTEGER NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "status" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "order_status_history_order_created_idx"
  ON "order_status_history" ("order_id", "created_at");

CREATE TABLE "product_reviews" (
  "id" SERIAL PRIMARY KEY,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "rating" INTEGER NOT NULL CHECK ("rating" >= 1 AND "rating" <= 5),
  "review" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("product_id", "user_id")
);
CREATE INDEX "product_reviews_product_created_idx"
  ON "product_reviews" ("product_id", "created_at");

CREATE TABLE "social_accounts" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" VARCHAR(255) NOT NULL,
  "provider_id" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("provider", "provider_id"),
  UNIQUE ("user_id", "provider")
);

CREATE TABLE "oauth_link_states" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" VARCHAR(255) NOT NULL,
  "nonce_hash" VARCHAR(64) NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "oauth_login_states" (
  "id" SERIAL PRIMARY KEY,
  "provider" VARCHAR(255) NOT NULL,
  "nonce_hash" VARCHAR(64) NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "two_factor_challenges" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "challenge_hash" VARCHAR(64) NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "promotional_campaigns" (
  "id" SERIAL PRIMARY KEY,
  "code" VARCHAR(255) NOT NULL UNIQUE,
  "name" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "discount_type" VARCHAR(255) NOT NULL,
  "discount_value" DECIMAL(10, 2) NOT NULL,
  "minimum_order_amount" DECIMAL(10, 2) NOT NULL DEFAULT 0,
  "minimum_items" INTEGER NOT NULL DEFAULT 0,
  "eligible_tiers" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "starts_at" TIMESTAMPTZ NOT NULL,
  "ends_at" TIMESTAMPTZ,
  "usage_limit" INTEGER,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "points_reward" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "promotional_campaign_uses" (
  "id" SERIAL PRIMARY KEY,
  "campaign_id" INTEGER NOT NULL REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "order_id" INTEGER REFERENCES "orders"("id") ON DELETE SET NULL,
  "discount_amount" DECIMAL(10, 2) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "loyalty_point_transactions" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "order_id" INTEGER REFERENCES "orders"("id") ON DELETE SET NULL,
  "points" INTEGER NOT NULL,
  "type" VARCHAR(255) NOT NULL,
  "description" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "products_category_featured_price_idx"
  ON "products" ("category_id", "is_featured", "price");
CREATE INDEX "products_category_stock_idx"
  ON "products" ("category_id", "stock");
CREATE INDEX "products_stock_idx" ON "products" ("stock");
CREATE INDEX "products_price_idx" ON "products" ("price");
CREATE INDEX "products_created_at_idx" ON "products" ("created_at");
CREATE INDEX "cart_items_user_id_idx" ON "cart_items" ("user_id");
CREATE INDEX "cart_items_product_id_idx" ON "cart_items" ("product_id");
CREATE INDEX "orders_user_created_at_idx" ON "orders" ("user_id", "created_at");
CREATE INDEX "orders_status_created_at_idx" ON "orders" ("status", "created_at");
CREATE INDEX "order_items_order_id_idx" ON "order_items" ("order_id");
CREATE INDEX "order_items_product_id_idx" ON "order_items" ("product_id");
CREATE INDEX "notifications_user_read_created_at_idx"
  ON "notifications" ("user_id", "is_read", "created_at");
CREATE INDEX "support_tickets_owner_status_created_at_idx"
  ON "support_tickets" ("user_id", "status", "created_at");
CREATE INDEX "support_tickets_status_created_at_idx"
  ON "support_tickets" ("status", "created_at");
CREATE INDEX "support_ticket_replies_ticket_created_at_idx"
  ON "support_ticket_replies" ("ticket_id", "created_at");
CREATE INDEX "wishlists_user_id_idx" ON "wishlists" ("user_id");
CREATE INDEX "wishlists_product_id_idx" ON "wishlists" ("product_id");
