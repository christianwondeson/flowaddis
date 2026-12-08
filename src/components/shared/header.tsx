"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Menu, X, Plane, Hotel, Users, Bus, Home, Briefcase, User, Settings, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/shared/logo';
import { openBookAddisAiChat } from '@/components/chat/bookaddis-ai-assistant';
import { clsx } from 'clsx';
import { useAuth } from '@/components/providers/auth-provider';
import { canAccessAdmin, canAccessHotelPortal } from '@/lib/auth/admin-utils';
import { buildSignInHref } from '@/lib/auth/post-login-path';
import { UserMenu } from '@/components/shared/user-menu';
import { HeaderLanguageSwitch } from '@/components/shared/header-language-switch';
import { useTranslations } from '@/components/providers/locale-provider';
import { motion, AnimatePresence } from 'framer-motion';

export const Header: React.FC = () => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { user, logout } = useAuth();
    const { t } = useTranslations();

    const currentPath = pathname + (searchParams.toString() ? `?${searchParams.toString()}` : '');

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 20);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const navItems = useMemo(
        () => [
            { name: t('nav.flights'), path: '/flights', icon: Plane },
            { name: t('nav.hotels'), path: '/hotels', icon: Hotel },
            { name: t('nav.conferences'), path: '/conferences', icon: Users },
            { name: t('nav.shuttles'), path: '/shuttles', icon: Bus },
        ],
        [t],
    );

    const isActive = (path: string) => pathname === path;
    const isTransparentPage = pathname === '/' || ['/flights', '/hotels', '/conferences', '/shuttles'].includes(pathname);
    // Booking listing pages use a solid header so the logo stays fully visible over teal heroes
    const isBookingPage = ['/flights', '/hotels', '/conferences', '/shuttles'].includes(pathname);
    const showSolidHeader = scrolled || isBookingPage;

    return (
        <header
            className={clsx(
                'fixed top-0 left-0 right-0 z-[60] transition-all duration-300',
                'pt-[env(safe-area-inset-top,0px)]',
                isTransparentPage && !showSolidHeader
                    ? 'bg-transparent py-3 md:py-4'
                    : 'bg-white dark:bg-slate-950 shadow-md dark:shadow-slate-900/50 py-2 md:py-2 border-b border-transparent dark:border-slate-800'
            )}
        >
            <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center">
                    {/* Logo - hidden on home page only. Use dark logo on white header (signin/signup/detail pages). */}
                    {pathname !== '/' && (
                        <Link href="/" className="flex items-center gap-2 relative z-[61]">
                            <Logo light={isTransparentPage && !showSolidHeader} />
                        </Link>
                    )}

                    {/* Desktop Navigation - modern active tab: subtle teal underline */}
                    <nav className="hidden md:flex items-center gap-6">
                        {navItems.map((item) => {
                            const active = isActive(item.path);
                            return (
                                <Link
                                    key={item.name}
                                    href={item.path}
                                    className={clsx(
                                        'relative flex items-center gap-2 text-sm font-bold transition-colors cursor-pointer pb-1',
                                    isTransparentPage && !showSolidHeader
                                        ? 'text-white hover:text-white/80'
                                        : 'text-slate-900 dark:text-slate-100 hover:text-teal-600 dark:hover:text-teal-400',
                                        active && "after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-teal-600 after:rounded-full"
                                    )}
                                >
                                    <item.icon className="w-4 h-4" />
                                    {item.name}
                                </Link>
                            );
                        })}
                    </nav>

                    {/* Auth / locale  desktop */}
                    <div className="hidden md:flex items-center gap-2">
                        <HeaderLanguageSwitch transparentLight={isTransparentPage && !showSolidHeader} />
                        <UserMenu isHomePage={isTransparentPage} scrolled={showSolidHeader} />
                    </div>

                    {/* Mobile Header Actions: explicit Chat trigger + Menu toggle */}
                    <div className="md:hidden flex items-center gap-2 ml-auto">
                        <button
                            type="button"
                            onClick={() => {
                                setIsMenuOpen(false);
                                openBookAddisAiChat();
                            }}
                            aria-label="Open BookAddis Travel Chat Concierge"
                            className={clsx(
                                'relative h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold border transition-colors',
                                isTransparentPage && !showSolidHeader
                                    ? 'bg-white/15 hover:bg-white/25 text-white border-white/25'
                                    : 'bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 border-teal-200/80 dark:border-teal-800'
                            )}
                        >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>Chat</span>
                            <span
                                aria-hidden="true"
                                className="w-2 h-2 rounded-full bg-emerald-400"
                            />
                        </button>
                        <button
                            type="button"
                            aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                            aria-expanded={isMenuOpen}
                            className={clsx(
                                'h-9 w-9 grid place-items-center rounded-xl transition-colors',
                                isTransparentPage && !showSolidHeader
                                    ? 'text-white hover:bg-white/20'
                                    : 'text-brand-dark dark:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800'
                            )}
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                        >
                            {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                        </button>
                    </div>
                </div >
            </div >

            {/* Mobile Menu - compact scrollable drawer + bounded buttons */}
            <AnimatePresence>
                {isMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="md:hidden bg-white dark:bg-slate-950 border-t border-gray-100 dark:border-slate-800 py-3 px-3 shadow-xl absolute left-0 right-0 top-full z-[70] max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain"
                    >
                        <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-gray-100 dark:border-slate-800">
                            <HeaderLanguageSwitch transparentLight={false} />
                            {user ? (
                                <span className="text-xs font-semibold text-brand-dark dark:text-slate-200 truncate max-w-[55%]">
                                    {t('header.hi')}, {user.name}
                                </span>
                            ) : null}
                        </div>

                        <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-1.5">
                            <Link
                                href="/"
                                className={clsx(
                                    'flex items-center gap-2 px-3 py-2 rounded-xl transition-colors text-xs font-semibold',
                                    pathname === '/'
                                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800'
                                        : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 border border-transparent'
                                )}
                                onClick={() => setIsMenuOpen(false)}
                            >
                                <Home className="w-4 h-4 shrink-0" />
                                <span className="truncate">{t('nav.home')}</span>
                            </Link>
                            {navItems.map((item) => (
                                <Link
                                    key={item.name}
                                    href={item.path}
                                    className={clsx(
                                        'flex items-center gap-2 px-3 py-2 rounded-xl transition-colors text-xs font-semibold',
                                        isActive(item.path)
                                            ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800'
                                            : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 border border-transparent'
                                    )}
                                    onClick={() => setIsMenuOpen(false)}
                                >
                                    <item.icon className="w-4 h-4 shrink-0" />
                                    <span className="truncate">{item.name}</span>
                                </Link>
                            ))}
                            {user?.role !== 'hotel_admin' && user?.role !== 'hotel_staff' && (
                                <Link
                                    href="/trips"
                                    className={clsx(
                                        'flex items-center gap-2 px-3 py-2 rounded-xl transition-colors text-xs font-semibold',
                                        pathname === '/trips' || pathname === '/dashboard' || pathname?.startsWith('/dashboard/')
                                            ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800'
                                            : 'text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 border border-transparent'
                                    )}
                                    onClick={() => setIsMenuOpen(false)}
                                >
                                    <Briefcase className="w-4 h-4 shrink-0" />
                                    <span className="truncate">{t('nav.myTrips')}</span>
                                </Link>
                            )}
                        </nav>

                        {/* Explicit Concierge Chat Entry in Mobile Menu (replaces floating button on mobile / in-app webview) */}
                        <button
                            type="button"
                            onClick={() => {
                                setIsMenuOpen(false);
                                openBookAddisAiChat();
                            }}
                            className="mt-2.5 w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#0A3D3A] to-[#0D9488] text-white shadow-sm active:scale-[0.99] transition"
                        >
                            <div className="flex items-center gap-2.5 min-w-0 text-left">
                                <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                                    <MessageCircle className="w-4 h-4 text-amber-200" />
                                </span>
                                <div className="min-w-0">
                                    <div className="text-xs font-bold leading-snug flex items-center gap-1.5">
                                        <span>Travel Concierge Chat</span>
                                        <span className="rounded-full bg-emerald-400/25 border border-emerald-300/40 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-100">
                                            Chat
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-teal-100/90 leading-snug truncate">
                                        Ask about hotels, flights, shuttles, halls &amp; bookings
                                    </div>
                                </div>
                            </div>
                        </button>

                        <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-slate-800 space-y-2">
                            {user ? (
                                <>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <Link
                                            href="/profile"
                                            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                                            onClick={() => setIsMenuOpen(false)}
                                        >
                                            <User className="w-4 h-4 shrink-0" />
                                            <span className="truncate">{t('nav.profile')}</span>
                                        </Link>
                                        <Link
                                            href="/settings"
                                            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                                            onClick={() => setIsMenuOpen(false)}
                                        >
                                            <Settings className="w-4 h-4 shrink-0" />
                                            <span className="truncate">{t('nav.settings')}</span>
                                        </Link>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                        {canAccessAdmin(user) && (
                                            <Link href="/admin" onClick={() => setIsMenuOpen(false)}>
                                                <Button variant="outline" size="sm" className="h-9 px-3.5 rounded-xl text-xs font-bold">
                                                    {t('nav.dashboard')}
                                                </Button>
                                            </Link>
                                        )}
                                        {!canAccessAdmin(user) && canAccessHotelPortal(user) && (
                                            <Link href="/admin/hotel" onClick={() => setIsMenuOpen(false)}>
                                                <Button variant="outline" size="sm" className="h-9 px-3.5 rounded-xl text-xs font-bold">
                                                    Hotel Extranet
                                                </Button>
                                            </Link>
                                        )}
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-9 px-3.5 rounded-xl text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                                            onClick={() => { logout(); setIsMenuOpen(false); }}
                                        >
                                            {t('common.signOut')}
                                        </Button>
                                    </div>
                                </>
                            ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Link
                                        href="/profile"
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                                        onClick={() => setIsMenuOpen(false)}
                                    >
                                        <User className="w-4 h-4 shrink-0" />
                                        <span>{t('nav.profile')}</span>
                                    </Link>
                                    <div className="flex items-center gap-2 ml-auto">
                                        <Link href={buildSignInHref(currentPath, '/signin')} onClick={() => setIsMenuOpen(false)}>
                                            <Button variant="outline" size="sm" className="h-9 px-3.5 rounded-xl text-xs font-bold">
                                                {t('common.signIn')}
                                            </Button>
                                        </Link>
                                        <Link href={buildSignInHref(currentPath, '/signup')} onClick={() => setIsMenuOpen(false)}>
                                            <Button size="sm" className="h-9 px-3.5 rounded-xl text-xs font-bold">
                                                {t('common.signUp')}
                                            </Button>
                                        </Link>
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </header >
    );
};
