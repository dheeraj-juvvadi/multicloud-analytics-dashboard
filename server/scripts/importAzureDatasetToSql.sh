#!/usr/bin/env bash
set -euo pipefail

# Loads Azure demo CSV files into Azure SQL Database tables using sqlcmd + BULK INSERT.
# Assumes files are already in Azure Blob Storage with a SAS token and accessible URL.

: "${AZ_SQL_SERVER:?Set AZ_SQL_SERVER (example: myserver.database.windows.net)}"
: "${AZ_SQL_DB:?Set AZ_SQL_DB}"
: "${AZ_SQL_USER:?Set AZ_SQL_USER}"
: "${AZ_SQL_PASSWORD:?Set AZ_SQL_PASSWORD}"
: "${AZ_BLOB_BASE_URL:?Set AZ_BLOB_BASE_URL (container URL)}"
: "${AZ_BLOB_SAS_TOKEN:?Set AZ_BLOB_SAS_TOKEN}"

SQL_FILE="$(mktemp)"
cat > "${SQL_FILE}" <<'SQL'
IF OBJECT_ID('dbo.crm_accounts', 'U') IS NULL
CREATE TABLE dbo.crm_accounts (
  account_id NVARCHAR(32) PRIMARY KEY,
  account_name NVARCHAR(255),
  region NVARCHAR(64),
  segment NVARCHAR(64),
  plan_tier NVARCHAR(64),
  monthly_recurring_revenue INT,
  churn_risk_score FLOAT,
  open_opportunities INT,
  renewal_date DATETIME2,
  created_at DATETIME2
);

IF OBJECT_ID('dbo.support_tickets', 'U') IS NULL
CREATE TABLE dbo.support_tickets (
  ticket_id NVARCHAR(32) PRIMARY KEY,
  account_id NVARCHAR(32),
  created_at DATETIME2,
  channel NVARCHAR(64),
  category NVARCHAR(64),
  severity NVARCHAR(32),
  status NVARCHAR(64),
  first_response_minutes INT,
  resolution_hours INT,
  csat_rating INT
);

IF OBJECT_ID('dbo.cloud_incidents', 'U') IS NULL
CREATE TABLE dbo.cloud_incidents (
  incident_id NVARCHAR(32) PRIMARY KEY,
  event_time DATETIME2,
  region NVARCHAR(64),
  service_name NVARCHAR(64),
  severity NVARCHAR(32),
  outage_minutes INT,
  impacted_accounts INT,
  estimated_revenue_at_risk INT,
  recovered BIT
);

IF OBJECT_ID('dbo.policy_evaluations', 'U') IS NULL
CREATE TABLE dbo.policy_evaluations (
  evaluation_id NVARCHAR(32) PRIMARY KEY,
  account_id NVARCHAR(32),
  evaluated_at DATETIME2,
  policy_type NVARCHAR(128),
  status NVARCHAR(32),
  risk_score FLOAT,
  action_blocked BIT,
  owning_team NVARCHAR(64)
);
SQL

sqlcmd -S "${AZ_SQL_SERVER}" -d "${AZ_SQL_DB}" -U "${AZ_SQL_USER}" -P "${AZ_SQL_PASSWORD}" -i "${SQL_FILE}"
rm -f "${SQL_FILE}"

echo "Tables created."
echo "Use Azure Data Factory, Synapse pipeline, or OPENROWSET with SAS URL to load CSVs from Blob into these tables."
