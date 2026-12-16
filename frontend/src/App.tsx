import { Route, Routes } from 'react-router-dom'
import { DesignSystemPage } from './pages/DesignSystemPage'
import { HealthPage } from './pages/HealthPage'
import { NotFoundPage } from './pages/NotFoundPage'
export default function App() { return <Routes><Route path="/" element={<DesignSystemPage/>}/><Route path="/design-system" element={<DesignSystemPage/>}/><Route path="/health" element={<HealthPage/>}/><Route path="*" element={<NotFoundPage/>}/></Routes> }
