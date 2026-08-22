import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useCloudData from './useCloudData';
import gcpService from '../services/gcpService';
import azureService from '../services/azureService';

function rejectAll(service, names, message) {
  names.forEach((name) => vi.spyOn(service, name).mockRejectedValue(new Error(message)));
}

describe('useCloudData', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.stubGlobal('setInterval', vi.fn(() => 1));
    vi.stubGlobal('clearInterval', vi.fn());
  });

  it('reports success and degraded sources when one source remains available', async () => {
    const overview = { orders: { totalOrders: 10 } };

    rejectAll(gcpService, ['getSalesData', 'getDeliveryData'], 'source unavailable');
    rejectAll(gcpService, ['getUserActivity', 'getMarketingData'], 'source unavailable');
    rejectAll(gcpService, ['getFeedbackData', 'getCustomerSegments'], 'source unavailable');
    rejectAll(gcpService, ['getProductData', 'getCopilotRecommendations'], 'source unavailable');
    vi.spyOn(gcpService, 'getOverview').mockResolvedValue({ data: overview });
    rejectAll(azureService, ['getOverview', 'getCopilotRecommendations', 'getTelemetry'], 'Azure unavailable');

    const { result } = renderHook(() => useCloudData());

    await waitFor(async () => {
      await result.current.refetch();
      expect(result.current.status).toBe('success');
    });
    expect(result.current.degradedSources.length).toBeGreaterThan(0);
    expect(result.current.overview).toEqual({ data: overview });
  });

  it('reports an error when every source fails', async () => {
    rejectAll(gcpService, ['getSalesData', 'getUserActivity', 'getOverview'], 'GCP offline');
    rejectAll(gcpService, ['getDeliveryData', 'getMarketingData', 'getFeedbackData'], 'GCP offline');
    rejectAll(gcpService, ['getCustomerSegments', 'getProductData', 'getCopilotRecommendations'], 'GCP offline');
    rejectAll(azureService, ['getOverview', 'getCopilotRecommendations', 'getTelemetry'], 'Azure offline');

    const { result } = renderHook(() => useCloudData());

    await waitFor(async () => {
      await result.current.refetch();
      expect(result.current.status).toBe('error');
    });
    expect(result.current.error).toContain('offline');
  });
});
