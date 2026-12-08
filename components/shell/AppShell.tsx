'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState, useTransition, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { setSiteView } from '@/app/auth/view-actions';
import { signOut } from '@/app/auth/actions';
import SonantMark, { SonantDot } from '@/components/SonantMark';
import HouseMark from '@/components/HouseMark';
import HouseTrackHost from '@/components/HouseTrackPanel';
import { btn } from '@/components/ui';
import { NavSectionProvider, useNavSection } from './nav-section';
import {
  IconBriefcase,
  IconBriefs,
  IconBuilding,
  IconClose,
  IconEye,
  IconInbox,
  IconMenu,
  IconNote,
  IconPlus,
  IconSearch,
  IconSignOut,
  IconSpark,
  IconStar,
  IconUser,
  IconUsers,
  IconWaveform,
} from './icons';

export type ShellData = {
  signedIn: boolean;
  /** Admin UI is showing (a real admin who has not switched to the composer view). */
  isAdmin: boolean;
  /** A real admin, who can switch between the admin and composer views. */
  canSwitchView: boolean;
  name: string;
  email: string;
  offersWaiting: number;
  reviewQueue: number;
  /** Unread project messages for this person (composer side or admin side). */
  projectUnread: number;
  /** Set when this login is on a house's staff: they get that house's tools. */
  staffHouse?: { name: string; slug: string } | null;
  /** Sonant plus the houses this composer added. */
  houses: { slug: string; name: string; mark: 'sonant' | 'thought-collective' }[];
};

type NavItem = {
  href: string;
  label: string;
  icon: (p: { size?: number }) => ReactNode;
  badge?: number;
  /** Ties the item to a "How it works" step on the homepage. */
  flow?: string;
  match: (path: string, tab: string | null) => boolean;
};


const isProfileTab = (tab: string | null) => tab === 'profile' || tab === 'info' || tab === 'settings';

// What you can write for, in the order a composer climbs: practice, then
// library requests, then paid briefs.
function briefItems(data: ShellData): NavItem[] {
  return [
    {
      href: '/practice',
      label: 'Practice',
      icon: IconSpark,
      flow: 'practice',
      match: (p) => p === '/practice',
    },
    {
      href: '/briefs',
      label: 'Library requests',
      icon: IconBriefs,
      flow: 'briefs',
      match: (p) => p === '/briefs' || p.startsWith('/briefs/'),
    },
    {
      href: '/projects',
      label: 'Client projects',
      icon: IconBriefcase,
      badge: data.projectUnread,
      flow: 'projects',
      match: (p) => p === '/projects' || p.startsWith('/projects/'),
    },
  ];
}

function youItems(data: ShellData): NavItem[] {
  return [
    {
      href: '/dashboard?tab=submissions',
      label: 'Submissions',
      icon: IconInbox,
      badge: data.offersWaiting,
      match: (p, tab) => p === '/dashboard' && tab === 'submissions',
    },
    {
      href: '/dashboard',
      label: 'My music',
      icon: IconNote,
      flow: 'music',
      match: (p, tab) => p === '/dashboard' && !isProfileTab(tab) && tab !== 'submissions',
    },
    {
      href: '/dashboard?tab=profile',
      label: 'Profile',
      icon: IconUser,
      flow: 'profile',
      match: (p, tab) => p === '/dashboard' && isProfileTab(tab),
    },
  ];
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="px-3 mb-2 text-[12px] text-[var(--text-dimmer)]">{label}</p>
      {children}
    </div>
  );
}

type NavGroup = { label: string; items: NavItem[] };

const account: NavItem = {
  href: '/dashboard?tab=profile',
  label: 'Account',
  icon: IconUser,
  match: (p, tab) => p === '/dashboard' && isProfileTab(tab),
};

/**
 * A house's own team: their briefs (with the public page composers see), then
 * the composers they work with. The flow keys light up from the
 * getting-started steps on their home.
 */
