import { hrefFor, type RouteName } from '../lib/router';
import { shortDate, weekdayShort } from '../lib/dates';

interface SiteHeaderProps {
  route: RouteName;
  today: string;
  timeZone: string;
}

/** A four-point star with a companion: the almanac's printer's mark. */
function Asterism({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 26 26" aria-hidden="true" className={className} fill="none">
      <path
        d="M13 2.5c.6 4.2 2.4 6 6.5 6.6-4.1.6-5.9 2.4-6.5 6.6-.6-4.2-2.4-6-6.5-6.6 4.1-.6 5.9-2.4 6.5-6.6Z"
        fill="url(#starGold)"
      />
      <path
        d="M7 19.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z"
        fill="rgba(230,192,136,0.55)"
      />
      <circle cx="20.5" cy="20" r="1.1" fill="rgba(247,240,228,0.5)" />
      <defs>
        <linearGradient id="starGold" x1="6" y1="2" x2="19" y2="16" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffdfac" />
          <stop offset="1" stopColor="#d9a86a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const LINKS: { route: RouteName; label: string; index: string }[] = [
  { route: 'sky', label: 'Sky', index: '01' },
  { route: 'stats', label: 'Record', index: '02' },
];

export default function SiteHeader({ route, today, timeZone }: SiteHeaderProps) {
  return (
    <header className="relative z-20">
      <div className="mx-auto flex h-[68px] max-w-[1560px] items-center gap-3 px-5 sm:h-[78px] sm:gap-5 sm:px-8 lg:px-12">
        <a
          href={hrefFor('sky')}
          className="group flex items-center gap-3 rounded-lg py-1 focus-visible:outline-offset-6"
        >
          <Asterism className="h-6 w-6 transition-transform duration-700 ease-soft group-hover:rotate-[26deg]" />
          <span className="flex flex-col leading-none">
            <h1 className="display text-[24px] leading-none tracking-[-0.03em] text-parchment sm:text-[29px]">
              Constellation
            </h1>
            <span className="mt-1 hidden font-mono text-[8.5px] uppercase tracking-[0.34em] text-ash/50 sm:block">
              tabula noctis
            </span>
          </span>
        </a>

        <span aria-hidden="true" className="mx-1 hidden h-8 w-px bg-hairline md:block" />
        <p className="hidden max-w-[16ch] font-display text-[13px] italic leading-[1.3] text-ash/70 md:block">
          an almanac of small promises
        </p>

        <nav aria-label="Primary" className="ml-auto flex items-center gap-1 sm:gap-2">
          {LINKS.map((link) => {
            const active = link.route === route;
            return (
              <a
                key={link.route}
                href={hrefFor(link.route)}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex min-h-[44px] items-center gap-2 rounded-lg px-3 transition-colors duration-200 ease-soft sm:min-h-0 sm:px-4 sm:py-2.5 ${
                  active ? 'text-parchment' : 'text-ash/65 hover:text-parchment'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`font-mono text-[9px] tracking-[0.14em] ${
                    active ? 'text-gold/80' : 'text-ash/35'
                  }`}
                >
                  {link.index}
                </span>
                <span className="font-mono text-[10.5px] uppercase leading-none tracking-[0.2em]">
                  {link.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-3 -bottom-px h-px origin-left bg-gold transition-transform duration-300 ease-soft sm:inset-x-4 ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 border-l border-hairline pl-5 text-right lg:flex">
          <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold/60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-gold" />
          </span>
          <div>
            <p className="label leading-[1.6] text-parchment/80">
              {weekdayShort(today)} · {shortDate(today)}
            </p>
            <p className="font-mono text-[9px] uppercase leading-[1.6] tracking-[0.18em] text-ash/40">
              {timeZone}
            </p>
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="h-px w-full bg-linear-to-r from-transparent via-hairline-strong to-transparent"
      />
    </header>
  );
}
