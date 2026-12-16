import { ArrowLeft, Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/common/Logo'
import { ThemeToggle } from '../components/common/ThemeToggle'
import { PageContainer } from '../components/layout/PageContainer'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
export function ComingSoonPage({ mode }: { mode: 'login' | 'register' }) { return <main className="min-h-screen"><PageContainer><header className="flex items-center justify-between py-5"><Logo/><ThemeToggle/></header><div className="grid min-h-[calc(100vh-90px)] place-items-center py-10"><Card className="w-full max-w-lg p-7 text-center sm:p-10"><span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Check className="size-5"/></span><p className="mt-6 text-xs font-bold uppercase tracking-[.15em] text-primary">Coming in the next step</p><h1 className="mt-3 text-3xl font-extrabold tracking-tight text-foreground">{mode === 'login' ? 'Log in to Finora' : 'Create your Finora account'}</h1><p className="mt-4 leading-7 text-muted">The secure backend flow is ready. The real {mode === 'login' ? 'login' : 'registration'} form will be implemented in the next frontend authentication step.</p><Link to="/"><Button className="mt-7" variant="outline" leftIcon={<ArrowLeft className="size-4"/>}>Back to landing page</Button></Link></Card></div></PageContainer></main> }
