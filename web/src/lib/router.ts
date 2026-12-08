import { useEffect, useState } from 'react';

export type RouteName = 'sky' | 'stats';

export function routeFromHash(hash: string): RouteName {
  return hash.replace(/^#\/?/, '').startsWith('stats') ? 'stats' : 'sky';
}

export function hrefFor(route: RouteName): string {
  return route === 'stats' ? '#/stats' : '#/';
}

export function useRoute(): { route: RouteName; navigate: (route: RouteName) => void } {
  const [route, setRoute] = useState<RouteName>(() =>
    typeof window === 'undefined' ? 'sky' : routeFromHash(window.location.hash),
  );

  useEffect(() => {
    const onChange = () => setRoute(routeFromHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = (next: RouteName) => {
    const href = hrefFor(next);
    if (window.location.hash !== href) window.location.hash = href;
    setRoute(next);
  };

  return { route, navigate };
}
