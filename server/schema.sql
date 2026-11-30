-- ============================================================
-- EcoPulse — Pollution Hotspot Reporter
-- MySQL Schema — schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS ecopulse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ecopulse;

-- ----------------------------------------------------------------
-- Table: reports
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reports (
  id                INT          NOT NULL AUTO_INCREMENT,
  ticket_number     VARCHAR(50)  NOT NULL,
  title             VARCHAR(255) NOT NULL,
  description       TEXT         NOT NULL,
  category          ENUM(
                      'Garbage Burning',
                      'Construction Dust',
                      'Industrial Smoke',
                      'Illegal Dumping'
                    )            NOT NULL,
  state             VARCHAR(100) NULL         DEFAULT 'Maharashtra',
  district          VARCHAR(100) NULL         DEFAULT 'Pune',
  taluka            VARCHAR(100) NULL         DEFAULT 'Pune City',
  village           VARCHAR(100) NULL         DEFAULT NULL,
  ward              VARCHAR(100) NOT NULL,
  complainant_name  VARCHAR(150) NULL         DEFAULT NULL,
  complainant_contact VARCHAR(20) NULL        DEFAULT NULL,
  latitude          DECIMAL(10,8) NOT NULL,
  longitude         DECIMAL(11,8) NOT NULL,
  before_image_url  LONGTEXT     NOT NULL,
  after_image_url   LONGTEXT     NULL        DEFAULT NULL,
  status            ENUM(
                      'Reported',
                      'In Progress',
                      'Resolved'
                    )            NOT NULL     DEFAULT 'Reported',
  citizen_verified  ENUM(
                      'Pending',
                      'Confirmed',
                      'Disputed'
                    )            NOT NULL     DEFAULT 'Pending',
  citizen_feedback  TEXT         NULL         DEFAULT NULL,
  reopen_count      INT          NOT NULL     DEFAULT 0,
  confirmations     INT          NOT NULL     DEFAULT 1,
  exif_verified     BOOLEAN      NOT NULL     DEFAULT FALSE,
  exif_timestamp    DATETIME     NULL         DEFAULT NULL,
  aqi_reading       INT          NULL         DEFAULT NULL,
  resolution_notes  TEXT         NULL         DEFAULT NULL,
  created_at        TIMESTAMP    NOT NULL     DEFAULT CURRENT_TIMESTAMP,
  resolved_at       TIMESTAMP    NULL         DEFAULT NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uq_ticket_number (ticket_number),
  INDEX idx_status          (status),
  INDEX idx_category        (category),
  INDEX idx_district        (district),
  INDEX idx_taluka          (taluka),
  INDEX idx_ward            (ward),
  INDEX idx_confirmations   (confirmations DESC),
  INDEX idx_created_at      (created_at DESC),
  INDEX idx_lat_lng         (latitude, longitude)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ----------------------------------------------------------------
-- Table: confirmations
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS confirmations (
  id               INT          NOT NULL AUTO_INCREMENT,
  report_id        INT          NOT NULL,
  voter_fingerprint VARCHAR(255) NOT NULL,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_report_voter (report_id, voter_fingerprint),
  INDEX idx_report_id (report_id),

  CONSTRAINT fk_confirmations_report
    FOREIGN KEY (report_id) REFERENCES reports(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
