import { hrefFor, type RouteName } from '../lib/router';

interface SiteHeaderProps {
  route: RouteName;
  today: string;
  timeZone: string;
}

function Asterism({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path d="M4 16.5 12 4l8 12.5" stroke="rgba(231,196,141,0.5)" strokeWidth="0.8" />
      <circle cx="4" cy="16.5" r="1.3" fill="#e7c48d" />
      <circle cx="12" cy="4" r="1" fill="#f2ebdd" />
      <circle cx="20" cy="16.5" r="1.5" fill="#e7c48d" />
    </svg>
  );
}

export default function SiteHeader({ route, today, timeZone }: SiteHeaderProps) {
  const links: Array<{ route: RouteName; label: string }> = [
    { route: 'sky', label: 'Tonight' },
    { route: 'stats', label: 'Record' },
  ];

  return (
    <header className="flex items-center justify-between gap-4 px-5 pt-5 pb-2 sm:px-8 sm:pt-7 lg:px-12">
      <div className="flex items-center gap-2.5">
        <Asterism className="h-6 w-6" />
        <h1 className="font-display text-[20px] leading-none tracking-[-0.01em] text-parchment">
          Constellation
        </h1>
      </div>

      <nav aria-label="Sections" className="flex items-center gap-1 rounded-full border border-hairline bg-white/[0.03] p-1">
        {links.map((link) => {
          const active = route === link.route;
          return (
            <a
              key={link.route}
              href={hrefFor(link.route)}
              aria-current={active ? 'page' : undefined}
              className={`rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors duration-150 ${
                active
                  ? 'bg-white/[0.09] text-parchment'
                  : 'text-ash hover:bg-white/[0.04] hover:text-parchment'
              }`}
            >
              {link.label}
            </a>
          );
        })}
      </nav>

      <p className="hidden text-right text-[11px] leading-tight tracking-[0.04em] text-ash sm:block">
        {timeZone ? timeZone.replace(/_/g, ' ') : 'No timezone yet'}
        <br />
        <span className="text-ash/60">{today || '—'}</span>
      </p>
    </header>
  );
}
