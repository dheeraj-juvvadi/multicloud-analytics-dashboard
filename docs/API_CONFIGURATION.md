# API Configuration Guide

## Overview
This project connects to multiple cloud providers (GCP BigQuery, Azure Storage, Google Gemini AI) and serves a React dashboard.

## Required APIs & Services

### 1. Google Cloud Platform (GCP)

#### BigQuery
- **Service**: Data warehouse for analytics
- **Setup**: Create a service account and download the JSON key
- **Environment Variables**:
  - `GCP_PROJECT_ID`: Your GCP project ID
  - `BQ_DATASET`: BigQuery dataset name (default: 'blinkit')
  - `GOOGLE_APPLICATION_CREDENTIALS`: Path to service account JSON key
  
```bash
# Example
export GCP_PROJECT_ID="my-project-id"
export BQ_DATASET="blinkit"
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account-key.json"
```

#### Gemini API
- **Service**: AI-powered insights and forecasting
- **Setup**: Enable Gemini API in GCP Console, create API key
- **Environment Variables**:
  - `GEMINI_API_KEY`: Primary API key
  - `GEMINI_API_KEY_BACKUP`: Backup API key (optional)
  - `GEMINI_MODEL_PRIMARY`: Model version (default: 'gemini-3-flash')

```bash
# Example
export GEMINI_API_KEY="your-api-key-here"
export GEMINI_API_KEY_BACKUP="your-backup-key-here"
export GEMINI_MODEL_PRIMARY="gemini-3-flash"
```

### 2. Microsoft Azure

#### Azure Blob Storage
- **Service**: Cloud file storage for datasets
- **Setup**: Create a storage account and container
- **Environment Variables**:
  - `AZURE_STORAGE_ACCOUNT`: Storage account name
  - `AZURE_STORAGE_CONTAINER`: Container name (default: 'azure-demo-datasets')
  - `AZURE_STORAGE_KEY`: Primary or secondary key
  - `AZURE_STORAGE_CONNECTION_STRING`: Full connection string (alternative)
  - `AZURE_STORAGE_SAS_TOKEN`: Shared Access Signature (optional)
  - `AZURE_STORAGE_REQUIRE_LIVE`: Require live connection (default: true)

```bash
# Example with connection string
export AZURE_STORAGE_ACCOUNT="myaccount"
export AZURE_STORAGE_CONTAINER="azure-demo-datasets"
export AZURE_STORAGE_KEY="your-storage-key"
export AZURE_STORAGE_CONNECTION_STRING="DefaultEndpointsProtocol=https;AccountName=...;AccountKey=...;"
```

### 3. Server Configuration

- `PORT`: Express server port (default: 4000)
- `NODE_ENV`: Environment mode (development/production)

```bash
# Example
export PORT=4000
export NODE_ENV=development
```

### 4. Frontend Configuration

Edit `.env` in the root directory:

```
# Module endpoints (change if using remote services)
VITE_GCP_API_BASE=http://localhost:4000/api/gcp
VITE_AZURE_API_BASE=http://localhost:4000/api/azure
VITE_ANALYTICS_API_BASE=

# Polling intervals (milliseconds)
VITE_POLL_INTERVAL_MS=30000
VITE_UI_REFRESH_MS=15000
```

## Security Guidelines

⚠️ **CRITICAL**: Never commit API keys or credentials to version control

1. ✅ Store all sensitive values in `.env` (local only, not committed)
2. ✅ Use `.env.example` as a template for required variables
3. ✅ Use separate API keys for development/production
4. ✅ Rotate keys regularly
5. ✅ Use role-based access control (IAM) with minimal permissions
6. ✅ Enable audit logging for API usage

## Local Development Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Fill in your API credentials in `.env`

3. Start the development server:
   ```bash
   npm run dev
   ```

## Deployment

For production deployments, use your cloud provider's secret management:
- **GCP**: Cloud Secret Manager
- **Azure**: Key Vault
- **AWS**: Secrets Manager

## Troubleshooting

### "GOOGLE_APPLICATION_CREDENTIALS not set"
- Ensure the path to your service account JSON is correct
- Check that the file exists and is readable

### Gemini API fails
- Verify API key is enabled in GCP Console
- Check quota limits haven't been exceeded
- Try backup key if primary fails

### Azure connection fails
- Verify storage account name and key
- Check connection string format
- Ensure container exists

---

For more details, see individual service documentation in the `docs/` directory.
