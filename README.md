# Multicloud Analytics Dashboard

Comprehensive analytics dashboard connecting GCP BigQuery, Azure Storage, and Google Gemini AI.

## Project Structure

```
.
├── src/                    # React frontend
│   ├── components/         # UI components
│   ├── hooks/             # Custom React hooks
│   ├── pages/             # Page components
│   ├── services/          # API services & configuration
│   └── App.jsx            # Main app component
├── server/                # Node.js backend
│   ├── scripts/           # Utility scripts
│   ├── data/              # Sample datasets (Azure)
│   └── index.js           # Express server
├── docs/                  # Documentation
├── config/                # Configuration files
├── .env.example           # Environment template
└── package.json           # Dependencies
```

## Quick Start

### Prerequisites
- Node.js 16+
- GCP service account with BigQuery access
- Google Gemini API key
- Azure storage credentials (optional)

### Installation

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/multicloud-analytics-dashboard.git
cd multicloud-analytics-dashboard

# Install dependencies
npm install
cd server && npm install && cd ..

# Set up environment variables
cp .env.example .env
# Edit .env with your actual credentials
```

### Development

```bash
# Start both frontend and server with hot reload
npm run dev

# Or run separately:
npm run dev:client    # Frontend only (port 5173)
npm run dev:server    # Server only (port 4000)
```

### Production Build

```bash
npm run build
npm run preview
```

## API Documentation

See [docs/API_CONFIGURATION.md](docs/API_CONFIGURATION.md) for:
- GCP BigQuery setup
- Google Gemini API configuration
- Azure Blob Storage setup
- Security guidelines
- Troubleshooting

## Features

- 📊 Real-time analytics dashboard
- 🤖 AI-powered insights with Google Gemini
- ☁️ Multi-cloud data integration (GCP, Azure)
- 📈 Forecast modeling
- 🔄 Live polling and auto-refresh
- 💡 Correlation analysis

## Environment Variables

All sensitive configuration goes in `.env` (never commit this):

| Variable | Description | Required |
|----------|-------------|----------|
| `GCP_PROJECT_ID` | Google Cloud Project ID | ✅ |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to GCP service account key | ✅ |
| `GEMINI_API_KEY` | Google Gemini API key | ✅ |
| `AZURE_STORAGE_ACCOUNT` | Azure storage account name | ❌ |
| `AZURE_STORAGE_KEY` | Azure storage key | ❌ |
| `PORT` | Server port (default: 4000) | ❌ |

## Security

⚠️ **Never commit `.env` or credential files to git**

- Credentials are automatically excluded via `.gitignore`
- Use cloud provider secret managers for deployments
- Rotate API keys regularly
- Use minimal IAM permissions

## Deployment

### Deploy to Cloud Run (GCP)

```bash
gcloud run deploy multicloud-dashboard \
  --source . \
  --runtime nodejs18 \
  --set-env-vars GCP_PROJECT_ID=your-id,GEMINI_API_KEY=your-key
```

### Deploy to Azure App Service

```bash
az webapp up --name your-app-name --runtime "node|18-lts"
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is private. See LICENSE file for details.

## Support

For issues and questions:
1. Check [docs/API_CONFIGURATION.md](docs/API_CONFIGURATION.md)
2. Review error logs in `server/telemetry/`
3. Open an issue in the repository

---

**Last Updated**: May 2026
