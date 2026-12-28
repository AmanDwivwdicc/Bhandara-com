import { Link, NavLink, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  BellRing,
  CalendarPlus,
  ChevronDown,
  LogOut,
  Map,
  Menu,
  Plus,
  Trophy,
  UserRound,
} from 'lucide-react';
import { KarmaBadge } from '@/components/karma/KarmaBadge';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/auth-context';
import { useMyKarma } from '@/hooks/useMyKarma';
import { cn, formatCount, initials } from '@/lib/utils';

const NAV_LINKS = [
  { to: '/explore', label: 'Explore', icon: Map },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/add', label: 'Add update', icon: Plus },
  { to: '/my-events', label: 'My updates', icon: CalendarPlus },
];

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'rounded-full px-3 py-2 text-sm font-semibold transition-colors',
    isActive ? 'bg-maroon-100/80 text-maroon-900' : 'text-ink-soft hover:bg-maroon-700/6 hover:text-maroon-900',
  );
}

export function Header() {
  const { user, isLoading, logout, openAuthDialog } = useAuth();
  const myKarma = useMyKarma();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await logout();
      toast.success('Logged out. See you at the next celebration!');
      navigate('/');
    } catch {
      toast.error('Could not log out cleanly. Please check your connection and try again.');
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-maroon-900/8 bg-cream-50/92 shadow-header backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo />

        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} className={navLinkClass}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {isLoading ? (
            <div className="h-10 w-24 animate-pulse rounded-full bg-maroon-900/10" aria-hidden="true" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-full border border-maroon-900/12 bg-cream-50 py-1 pl-1 pr-2.5 text-sm font-semibold text-maroon-900 shadow-sm transition-colors hover:border-maroon-900/25 focus-visible:outline-2 focus-visible:outline-saffron-500"
                  aria-label={`Account menu for ${user.name}`}
                >
                  <span className="grid size-8 place-items-center rounded-full bg-maroon-700 text-xs font-bold text-cream-50">
                    {initials(user.name)}
                  </span>
                  <span className="hidden max-w-28 truncate sm:inline">{user.name.split(' ')[0]}</span>
                  <ChevronDown className="size-4 text-ink-muted" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel className="normal-case tracking-normal">
                  <span className="block text-sm font-bold text-maroon-900">{user.name}</span>
                  <span className="block truncate text-xs font-medium text-ink-muted">{user.email}</span>
                  {myKarma.data ? (
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <KarmaBadge badge={myKarma.data.badge} size="xs" />
                      <span className="text-[11px] font-semibold text-ink-soft">
                        {formatCount(myKarma.data.karma)} karma
                      </span>
                    </span>
                  ) : null}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/leaderboard">
                    <Trophy aria-hidden="true" /> Leaderboard
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/my-events">
                    <CalendarPlus aria-hidden="true" /> My updates
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/add">
                    <Plus aria-hidden="true" /> Add an update
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/explore">
                    <Map aria-hidden="true" /> Explore nearby
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/nearby-alerts">
                    <BellRing aria-hidden="true" /> Nearby alerts
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void handleLogout()}>
                  <LogOut aria-hidden="true" /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => openAuthDialog('login')}
              >
                Log in
              </Button>
              <Button size="sm" className="hidden sm:inline-flex" onClick={() => openAuthDialog('register')}>
                Join free
              </Button>
            </>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="md:hidden" aria-label="Open navigation menu">
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-60">
              {NAV_LINKS.map((link) => (
                <DropdownMenuItem key={link.to} asChild>
                  <Link to={link.to}>
                    <link.icon aria-hidden="true" /> {link.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {user ? (
                <>
                  <DropdownMenuLabel className="normal-case tracking-normal">
                    <span className="flex items-center gap-2 text-sm font-bold text-maroon-900">
                      <UserRound className="size-4" aria-hidden="true" /> {user.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-medium text-ink-muted">{user.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                    <Link to="/nearby-alerts">
                      <BellRing aria-hidden="true" /> Nearby alerts
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleLogout()}>
                    <LogOut aria-hidden="true" /> Log out
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem onSelect={() => openAuthDialog('login')}>
                    <UserRound aria-hidden="true" /> Log in
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => openAuthDialog('register')}>
                    <Plus aria-hidden="true" /> Create free account
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
