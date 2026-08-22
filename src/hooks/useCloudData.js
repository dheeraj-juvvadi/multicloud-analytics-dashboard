// ═══════════════════════════════════════════════════
// useCloudData — Main data hook
// Fetches all data from GCP BigQuery, runs analytics engine, polls on interval
// ═══════════════════════════════════════════════════

import { useState, useEffect, useCallback, useRef } from 'react';
import gcpService from '../services/gcpService';
import azureService from '../services/azureService';
import analyticsEngine from '../services/analyticsEngine';
import config from '../services/config';

const LAST_GOOD_CACHE_KEY = 'nexus:last-good-cloud-data:v1';

function loadLastGoodSnapshot() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_GOOD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.fetchedAt) parsed.fetchedAt = new Date(parsed.fetchedAt);
    return parsed;
  } catch {
    return null;
  }
}

function persistLastGoodSnapshot(snapshot) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_GOOD_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / browser privacy errors.
  }
}

/**
 * @typedef {'idle'|'loading'|'success'|'error'} Status
 */

export default function useCloudData() {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [degradedSources, setDegradedSources] = useState([]);
  const [lastSync, setLastSync] = useState(null);

  // Raw GCP data
  const [gcpData, setGcpData] = useState(null);

  // Blinkit-specific overview data
  const [overview, setOverview] = useState(null);
  const [azureOverview, setAzureOverview] = useState(null);
  const [deliveryData, setDeliveryData] = useState(null);
  const [marketingData, setMarketingData] = useState(null);
  const [feedbackData, setFeedbackData] = useState(null);
  const [customerSegments, setCustomerSegments] = useState(null);
  const [productData, setProductData] = useState(null);
  const [copilotRecommendations, setCopilotRecommendations] = useState([]);
  const [azureCopilotRecommendations, setAzureCopilotRecommendations] = useState([]);
  const [changeTelemetry, setChangeTelemetry] = useState(null);

  const [gcpHealth, setGcpHealth] = useState(null);
  const [azureHealth, setAzureHealth] = useState(null);
  const [forecastHealth, setForecastHealth] = useState(null);

  // Processed analytics output
  const [analytics, setAnalytics] = useState({
    merged: [],
    correlations: [],
    insights: [],
    recommendations: [],
  });

  const fetchIntervalRef = useRef(null);
  const uiIntervalRef = useRef(null);
  const bufferRef = useRef(null); // holds latest fetched data silently

  // Silent fetch — stores data in buffer, does NOT update UI state
  const fetchSilent = useCallback(async () => {
    try {
      const prev = bufferRef.current || loadLastGoodSnapshot() || {};

      const [
        salesRes,
        activityRes,
        overviewRes,
        deliveryRes,
        marketingRes,
        feedbackRes,
        customerRes,
        productRes,
        copilotRes,
        azureOverviewRes,
        azureCopilotRes,
        telemetryRes,
      ] =
        await Promise.allSettled([
          gcpService.getSalesData(),
          gcpService.getUserActivity(),
          gcpService.getOverview(),
          gcpService.getDeliveryData(),
          gcpService.getMarketingData(),
          gcpService.getFeedbackData(),
          gcpService.getCustomerSegments(),
          gcpService.getProductData(),
          gcpService.getCopilotRecommendations(),
          azureService.getOverview(),
          azureService.getCopilotRecommendations(),
          azureService.getTelemetry(),
        ]);

      const salesRows = salesRes.status === 'fulfilled'
        ? (salesRes.value?.data ?? prev.salesRows ?? [])
        : (prev.salesRows ?? []);
      const activityRows = activityRes.status === 'fulfilled'
        ? (activityRes.value?.data ?? prev.activityRows ?? [])
        : (prev.activityRows ?? []);

      let result = prev.analytics || {
        merged: [],
        correlations: [],
        insights: [],
        recommendations: [],
      };

      try {
        if (config.ANALYTICS_API_BASE) {
          result = await analyticsEngine.fetchRemote();
        } else {
          result = analyticsEngine.process(salesRows, activityRows);
        }
      } catch (analyticsErr) {
        console.warn('[useCloudData] Analytics engine failed, using last-known-good analytics:', analyticsErr);
      }

      const sourceResults = [
        { key: 'gcp-sales', response: salesRes },
        { key: 'gcp-activity', response: activityRes },
        { key: 'gcp-overview', response: overviewRes },
        { key: 'gcp-delivery', response: deliveryRes },
        { key: 'gcp-marketing', response: marketingRes },
        { key: 'gcp-feedback', response: feedbackRes },
        { key: 'gcp-customers', response: customerRes },
        { key: 'gcp-products', response: productRes },
        { key: 'gcp-copilot', response: copilotRes },
        { key: 'azure-overview', response: azureOverviewRes },
        { key: 'azure-copilot', response: azureCopilotRes },
        { key: 'azure-telemetry', response: telemetryRes },
      ];
      const failedSources = sourceResults
        .filter(({ response }) => response.status === 'rejected')
        .map(({ key, response }) => ({
          key,
          message: response.reason?.message || 'Unknown source error',
        }));

      setDegradedSources(failedSources);

      const criticalFailures = failedSources.filter((source) =>
        ['gcp-sales', 'gcp-activity', 'gcp-overview'].includes(source.key));

      if (criticalFailures.length === 3) {
        throw new Error(failedSources[0].message);
      }

      // Store in buffer (not in React state — no re-render)
      bufferRef.current = {
        salesRows,
        activityRows,
        gcpData: activityRows,
        overview: overviewRes.status === 'fulfilled' ? overviewRes.value : prev.overview,
        azureOverview: azureOverviewRes.status === 'fulfilled' ? azureOverviewRes.value : prev.azureOverview,
        deliveryData: deliveryRes.status === 'fulfilled' ? (deliveryRes.value?.data ?? prev.deliveryData ?? []) : (prev.deliveryData ?? []),
        marketingData: marketingRes.status === 'fulfilled' ? (marketingRes.value?.data ?? prev.marketingData ?? []) : (prev.marketingData ?? []),
        feedbackData: feedbackRes.status === 'fulfilled' ? (feedbackRes.value?.data ?? prev.feedbackData ?? []) : (prev.feedbackData ?? []),
        customerSegments: customerRes.status === 'fulfilled' ? (customerRes.value?.data ?? prev.customerSegments ?? []) : (prev.customerSegments ?? []),
        productData: productRes.status === 'fulfilled' ? (productRes.value?.data ?? prev.productData ?? []) : (prev.productData ?? []),
        copilotRecommendations: copilotRes.status === 'fulfilled' ? (copilotRes.value?.data ?? prev.copilotRecommendations ?? []) : (prev.copilotRecommendations ?? []),
        azureCopilotRecommendations: azureCopilotRes.status === 'fulfilled' ? (azureCopilotRes.value?.data ?? prev.azureCopilotRecommendations ?? []) : (prev.azureCopilotRecommendations ?? []),
        changeTelemetry: telemetryRes.status === 'fulfilled' ? (telemetryRes.value ?? prev.changeTelemetry ?? null) : (prev.changeTelemetry ?? null),
        analytics: result,
        fetchedAt: new Date(),
      };

      persistLastGoodSnapshot({
        ...bufferRef.current,
        fetchedAt: bufferRef.current.fetchedAt?.toISOString?.() || new Date().toISOString(),
      });

      console.log(`[useCloudData] 📡 Data fetched silently at ${bufferRef.current.fetchedAt.toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Kolkata' })} IST`);
    } catch (err) {
      console.error('[useCloudData] Silent fetch failed:', err);
      throw err;
    }
  }, []);

  // Push buffer → UI state (causes re-render)
  const pushToUI = useCallback(() => {
    const buf = bufferRef.current;
    if (!buf) return;

    setGcpData(buf.gcpData);
    setOverview(buf.overview);
    setAzureOverview(buf.azureOverview ?? null);
    setDeliveryData(buf.deliveryData);
    setMarketingData(buf.marketingData);
    setFeedbackData(buf.feedbackData);
    setCustomerSegments(buf.customerSegments);
    setProductData(buf.productData);
    setCopilotRecommendations(buf.copilotRecommendations ?? []);
    setAzureCopilotRecommendations(buf.azureCopilotRecommendations ?? []);
    setChangeTelemetry(buf.changeTelemetry ?? null);
    setAnalytics(buf.analytics);
    setLastSync(buf.fetchedAt);
    setStatus('success');

    console.log(`[useCloudData] 🖥️  UI refreshed at ${new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Kolkata' })} IST`);
  }, []);

  // Full initial fetch — resolves only after the UI state is committed.
  const fetchAll = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      await fetchSilent();
      pushToUI();
    } catch (err) {
      console.error('[useCloudData] Fetch failed:', err);
      setError(err.message || 'Failed to fetch data from GCP BigQuery');
      setStatus('error');
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }, [fetchSilent, pushToUI]);

  // GCP health check only (non-blocking)
  const checkHealth = useCallback(async () => {
    try {
      const [gcpRes, azureRes, forecastRes] = await Promise.allSettled([
        gcpService.healthCheck(),
        azureService.healthCheck(),
        gcpService.forecastHealthCheck(),
      ]);

      if (gcpRes.status === 'fulfilled') {
        setGcpHealth({ status: 'connected', ...gcpRes.value });
      } else {
        setGcpHealth({ status: 'disconnected', error: gcpRes.reason?.message || 'Unknown GCP error' });
      }

      if (azureRes.status === 'fulfilled') {
        setAzureHealth({ status: 'connected', ...azureRes.value });
      } else {
        setAzureHealth({ status: 'disconnected', error: azureRes.reason?.message || 'Unknown Azure error' });
      }

      if (forecastRes.status === 'fulfilled') {
        setForecastHealth({ status: 'connected', ...forecastRes.value });
      } else {
        setForecastHealth({ status: 'disconnected', error: forecastRes.reason?.message || 'Unknown forecast error' });
      }
    } catch (err) {
      setGcpHealth({ status: 'disconnected', error: err.message });
      setAzureHealth({ status: 'disconnected', error: err.message });
      setForecastHealth({ status: 'disconnected', error: err.message });
    }
  }, []);

  // Initial fetch + two separate intervals
  useEffect(() => {
    const cached = loadLastGoodSnapshot();
    if (cached) {
      bufferRef.current = cached;
      pushToUI();
    }

    fetchAll();     // immediate load
    checkHealth();

    // Fetch data silently every 5s
    fetchIntervalRef.current = setInterval(() => {
      fetchSilent();
      checkHealth();
    }, config.POLL_INTERVAL_MS);

    // Push to UI every 15s
    uiIntervalRef.current = setInterval(() => {
      pushToUI();
    }, config.UI_REFRESH_MS);

    return () => {
      clearInterval(fetchIntervalRef.current);
      clearInterval(uiIntervalRef.current);
    };
  }, [fetchAll, fetchSilent, pushToUI, checkHealth]);

  return {
    status,
    error,
    degradedSources,
    lastSync,
    gcpData,
    gcpHealth,
    analytics,
    degradedSources,
    overview,
    azureOverview,
    deliveryData,
    marketingData,
    feedbackData,
    customerSegments,
    productData,
    copilotRecommendations,
    azureCopilotRecommendations,
    changeTelemetry,
    azureHealth,
    forecastHealth,
    refetch: fetchAll,
  };
}
