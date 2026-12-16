import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { LandingPage } from './pages/LandingPage'
import { Skeleton } from './components/ui/Feedback'

const DesignSystemPage = lazy(() => import('./pages/DesignSystemPage').then((module) => ({ default: module.DesignSystemPage })))
const HealthPage = lazy(() => import('./pages/HealthPage').then((module) => ({ default: module.HealthPage })))
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage').then((module) => ({ default: module.ComingSoonPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))

export default function App() {
  return <Suspense fallback={<main className="mx-auto min-h-screen max-w-[1440px] p-6"><Skeleton className="h-16 w-full"/><Skeleton className="mt-10 h-[60vh] w-full"/></main>}><Routes><Route path="/" element={<LandingPage/>}/><Route path="/design-system" element={<DesignSystemPage/>}/><Route path="/health" element={<HealthPage/>}/><Route path="/login" element={<ComingSoonPage mode="login"/>}/><Route path="/register" element={<ComingSoonPage mode="register"/>}/><Route path="*" element={<NotFoundPage/>}/></Routes></Suspense>
}
