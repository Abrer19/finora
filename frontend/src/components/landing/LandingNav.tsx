import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '../common/Logo'
import { ThemeToggle } from '../common/ThemeToggle'
import { PageContainer } from '../layout/PageContainer'
import { Button } from '../ui/Button'
import { cn } from '../../utils/cn'

const links = [{ href: '#features', label: 'Features' }, { href: '#how-it-works', label: 'How it works' }, { href: '#preview', label: 'Preview' }, { href: '#faq', label: 'FAQ' }]
export function LandingNav() {
  const [open, setOpen] = useState(false); const [scrolled, setScrolled] = useState(false)
  useEffect(() => { const onScroll = () => setScrolled(window.scrollY > 16); onScroll(); addEventListener('scroll', onScroll, { passive: true }); return () => removeEventListener('scroll', onScroll) }, [])
  useEffect(() => { if (!open) return; const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }; addEventListener('keydown', close); return () => removeEventListener('keydown', close) }, [open])
  return <header className={cn('sticky top-0 z-50 border-b border-transparent transition duration-200', scrolled && 'border-border/80 bg-background/90 shadow-sm backdrop-blur-xl')}><PageContainer className="flex h-16 items-center justify-between"><Logo/><nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">{links.map((link) => <a key={link.href} href={link.href} className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-surface-elevated hover:text-foreground">{link.label}</a>)}</nav><div className="hidden items-center gap-2 md:flex"><ThemeToggle/><Link to="/login"><Button variant="ghost" size="sm">Log in</Button></Link><Link to="/register"><Button size="sm">Get started</Button></Link></div><button type="button" onClick={() => setOpen((value) => !value)} className="flex size-10 items-center justify-center rounded-xl border border-border bg-surface md:hidden" aria-label={open ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={open}>{open ? <X className="size-5"/> : <Menu className="size-5"/>}</button></PageContainer>{open && <nav className="border-t border-border bg-background px-4 py-4 md:hidden" aria-label="Mobile navigation"><div className="mx-auto flex max-w-[1440px] flex-col gap-1">{links.map((link) => <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 text-sm font-semibold text-foreground hover:bg-surface-elevated">{link.label}</a>)}<div className="my-2 h-px bg-border"/><ThemeToggle/><div className="mt-3 grid grid-cols-2 gap-2"><Link to="/login"><Button variant="outline" className="w-full">Log in</Button></Link><Link to="/register"><Button className="w-full">Get started</Button></Link></div></div></nav>}</header>
}
