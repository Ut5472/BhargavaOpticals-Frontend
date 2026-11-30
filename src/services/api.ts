
const API_BASE = "/api";

type CsrfResponse = {
    headerName: string;
    token: string;
};

let csrfToken: CsrfResponse | null = null;

export async function getCsrfToken(): Promise<CsrfResponse | null> {
    const response = await fetch(`${API_BASE}/auth/csrf`, {
        method: "GET",
        credentials: "include",
    });

    if (!response.ok) {
        throw new Error("Unable to initialize security token.");
    }

    csrfToken = await response.json();
    return csrfToken;
}

type ApiOptions = Omit<RequestInit, "headers"> & {
    headers?: Record<string, string>;
};

export async function apiRequest<T>(
    path: string,
    options: ApiOptions = {},
): Promise<T> {
    const method = (options.method ?? "GET").toUpperCase();
    const headers: Record<string, string> = {
        ...options.headers,
    };

    const hasBody = options.body !== undefined && options.body !== null;

    if (hasBody && !(options.body instanceof FormData)) {
        headers["Content-Type"] ??= "application/json";
    }

    const requiresCsrfToken = !["GET", "HEAD", "OPTIONS"].includes(method);

    if (requiresCsrfToken) {
        if (!csrfToken) {
            await getCsrfToken();
        }

        headers[csrfToken!.headerName] = csrfToken!.token;
    }

    let response: Response;

    for (let attempt = 0; ; attempt += 1) {
        response = await fetch(`${API_BASE}${path}`, {
            ...options,
            method,
            headers,
            credentials: "include",
        });

        if (response.status !== 403 || !requiresCsrfToken || attempt > 0) {
            break;
        }

        const previousHeaderName = csrfToken?.headerName;
        csrfToken = null;
        const refreshedToken = await getCsrfToken();
        if (!refreshedToken) {
            throw new Error("Unable to refresh security token.");
        }
        if (previousHeaderName && previousHeaderName !== refreshedToken.headerName) {
            delete headers[previousHeaderName];
        }
        headers[refreshedToken.headerName] = refreshedToken.token;
    }

    if (response.status === 401) {
        window.dispatchEvent(new Event("app:session-expired"));
        throw new Error("Your session has expired. Please log in again.");
    }

    if (response.status === 403) {
        csrfToken = null;
        throw new Error("Request forbidden. Please retry or log in again.");
    }

    if (!response.ok) {
        let message = `Request failed (${response.status}).`;

        try {
            const body = await response.json();
            message = body.message ?? message;
        } catch {
            // Keep the default error if the response isn't JSON.
        }

        throw new Error(message);
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return response.json() as Promise<T>;
}
