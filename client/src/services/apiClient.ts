import { ApiErrorResponse, ApiSuccessResponse } from '../types/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Array<{ field: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Array<{ field: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T, M = undefined>(
  path: string,
  options: RequestInit = {},
): Promise<ApiSuccessResponse<T, M>> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiClientError(
      response.status,
      'NETWORK_ERROR',
      'Unable to parse server response. Please try again.',
    );
  }

  if (!response.ok) {
    const errPayload = payload as ApiErrorResponse;
    throw new ApiClientError(
      response.status,
      errPayload?.error?.code || 'REQUEST_FAILED',
      errPayload?.error?.message || 'Something went wrong. Please try again.',
      errPayload?.error?.details,
    );
  }

  return payload as ApiSuccessResponse<T, M>;
}
