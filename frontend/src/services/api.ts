export interface HealthResponse {
  success: boolean
  message: string
}

const apiBaseUrl = import.meta.env.VITE_API_URL

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const response = value as Record<string, unknown>

  return (
    typeof response.success === 'boolean' &&
    typeof response.message === 'string'
  )
}

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  if (!apiBaseUrl) {
    throw new Error('VITE_API_URL is not configured')
  }

  let response: Response

  try {
    response = await fetch(`${apiBaseUrl.replace(/\/$/, '')}/health`, {
      method: 'GET',
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }

    throw new Error('Could not reach the backend server', { cause: error })
  }

  if (!response.ok) {
    throw new Error(`Backend request failed with status ${response.status}`)
  }

  let data: unknown

  try {
    data = await response.json()
  } catch (error) {
    throw new Error('Backend returned invalid JSON', { cause: error })
  }

  if (!isHealthResponse(data)) {
    throw new Error('Backend returned an unexpected response format')
  }

  if (!data.success) {
    throw new Error(data.message)
  }

  return data
}
