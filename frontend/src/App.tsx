import { useEffect, useState } from 'react'
import './App.css'
import { checkHealth } from './services/api'

type ConnectionStatus = 'loading' | 'success' | 'error'

function App() {
  const [status, setStatus] = useState<ConnectionStatus>('loading')
  const [message, setMessage] = useState('Checking server connection...')
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function connectToBackend() {
      setStatus('loading')
      setMessage('Checking server connection...')

      try {
        const health = await checkHealth(controller.signal)

        setStatus('success')
        setMessage(health.message)
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }

        setStatus('error')
        setMessage(
          error instanceof Error ? error.message : 'An unexpected error occurred',
        )
      }
    }

    void connectToBackend()

    return () => {
      controller.abort()
    }
  }, [retryCount])

  const statusTitle = {
    loading: 'Checking server connection...',
    success: 'Backend Connected',
    error: 'Backend Disconnected',
  }[status]

  return (
    <main className="app-shell">
      <section className="connection-card" aria-live="polite">
        <p className="eyebrow">Finora API Status</p>
        <div className="status-heading">
          <span className={`status-indicator ${status}`} aria-hidden="true" />
          <h1>{statusTitle}</h1>
        </div>
        <p className="status-message">{message}</p>
        <button
          type="button"
          onClick={() => setRetryCount((count) => count + 1)}
          disabled={status === 'loading'}
        >
          Retry Connection
        </button>
      </section>
    </main>
  )
}

export default App
