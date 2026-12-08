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
      <path d="M7 19.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" fill="rgba(230,192,136,0.55)" />
      <circle cx="20.5" cy="20" r="1.1" fill="rgba(246,239,226,0.5)" />
      <defs>
        <linearGradient id="starGold" x1="6" y1="2" x2="19" y2="16" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f5dcae" />
          <stop offset="1" stopColor="#d9a86a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const LINKS: { route: RouteName; label: string }[] = [
  { route: 'sky', label: 'Sky' },
  { route: 'stats', label: 'Record' },
];

export default function SiteHeader({ route, today, timeZone }: SiteHeaderProps) {
  return (
    <header className="relative z-20">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-5 sm:h-[74px] sm:gap-4 sm:px-8 lg:px-14">
        <a
          href={hrefFor('sky')}
          className="group flex items-center gap-2.5 rounded-lg py-1 focus-visible:outline-offset-6"
        >
          <Asterism className="h-[22px] w-[22px] transition-transform duration-500 ease-soft group-hover:rotate-[18deg]" />
          <h1 className="display text-[20px] leading-none tracking-[-0.015em] text-parchment sm:text-[22px]">
            Constellation
          </h1>
        </a>

        <span aria-hidden="true" className="mx-1 hidden h-4 w-px bg-hairline md:block" />
        <p className="hidden font-display text-[12.5px] italic leading-none text-ash/80 md:block">
          an almanac of small things
        </p>

        <nav aria-label="Primary" className="ml-auto flex items-center gap-0.5 sm:gap-1">
          {LINKS.map((link) => {
            const active = link.route === route;
            return (
              <a
                key={link.route}
                href={hrefFor(link.route)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[44px] items-center rounded-lg px-3 font-mono text-[10.5px] uppercase leading-none tracking-[0.2em] transition-colors duration-200 ease-soft hover:text-parchment sm:min-h-0 sm:px-4 sm:py-2.5 ${
                  active ? 'text-parchment' : 'text-ash/70'
                }`}
              >
                {link.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-3 -bottom-px h-px origin-left bg-gold transition-transform duration-300 ease-soft sm:inset-x-4 ${
                    active ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 border-l border-hairline pl-4 text-right lg:flex">
          <p className="label leading-[1.5]">
            {weekdayShort(today)} · {shortDate(today)}
          </p>
          <p className="font-mono text-[10px] leading-[1.5] tracking-[0.12em] text-ash/45">
            {timeZone}
          </p>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="h-px w-full bg-gradient-to-r from-transparent via-hairline-strong to-transparent"
      />
    </header>
  );
}
