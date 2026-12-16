import { useInView, useMotionValue, useReducedMotion, animate } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { formatCurrency } from '../../utils/currency'

export function AnimatedCounter({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null); const visible = useInView(ref, { once: true, margin: '-40px' }); const reduced = useReducedMotion(); const motionValue = useMotionValue(reduced ? value : 0); const [display, setDisplay] = useState(reduced ? value : 0)
  useEffect(() => motionValue.on('change', (latest) => setDisplay(Math.round(latest))), [motionValue])
  useEffect(() => { if (!visible || reduced) return; const controls = animate(motionValue, value, { duration: .8, ease: 'easeOut' }); return controls.stop }, [motionValue, reduced, value, visible])
  return <span ref={ref} className={className}>{formatCurrency(display)}</span>
}
