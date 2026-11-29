export interface ApiResponse<T> {
    data: T;
    error?: string;
}

export const apiClient = {
    async get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
        const url = new URL(path, window.location.origin);
        if (params) {
            Object.entries(params).forEach(([key, value]) => {
                if (value !== undefined) {
                    url.searchParams.append(key, value.toString());
                }
            });
        }

        const response = await fetch(url.toString());
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            const err = new Error(errorData.message || `Failed to fetch from ${path}`) as Error & {
                code?: string;
                status?: number;
            };
            err.code = errorData.code;
            err.status = response.status;
            throw err;
        }

        return response.json();
    },

    async post<T>(path: string, body: unknown): Promise<T> {
        const response = await fetch(path, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || `Failed to post to ${path}`);
        }

        return response.json();
    }
};