function staffGroups(data: ShellData): NavGroup[] {
  const slug = data.staffHouse?.slug ?? '';
  const tabIs = (id: string) => (p: string, tab: string | null) => p === '/admin' && tab === id;
  return [
    {
      label: 'Briefs',
      items: [
        { href: '/admin?tab=new', label: 'New brief', icon: IconPlus, match: tabIs('new') },
        {
          href: '/admin?tab=briefs',
          label: 'Library requests',
          icon: IconBriefs,
          flow: 'requests',
          match: (p, tab) => (p === '/admin' && tab === 'briefs') || p.startsWith('/briefs/'),
        },
        {
          href: '/projects',
          label: 'Client projects',
          icon: IconBriefcase,
          badge: data.projectUnread,
          flow: 'projects',
          match: (p, tab) => p === '/projects' || p.startsWith('/projects/') || (p === '/admin' && tab === 'projects'),
        },
      ],
    },
    {
      label: 'Composers',
      items: [
        { href: '/admin', label: 'Submissions', icon: IconInbox, badge: data.reviewQueue, flow: 'queue', match: (p, tab) => p === '/admin' && !tab },
        { href: '/admin?tab=roster', label: 'Roster', icon: IconStar, match: tabIs('roster') },
      ],
    },
    {
      label: data.staffHouse?.name ?? 'Your house',
      items: [
        {
          href: `/${slug}`,
          label: 'House page',
          icon: IconBuilding,
          flow: 'house',
          match: (p, tab) => p === `/${slug}` || (p === '/admin' && tab === 'profile'),
        },
        { href: '/admin?tab=catalog', label: 'Catalog', icon: IconWaveform, match: tabIs('catalog') },
        account,
      ],
    },
  ];
}

