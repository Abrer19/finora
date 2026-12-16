import type { HTMLAttributes } from 'react'
import { cn } from '../../utils/cn'
export const Card = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => <div className={cn('rounded-card border border-border bg-surface shadow-card', className)} {...props}/>
export const CardHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5 pb-3 sm:p-6 sm:pb-3', className)} {...props}/>
export const CardTitle = ({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) => <h3 className={cn('m-0 text-base font-bold text-foreground', className)} {...props}/>
export const CardDescription = ({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) => <p className={cn('mt-1 text-sm text-muted', className)} {...props}/>
export const CardContent = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5 pt-2 sm:p-6 sm:pt-3', className)} {...props}/>
export const CardFooter = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => <div className={cn('flex items-center gap-3 border-t border-border p-5 sm:px-6', className)} {...props}/>
