import type { ReactNode } from 'react';
import { Feedback, Loading } from '../components/Feedback';
import { describeError } from '../lib/api';

export function QueryPanel<T>({ query, children, describeFailure = describeError }: {
  query: { data: T | null; loading: boolean; error: unknown; reload: () => void };
  children: (data: T) => ReactNode;
  describeFailure?: (error: unknown) => string;
}) {
  if (query.loading) return <Loading />;
  if (query.error || query.data === null) return <section className="panel form-stack">
    <Feedback>{describeFailure(query.error)}</Feedback>
    <button type="button" className="button" onClick={query.reload}>Yenidən yoxla</button>
  </section>;
  return children(query.data);
}

export function Pages({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  if (total <= 1) return null;
  return <nav className="actions" aria-label="Səhifələr">
    <button type="button" className="button" disabled={page <= 0} onClick={() => onChange(page - 1)}>Əvvəlki</button>
    <span>{page + 1} / {total}</span>
    <button type="button" className="button" disabled={page + 1 >= total} onClick={() => onChange(page + 1)}>Növbəti</button>
  </nav>;
}
