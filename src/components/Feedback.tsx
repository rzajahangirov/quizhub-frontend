import type { ReactNode } from 'react';

export function Feedback({ variant = 'error', children }: { variant?: 'error' | 'success' | 'info'; children: ReactNode }) {
  return <p className={'feedback ' + variant} role={variant === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export function Loading({ label = 'Yüklənir…' }: { label?: string }) {
  return <p className="loading" role="status">{label}</p>;
}
