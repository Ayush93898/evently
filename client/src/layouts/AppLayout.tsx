import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Search, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../features/auth/AuthContext';
import { getUserInitials } from '../utils/format';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    await logout();
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'font-body text-label-lg text-primary border-b-2 border-primary py-5'
      : 'font-body text-label-lg text-on-surface-variant hover:text-on-surface py-5 transition-colors duration-state-change';

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-40 bg-surface border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-10">
            <Link
              to="/"
              className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
            >
              <BrandLogo size={24} />
              <span className="font-headline text-title-md sm:text-title-lg tracking-widest text-on-surface uppercase">
                EVENTLY
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
              <NavLink to="/" end className={navLinkClass}>
                Explore
              </NavLink>
              <NavLink to="/search" className={navLinkClass}>
                Search
              </NavLink>
              {isAuthenticated && (
                <NavLink to="/bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={navLinkClass}>
                  Admin Console
                </NavLink>
              )}
            </nav>
          </div>

          {/* Desktop Auth Controls */}
          <div className="hidden md:flex items-center gap-3">
            {!isAuthenticated ? (
              <>
                <Link
                  to="/auth?mode=login"
                  className="inline-flex items-center justify-center px-4 py-2 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high font-body text-label-lg transition-colors duration-state-change"
                >
                  Log in
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="inline-flex items-center justify-center px-4 py-2 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change"
                >
                  Sign up
                </Link>
              </>
            ) : (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="true"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-surface-container border border-outline-variant hover:border-outline transition-colors duration-state-change"
                >
                  <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-headline text-label-md">
                    {getUserInitials(user!.name)}
                  </span>
                  <span className="font-body text-label-md text-on-surface">
                    {user!.name.split(' ')[0]}
                  </span>
                  <ChevronDown className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 rounded-md bg-surface-container-high border border-outline-variant py-1.5 z-50">
                    <div className="px-4 py-2 border-b border-outline-variant">
                      <p className="font-body text-label-md text-on-surface truncate">
                        {user!.name}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant truncate">
                        {user!.email}
                      </p>
                    </div>
                    <Link
                      to="/bookings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="block px-4 py-2 text-body-md text-on-surface hover:bg-surface-container-highest"
                    >
                      My Bookings
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-4 py-2 text-body-md text-on-surface hover:bg-surface-container-highest"
                      >
                        Admin Console
                      </Link>
                    )}
                    <div className="my-1 border-t border-outline-variant" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2 text-body-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest"
                    >
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Action Icons */}
          <div className="flex md:hidden items-center gap-2">
            <Link
              to="/search"
              aria-label="Search events"
              className="inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-scrim/75 flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation"
            className="bg-surface-container-low text-on-surface border-l border-outline-variant p-6 max-w-xs w-full h-full flex flex-col justify-between"
          >
            <div>
              <header className="flex items-center justify-between mb-6">
                <span className="font-headline text-title-lg tracking-widest uppercase">
                  EVENTLY
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-8 h-8 inline-flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </header>

              <nav className="flex flex-col gap-2">
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2.5 rounded text-on-surface hover:bg-surface-container font-body text-label-lg"
                >
                  Explore
                </Link>
                <Link
                  to="/search"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2.5 rounded text-on-surface hover:bg-surface-container font-body text-label-lg"
                >
                  Search Events
                </Link>
                {isAuthenticated && (
                  <Link
                    to="/bookings"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 rounded text-on-surface hover:bg-surface-container font-body text-label-lg"
                  >
                    My Bookings
                  </Link>
                )}
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 rounded text-secondary hover:bg-surface-container font-body text-label-lg"
                  >
                    Admin Console
                  </Link>
                )}

                <div className="my-2 border-t border-outline-variant" />

                {!isAuthenticated ? (
                  <Link
                    to="/auth"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 rounded bg-primary-container text-on-primary-container text-center font-body text-label-lg"
                  >
                    Log in / Sign up
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-2.5 rounded bg-surface-container-high border border-outline-variant text-on-surface text-center font-body text-label-lg"
                  >
                    Sign out ({user!.name.split(' ')[0]})
                  </button>
                )}
              </nav>
            </div>

            {isAuthenticated && (
              <div className="border-t border-outline-variant pt-4 flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-headline text-label-md">
                  {getUserInitials(user!.name)}
                </span>
                <div className="min-w-0">
                  <p className="font-body text-label-md text-on-surface truncate">{user!.name}</p>
                  <p className="font-body text-body-sm text-on-surface-variant truncate">
                    {user!.email}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <main className="flex-1">{children}</main>

      <footer className="bg-surface-container-lowest border-t border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2">
            <span className="font-headline text-title-lg tracking-widest text-on-surface uppercase">
              EVENTLY
            </span>
            <p className="font-body text-body-sm text-on-surface-variant">
              Curated event discovery &amp; ticket booking across India.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-6">
            <Link
              to="/"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface"
            >
              Explore
            </Link>
            <Link
              to="/search"
              className="font-body text-body-sm text-on-surface-variant hover:text-on-surface"
            >
              Search
            </Link>
            {isAuthenticated && (
              <Link
                to="/bookings"
                className="font-body text-body-sm text-on-surface-variant hover:text-on-surface"
              >
                My Bookings
              </Link>
            )}
            {isAdmin && (
              <Link
                to="/admin"
                className="font-body text-body-sm text-on-surface-variant hover:text-on-surface"
              >
                Admin Console
              </Link>
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}
