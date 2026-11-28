let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

const envApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

export function resolveApiUrl(path: string): string {
  if (!envApiUrl) {
    return path;
  }
  const base = envApiUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (base.endsWith('/api') && cleanPath.startsWith('/api/')) {
    return `${base}${cleanPath.slice(4)}`;
  }
  return `${base}${cleanPath}`;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const finalUrl = resolveApiUrl(url);
  const res = await fetch(finalUrl, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function recordImpact(
  eventName: 'guidance_started' | 'document_uploaded' | 'document_fields_confirmed' | 'legal_source_retrieved' | 'action_plan_saved' | 'task_completed' | 'government_service_saved' | 'case_brief_generated' | 'consultation_requested' | 'demo_journey_started',
  module: string,
  metadata: Record<string, string | number | boolean> = {},
): Promise<void> {
  try {
    await apiFetch('/api/impact/event', {
      method: 'POST',
      body: JSON.stringify({ eventName, module, metadata }),
    });
  } catch {
    // Impact telemetry must never block the citizen workflow.
  }
}
