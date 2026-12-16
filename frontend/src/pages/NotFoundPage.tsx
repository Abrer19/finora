import { ArrowLeft, Compass } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Logo } from '../components/common/Logo'
import { PageContainer } from '../components/layout/PageContainer'
import { Button } from '../components/ui/Button'
export function NotFoundPage() { const navigate = useNavigate(); return <main className="grid min-h-screen place-items-center py-10"><PageContainer className="text-center"><Logo/><div className="mx-auto mt-16 flex size-16 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Compass className="size-8"/></div><p className="mt-6 text-sm font-bold uppercase tracking-[.16em] text-primary">404 error</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">This page is off the map</h1><p className="mx-auto mt-3 max-w-md text-muted">The page you requested does not exist. Return to Finora's design system preview.</p><Button className="mt-7" leftIcon={<ArrowLeft className="size-4"/>} onClick={() => navigate('/')}>Back to home</Button></PageContainer></main> }
