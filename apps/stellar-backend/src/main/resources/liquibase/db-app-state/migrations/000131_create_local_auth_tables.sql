--liquibase formatted sql
--changeset stellar:000131_create_local_auth_tables
--comment: Create local_users and local_api_keys tables for self-hosted local authentication and RBAC

CREATE TABLE IF NOT EXISTS local_users
(
    id              CHAR(36)                                    NOT NULL,
    username        VARCHAR(100) COLLATE utf8mb4_unicode_ci     NOT NULL,
    email           VARCHAR(255) COLLATE utf8mb4_unicode_ci     NOT NULL,
    password_hash   VARCHAR(255)                                NOT NULL,
    role            ENUM ('ADMIN', 'DEVELOPER', 'ANNOTATOR')    NOT NULL DEFAULT 'DEVELOPER',
    workspace_id    VARCHAR(150)                                NOT NULL DEFAULT '0190babc-62a0-71d2-832a-0feffa4676eb',
    workspace_name  VARCHAR(150)                                NOT NULL DEFAULT 'default',
    active          BOOLEAN                                     NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP(6)                                NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    last_updated_at TIMESTAMP(6)                                NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    CONSTRAINT local_users_pk PRIMARY KEY (id),
    CONSTRAINT local_users_username_uk UNIQUE (username),
    CONSTRAINT local_users_email_uk UNIQUE (email)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS local_api_keys
(
    id             CHAR(36)                                 NOT NULL,
    user_id        CHAR(36)                                 NOT NULL,
    name           VARCHAR(120)                             NOT NULL,
    key_prefix     VARCHAR(24)                              NOT NULL,
    key_hash       VARCHAR(128)                             NOT NULL,
    role           ENUM ('ADMIN', 'DEVELOPER', 'ANNOTATOR') NOT NULL DEFAULT 'DEVELOPER',
    workspace_id   VARCHAR(150)                             NOT NULL DEFAULT '0190babc-62a0-71d2-832a-0feffa4676eb',
    workspace_name VARCHAR(150)                             NOT NULL DEFAULT 'default',
    revoked        BOOLEAN                                  NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMP(6)                             NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    last_used_at   TIMESTAMP(6)                             NULL,

    CONSTRAINT local_api_keys_pk PRIMARY KEY (id),
    CONSTRAINT local_api_keys_hash_uk UNIQUE (key_hash),
    INDEX local_api_keys_user_idx (user_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_unicode_ci;
