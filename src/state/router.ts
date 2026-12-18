import { useEffect, useState } from 'react';

export interface Route {
  path: string[];
  query: URLSearchParams;
  raw: string;
}

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [p, q = ''] = h.split('?');
  const path = p.split('/').filter(Boolean);
  return { path: path.length ? path : ['overview'], query: new URLSearchParams(q), raw: h };
}

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(to: string) {
  const target = `#/${to.replace(/^#?\/?/, '')}`;
  if (window.location.hash !== target) window.location.hash = target;
}

/** Update query params on the current page without adding history noise for each keystroke. */
export function setQuery(patch: Record<string, string | null | undefined>, replace = true) {
  const r = parse();
  const q = new URLSearchParams(r.query);
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === '') q.delete(k);
    else q.set(k, v);
  }
  const qs = q.toString();
  const target = `#/${r.path.join('/')}${qs ? `?${qs}` : ''}`;
  if (replace) {
    window.history.replaceState(null, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else window.location.hash = target;
}
