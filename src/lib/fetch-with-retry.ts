import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios';

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function axiosGetWithRetry<T = unknown>(
    url: string,
    config: AxiosRequestConfig & { retries?: number; retryDelayMs?: number } = {},
): Promise<AxiosResponse<T>> {
    const { retries = 2, retryDelayMs = 350, timeout = 10_000, ...rest } = config;
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await axios.get<T>(url, { timeout, ...rest });
        } catch (err: unknown) {
            lastError = err;
            if (axios.isCancel(err)) throw err;
            const status = (err as { response?: { status?: number } })?.response?.status;
            const retryable = status == null || RETRYABLE_STATUSES.has(status);
            if (!retryable || attempt === retries) {
                throw err;
            }
            await delay(retryDelayMs * (attempt + 1));
        }
    }

    throw lastError;
}

export async function fetchWithRetry(
    input: RequestInfo | URL,
    init: RequestInit & { retries?: number; retryDelayMs?: number; timeoutMs?: number } = {},
): Promise<Response> {
    const { retries = 1, retryDelayMs = 300, timeoutMs = 9000, signal, ...rest } = init;
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const composedSignal = signal ?? AbortSignal.timeout(timeoutMs);
            const res = await fetch(input, { ...rest, signal: composedSignal });
            if (res.ok || !RETRYABLE_STATUSES.has(res.status) || attempt === retries) {
                return res;
            }
        } catch (err) {
            lastError = err;
            if (attempt === retries) throw err;
        }
        await delay(retryDelayMs * (attempt + 1));
    }

    throw lastError instanceof Error ? lastError : new Error('Request failed');
}
