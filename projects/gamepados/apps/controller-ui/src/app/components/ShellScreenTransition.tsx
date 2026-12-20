import type { ReactNode } from 'react';
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';

/** One short fade-through per route. The root waits for exit before entry;
 * nested content must not replay its own entrance when the route mounts. */
export function ShellScreenTransition({ children, direction, className, skipEntrance = false, screen }: {
  children: ReactNode; direction: -1 | 1; className: string; skipEntrance?: boolean;
  /** data-screen for the Home <-> controller / editor motion (App.tsx coverThrough, redesign.css section 27). */
  screen?: string;
}) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  const connectScreen = direction === -1;
  const normalTransition = { duration: reduced ? 0 : .2, ease: [.22, 1, .36, 1] as const };
  return <motion.div
    data-testid={connectScreen ? 'connect-screen-transition' : 'dashboard-screen-transition'}
    // Use settled values, not initial=false: descendants must still animate on tab changes.
    // One `transform` string: run by the browser on the GPU, not in JavaScript (motion.ts, AT_REST).
    initial={{ opacity: reduced || skipEntrance ? 1 : 0, transform: reduced || skipEntrance ? 'translateY(0px)' : 'translateY(4px)' }}
    animate={{ opacity: 1, transform: 'translateY(0px)', transitionEnd: { transform: 'none' }, transition: normalTransition }}
    variants={{ leaving: { opacity: 0,
      transition: { duration: reduced ? 0 : .10, ease: 'easeOut' } } }}
    exit="leaving"
    transition={normalTransition}
    style={{ pointerEvents: present ? 'auto' : 'none', backfaceVisibility: 'hidden' }}
    className={className} data-screen={screen}>
    {children}
  </motion.div>;
}
