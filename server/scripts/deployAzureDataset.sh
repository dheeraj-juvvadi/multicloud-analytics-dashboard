#!/usr/bin/env bash
set -euo pipefail

# Deploys generated CSV files to Azure Blob Storage.
# Requires Azure CLI authentication and target storage account/container.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR="${SCRIPT_DIR}/../data/azure"

if [[ ! -d "${DATA_DIR}" ]]; then
  echo "Dataset folder not found at ${DATA_DIR}. Run generateAzureDataset.js first."
  exit 1
fi

: "${AZURE_STORAGE_ACCOUNT:?Set AZURE_STORAGE_ACCOUNT env var}"
: "${AZURE_STORAGE_CONTAINER:?Set AZURE_STORAGE_CONTAINER env var}"

echo "Checking Azure login..."
az account show > /dev/null

echo "Ensuring container exists..."
az storage container create \
  --name "${AZURE_STORAGE_CONTAINER}" \
  --account-name "${AZURE_STORAGE_ACCOUNT}" \
  --auth-mode login \
  --only-show-errors > /dev/null

echo "Uploading CSV and manifest files..."
az storage blob upload-batch \
  --destination "${AZURE_STORAGE_CONTAINER}" \
  --account-name "${AZURE_STORAGE_ACCOUNT}" \
  --source "${DATA_DIR}" \
  --pattern "*.csv" \
  --auth-mode login \
  --only-show-errors

az storage blob upload \
  --container-name "${AZURE_STORAGE_CONTAINER}" \
  --file "${DATA_DIR}/manifest.json" \
  --name "manifest.json" \
  --account-name "${AZURE_STORAGE_ACCOUNT}" \
  --auth-mode login \
  --overwrite \
  --only-show-errors > /dev/null

echo "Upload complete. Files now available in: ${AZURE_STORAGE_ACCOUNT}/${AZURE_STORAGE_CONTAINER}"
