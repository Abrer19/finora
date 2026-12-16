import { LoaderCircle } from 'lucide-react'
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../utils/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; leftIcon?: ReactNode; rightIcon?: ReactNode }
const variants = { primary: 'bg-primary text-white hover:bg-primary-hover dark:text-slate-950', secondary: 'bg-surface-elevated text-foreground hover:bg-border', outline: 'border border-border bg-surface text-foreground hover:bg-surface-elevated', ghost: 'text-foreground hover:bg-surface-elevated', danger: 'bg-danger text-white hover:brightness-90 dark:text-slate-950' }
const sizes = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-4 text-sm', lg: 'h-12 px-5 text-base' }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant = 'primary', size = 'md', loading = false, disabled, leftIcon, rightIcon, children, ...props }, ref) => (
  <button ref={ref} disabled={disabled || loading} aria-busy={loading || undefined} className={cn('inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition-[transform,background-color,opacity] duration-150 active:scale-[.98] disabled:pointer-events-none disabled:opacity-50', variants[variant], sizes[size], className)} {...props}>
    {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : leftIcon}{children}{!loading && rightIcon}
  </button>
))
Button.displayName = 'Button'