/** The Sonant team: every house's briefs, the composers behind them, and Sonant's own tools. */
function adminGroups(data: ShellData): NavGroup[] {
  const tabIs = (id: string) => (p: string, tab: string | null) => p === '/admin' && tab === id;
  return [
    {
      label: 'Briefs',
      items: [
        { href: '/admin?tab=new', label: 'New brief', icon: IconPlus, match: tabIs('new') },
        {
          href: '/admin?tab=briefs',
          label: 'Library requests',
          icon: IconBriefs,
          match: (p, tab) => (p === '/admin' && tab === 'briefs') || p.startsWith('/briefs/'),
        },
        {
          href: '/projects',
          label: 'Client projects',
          icon: IconBriefcase,
          badge: data.projectUnread,
          match: (p, tab) => p === '/projects' || p.startsWith('/projects/') || (p === '/admin' && tab === 'projects'),
        },
      ],
    },
    {
      label: 'Composers',
      items: [
        { href: '/admin', label: 'Submissions', icon: IconInbox, badge: data.reviewQueue, match: (p, tab) => p === '/admin' && !tab },
        { href: '/admin?tab=roster', label: 'Roster', icon: IconStar, match: tabIs('roster') },
        { href: '/admin?tab=scout', label: 'Scout', icon: IconEye, match: tabIs('scout') },
        { href: '/admin?tab=signups', label: 'Sign-ups', icon: IconUsers, match: tabIs('signups') },
      ],
    },
    {
      label: 'Sonant',
      items: [
        { href: '/admin?tab=catalog', label: 'Catalog', icon: IconWaveform, match: tabIs('catalog') },
        { href: '/admin?tab=houses', label: 'Houses', icon: IconBuilding, match: tabIs('houses') },
        account,
      ],
    },
  ];
}

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname() ?? '';
  const tab = useSearchParams().get('tab');
  const section = useNavSection();
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => {
        // A page can claim its item when the address alone is ambiguous.
        const active = section ? item.flow === section : item.match(pathname, tab);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              data-flow-target={item.flow}
              className={`flow-ring group flex items-center gap-3 h-9 px-3 rounded-xl text-[14px] transition-colors ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--border-card)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
              }`}
            >
              <span className={active ? 'text-[var(--signal)]' : 'text-[var(--text-dim)] group-hover:text-[var(--text-secondary)]'}>
                <Icon size={16} />
              </span>
              <span className="flex-1 truncate">{item.label}</span>
              {!!item.badge && item.badge > 0 && (
                <span className="min-w-5 h-5 px-1.5 rounded-full bg-[var(--signal)] text-[#0A0A0A] text-[11px] font-semibold flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function initials(name: string, email: string) {
  const source = name.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'S';
}

function ViewSwitch({ asComposer, row = false }: { asComposer: boolean; row?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  function toggle() {
    start(async () => {
      await setSiteView(asComposer ? 'admin' : 'composer');
      router.refresh();
    });
  }
  if (row) {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="group w-full flex items-center gap-3 h-9 px-3 rounded-xl text-[14px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors disabled:opacity-50"
      >
        <span className="text-[var(--text-dim)] group-hover:text-[var(--text-secondary)]">
          <IconEye size={16} />
        </span>
        <span className="flex-1 truncate text-left">{pending ? 'Switching…' : 'View as a composer'}</span>
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} disabled={pending} className={btn('secondary', 'sm', 'shrink-0')}>
      {pending ? 'Switching…' : 'Back to admin'}
    </button>
  );
}

/** The logo is the Home item: it lights up on the portal homepage. */
function HomeLink({ onNavigate }: { onNavigate?: () => void }) {
  const active = usePathname() === '/';
  return (
    <Link
      href="/"
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-colors ${
        active ? 'bg-[var(--bg-elevated)] shadow-[inset_0_0_0_1px_var(--border-card)]' : 'hover:bg-[var(--accent-soft)]'
      }`}
    >
      <SonantMark size={26} />
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold tracking-[-0.02em] leading-tight">
          Sonant<SonantDot />
        </span>
        <span className={`block text-[12px] leading-tight ${active ? 'text-[var(--signal)]' : 'text-[var(--text-dim)]'}`}>Write to spec</span>
      </span>
    </Link>
  );
}

/** The houses a composer belongs to, then the way to find more. */
function HouseLinks({ houses, onNavigate }: { houses: ShellData['houses']; onNavigate?: () => void }) {
  const pathname = usePathname() ?? '';
  const row = (active: boolean) =>
    `group flex items-center gap-3 h-9 px-3 rounded-xl text-[14px] transition-colors ${
      active
        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--border-card)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
    }`;
  return (
    <div>
      <p className="px-3 mb-2 text-[12px] text-[var(--text-dimmer)]">Houses</p>
      <ul className="flex flex-col gap-0.5">
        {houses.filter((h) => h.mark !== 'sonant').map((h) => {
          const active = pathname === `/${h.slug}`;
          return (
            <li key={h.slug}>
              <Link href={`/${h.slug}`} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={row(active)}>
                <HouseMark house={h} size={18} />
                <span className="flex-1 truncate">{h.name}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link href="/houses" onClick={onNavigate} aria-current={pathname === '/houses' ? 'page' : undefined} className={row(pathname === '/houses')}>
            <span className={pathname === '/houses' ? 'text-[var(--signal)]' : 'text-[var(--text-dim)] group-hover:text-[var(--text-secondary)]'}>
              <IconSearch size={16} />
            </span>
            <span className="flex-1 truncate">Find houses</span>
          </Link>
        </li>
      </ul>
    </div>
  );
}

function SidebarContent({ data, onNavigate }: { data: ShellData; onNavigate?: () => void }) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-3 pt-4 pb-6">
        <HomeLink onNavigate={onNavigate} />
      </div>

      <nav className="flex-1 overflow-y-auto app-scroll px-3 flex flex-col gap-7" aria-label="Main">
        <Suspense fallback={null}>
          {data.isAdmin ? (
            // The admin view is for running houses. Composer pages are one click away under View as a composer.
            <>
              {adminGroups(data).map((g) => (
                <Section key={g.label} label={g.label}>
                  <NavLinks items={g.items} onNavigate={onNavigate} />
                </Section>
              ))}
              {data.canSwitchView && <ViewSwitch asComposer={false} row />}
            </>
          ) : data.staffHouse ? (
            // A house's own team only needs their house. Composer sections stay out of the way.
            <>
              {staffGroups(data).map((g) => (
                <Section key={g.label} label={g.label}>
                  <NavLinks items={g.items} onNavigate={onNavigate} />
                </Section>
              ))}
            </>
          ) : (
            <>
              <Section label="Briefs">
                <NavLinks items={briefItems(data)} onNavigate={onNavigate} />
              </Section>
              <Section label="You">
                <NavLinks items={youItems(data)} onNavigate={onNavigate} />
              </Section>
              <HouseLinks houses={data.houses} onNavigate={onNavigate} />
            </>
          )}
        </Suspense>
      </nav>

      <div className="px-3 pb-4 pt-4 flex flex-col gap-3">
        {data.signedIn ? (
          <>
            <div className="flex items-center gap-3 px-2 py-1.5">
              <span className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[11px] font-semibold text-[var(--text-secondary)] shrink-0">
                {initials(data.name, data.email)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium truncate">{data.name || 'Composer'}</p>
                <p className="text-[12px] text-[var(--text-dim)] truncate">{data.email}</p>
              </div>
              <form action={signOut}>
                <button
                  type="submit"
                  title="Sign out"
                  aria-label="Sign out"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:bg-[var(--accent-soft)] transition-colors"
                >
                  <IconSignOut size={15} />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4">
            <p className="text-[14px] font-medium tracking-[-0.01em]">Real sync work</p>
            <p className="mt-1 text-[12px] text-[var(--text-dim)] leading-snug">Free to join. Write to briefs from music libraries and supervisors.</p>
            <div className="mt-3.5 flex flex-col gap-2">
              <Link href="/signup" onClick={onNavigate} className={btn('primary', 'sm', 'w-full')}>
                Create an account
              </Link>
              <Link href="/login" prefetch={false} onClick={onNavigate} className={btn('ghost', 'sm', 'w-full')}>
                Sign in
              </Link>
            </div>
          </div>
        )}
        <div className="px-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--text-dimmer)]">
          {data.staffHouse && !data.isAdmin ? (
            <a href="mailto:hello@sonant.ac" className="hover:text-[var(--text-secondary)] transition-colors">
              Help
            </a>
          ) : (
            <>
              <Link href="/#faq" onClick={onNavigate} className="hover:text-[var(--text-secondary)] transition-colors">
                FAQ
              </Link>
              <Link href="/#how" onClick={onNavigate} className="hover:text-[var(--text-secondary)] transition-colors">
                Composers
              </Link>
              <Link href="/for-houses" onClick={onNavigate} className="hover:text-[var(--text-secondary)] transition-colors">
                Music houses
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The four places you go most, for the bar along the bottom of a phone. */
function tabItems(data: ShellData): NavItem[] {
  if (data.isAdmin || data.staffHouse) {
    const groups = data.isAdmin ? adminGroups(data) : staffGroups(data);
    return groups.flatMap((g) => g.items).filter((i) => i.label !== 'New brief' && i.label !== 'Client projects').slice(0, 4);
  }
  const [practice, library] = briefItems(data);
  const [submissions, music] = youItems(data);
  return [
    { ...practice, label: 'Practice' },
    { ...library, label: 'Requests' },
    music,
    submissions,
  ];
}

/** A floating bar of four tabs on a phone, the way music apps do it. Hidden from the desktop up. */
function TabBar({ data }: { data: ShellData }) {
  const pathname = usePathname() ?? '';
  const tab = useSearchParams().get('tab');
  const section = useNavSection();
  useEffect(() => {
    document.documentElement.classList.add('has-tabbar');
    return () => document.documentElement.classList.remove('has-tabbar');
  }, []);
  return (
    <nav
      aria-label="Tabs"
      className="no-print lg:hidden fixed inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
      style={{ bottom: 'calc(10px + env(safe-area-inset-bottom))' }}
    >
      <ul className="pointer-events-auto flex w-full max-w-[420px] p-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-card)]/80 backdrop-blur-xl shadow-[0_10px_40px_rgba(0,0,0,0.55)]">
        {tabItems(data).map((item) => {
          const active = section ? item.flow === section : item.match(pathname, tab);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1 min-w-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative h-12 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-dim)] active:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={18} />
                <span className="text-[10.5px] leading-none truncate max-w-full px-1">{item.label}</span>
                {!!item.badge && item.badge > 0 && (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 h-4 px-1 rounded-full bg-[var(--signal)] text-[#0A0A0A] text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function AppShell({ data, children }: { data: ShellData; children: ReactNode }) {
  const pathname = usePathname();
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath !== null && drawerPath === pathname;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerPath(null);
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [drawerOpen]);

  return (
    <NavSectionProvider>
    <div className="flex-1 flex min-h-screen">
      <aside className="no-print hidden lg:block fixed inset-y-0 left-0 z-30 w-[248px] border-r border-[var(--border-base)] bg-[var(--bg-sidebar)]">
        <SidebarContent data={data} />
      </aside>

      <div className="flex-1 min-w-0 flex flex-col lg:pl-[248px] print:pl-0">
        <header className="no-print lg:hidden sticky top-0 z-40 h-14 px-4 flex items-center justify-between border-b border-[var(--border-base)] bg-[var(--bg-base)]/85 backdrop-blur-md">
          <Link href="/" className="flex items-center gap-2.5">
            <SonantMark size={22} />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">
              Sonant<SonantDot />
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerPath(pathname)}
            aria-label="Open menu"
            className="relative w-10 h-10 -mr-2 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--accent-soft)]"
          >
            <IconMenu size={18} />
            {(data.offersWaiting > 0 || data.projectUnread > 0 || (data.isAdmin && data.reviewQueue > 0)) && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--signal)]" />
            )}
          </button>
        </header>

        {data.canSwitchView && !data.isAdmin && (
          <div className="no-print sticky top-14 lg:top-0 z-30 flex items-center justify-between gap-3 px-5 md:px-10 py-2.5 bg-[var(--signal-soft)] border-b border-[var(--signal-line)] backdrop-blur-md">
            <p className="text-[13px] text-[var(--signal)] flex items-center gap-2">
              <IconEye size={14} /> You are seeing the site as a composer. Admin tools are hidden.
            </p>
            <ViewSwitch asComposer />
          </div>
        )}
        <main className="flex-1 min-w-0">{children}</main>
        {data.signedIn && <div className="lg:hidden shrink-0 h-[var(--tabbar-h,0px)]" aria-hidden="true" />}
        {(data.isAdmin || !!data.staffHouse) && <HouseTrackHost />}
      </div>

      {data.signedIn && (
        <Suspense fallback={null}>
          <TabBar data={data} />
        </Suspense>
      )}

      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerPath(null)}
            className="absolute inset-0 bg-black/70 animate-fade"
          />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-[300px] bg-[var(--bg-sidebar)] border-r border-[var(--border-card)] animate-drawer">
            <button
              type="button"
              onClick={() => setDrawerPath(null)}
              aria-label="Close menu"
              className="absolute top-5 right-3 w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-soft)]"
            >
              <IconClose size={16} />
            </button>
            <SidebarContent data={data} onNavigate={() => setDrawerPath(null)} />
          </div>
        </div>
      )}
    </div>
    </NavSectionProvider>
  );
}
