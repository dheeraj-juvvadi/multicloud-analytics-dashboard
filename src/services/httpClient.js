// ═══════════════════════════════════════════════════
// HTTP CLIENT — thin wrapper around fetch
// ═══════════════════════════════════════════════════

import config from './config';

class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/**
 * Generic fetch wrapper with timeout, JSON parsing, and error normalisation.
 */
async function request(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeout ?? config.REQUEST_TIMEOUT_MS,
  );

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...options.headers,
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ApiError(`HTTP ${res.status}: ${res.statusText}`, res.status, body);
    }

    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError('Request timed out', 0, null);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export { request, ApiError };
