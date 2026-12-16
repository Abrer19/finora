import { Activity, ArrowLeft, CheckCircle2, RefreshCw, ServerCrash } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Logo } from '../components/common/Logo'
import { PageContainer } from '../components/layout/PageContainer'
import { ThemeToggle } from '../components/common/ThemeToggle'
import { checkHealth } from '../services/api'
type ConnectionStatus = 'loading' | 'success' | 'error'
export function HealthPage() {
  const [status, setStatus] = useState<ConnectionStatus>('loading'); const [message, setMessage] = useState('Checking server connection…'); const [retryCount, setRetryCount] = useState(0)
  useEffect(() => { const controller = new AbortController(); const connect = async () => { setStatus('loading'); setMessage('Checking server connection…'); try { const health = await checkHealth(controller.signal); setStatus('success'); setMessage(health.message) } catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; setStatus('error'); setMessage(error instanceof Error ? error.message : 'An unexpected error occurred') } }; void connect(); return () => controller.abort() }, [retryCount])
  const content = { loading: { title: 'Checking connection', icon: <RefreshCw className="size-7 animate-spin"/>, tone: 'text-warning bg-warning/10' }, success: { title: 'Backend connected', icon: <CheckCircle2 className="size-7"/>, tone: 'text-success bg-success/10' }, error: { title: 'Backend unavailable', icon: <ServerCrash className="size-7"/>, tone: 'text-danger bg-danger/10' } }[status]
  return <main className="min-h-screen"><PageContainer><header className="flex items-center justify-between py-5"><Logo/><ThemeToggle/></header><div className="grid min-h-[calc(100vh-96px)] place-items-center py-12"><Card className="w-full max-w-lg overflow-hidden"><div className="border-b border-border bg-surface-elevated/60 px-5 py-4"><Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-foreground"><ArrowLeft className="size-4"/>Design system</Link></div><div className="p-6 text-center sm:p-10" aria-live="polite"><span className={`mx-auto flex size-14 items-center justify-center rounded-2xl ${content.tone}`}>{content.icon}</span><p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-primary">Finora API status</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">{content.title}</h1><p className="mt-3 min-h-6 text-sm text-muted">{message}</p><Button className="mt-7" onClick={() => setRetryCount((count) => count + 1)} disabled={status === 'loading'} loading={status === 'loading'} leftIcon={<Activity className="size-4"/>}>Retry connection</Button></div></Card></div></PageContainer></main>
}
