'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Building2,
    CarFront,
    CheckCircle2,
    ChevronRight,
    ExternalLink,
    Hotel,
    Loader2,
    MapPin,
    Maximize2,
    Minimize2,
    Plane,
    RotateCcw,
    Send,
    Ticket,
    Users,
    X,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import { useTranslations } from '@/components/providers/locale-provider';
import { formatCurrency } from '@/lib/currency';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
    AiChatResponse,
    AiHotelSuggestionCard,
    AiQuickLink,
    AiReservationCard,
    WebTravelSnippet,
} from '@/lib/ai/bookaddis-concierge';
import { isSafeHttpOrRelativeUrl } from '@/lib/ai/ai-security';

interface UiMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    hotelCards?: AiHotelSuggestionCard[];
    reservationCard?: AiReservationCard | null;
    reservations?: AiReservationCard[];
    quickLinks?: AiQuickLink[];
    webSources?: WebTravelSnippet[];
    suggestedPrompts?: string[];
    needsVerificationPrompt?: boolean;
    provider?: string;
}

const STORAGE_KEY = 'bookaddis_ai_chat_history_v4';

/** Custom non-generic architectural compass mark for BookAddis Travel Concierge. */
function ConciergeCompassMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className={cn('w-5 h-5 shrink-0', className)}
        >
            <circle
                cx="12"
                cy="12"
                r="9.25"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeOpacity="0.9"
            />
            <path
                d="M15.6 8.4L13.3 13.3L8.4 15.6L10.7 10.7L15.6 8.4Z"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="1.25" fill="currentColor" />
        </svg>
    );
}

/** Programmatically open the global BookAddis Concierge from any page button. */
export function openBookAddisAiChat(initialPrompt?: string): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
        new CustomEvent('bookaddis:open-ai-chat', {
            detail: { prompt: initialPrompt || '' },
        }),
    );
}

function buildWelcomeMessage(locale: 'en' | 'am', hotelName?: string): UiMessage {
    const isAm = locale === 'am';
    return {
        id: 'welcome',
        role: 'assistant',
        content: isAm
            ? `ሰላም! የ**BookAddis Travel Concierge** ነኝ።${hotelName ? ` ስለ **${hotelName}**` : ' በኢትዮጵያ ውስጥ'} ስለ ምርጥ ሆቴሎች እና አካባቢዎች፣ በረራዎች (` +
              '`ADD`' +
              `)፣ የቦሌ አውሮፕላን ማረፊያ ሻትል፣ የስብሰባ አዳራሾች እና የቦታ ማስያዣ (FA-...) ሁኔታ ይጠይቁኝ።`
            : `Welcome to **BookAddis Travel Concierge**.${hotelName ? ` You're viewing **${hotelName}** — ask about rooms, nearby districts, or Bole Airport shuttle pickups.` : ' Ask which Ethiopian areas or hotels fit your trip best, compare conference halls, plan flights via `ADD`, book airport shuttles, or verify a reservation (`FA-...`).'}`,
    };
}

function formatSimpleMarkdown(text: string): React.ReactNode {
    const lines = text.split('\n');
    return lines.map((line, i) => {
        const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
        return (
            <React.Fragment key={i}>
                {parts.map((part, j) => {
                    if (part.startsWith('**') && part.endsWith('**')) {
                        return (
                            <strong key={j} className="font-bold">
                                {part.slice(2, -2)}
                            </strong>
                        );
                    }
                    if (part.startsWith('`') && part.endsWith('`')) {
                        return (
                            <code
                                key={j}
                                className="rounded bg-slate-200/80 dark:bg-slate-700/80 px-1.5 py-0.5 text-[11px] font-mono"
                            >
                                {part.slice(1, -1)}
                            </code>
                        );
                    }
                    return <React.Fragment key={j}>{part}</React.Fragment>;
                })}
                {i < lines.length - 1 ? <br /> : null}
            </React.Fragment>
        );
    });
}

function statusPillClass(status: string): string {
    switch (status.toUpperCase()) {
        case 'PAID':
        case 'CONFIRMED':
            return 'bg-emerald-100 text-emerald-800 border-emerald-200';
        case 'INITIATED':
            return 'bg-amber-100 text-amber-800 border-amber-200';
        case 'CANCELLED':
        case 'FAILED':
        case 'EXPIRED':
            return 'bg-rose-100 text-rose-800 border-rose-200';
        default:
            return 'bg-slate-100 text-slate-700 border-slate-200';
    }
}

interface StarterTopic {
    id: string;
    title: string;
    subtitle: string;
    prompt?: string;
    opensVerify?: boolean;
    icon: React.ComponentType<{ className?: string }>;
}

function getStarterTopics(locale: 'en' | 'am'): StarterTopic[] {
    if (locale === 'am') {
        return [
            {
                id: 'areas',
                title: 'ምርጥ የአዲስ አበባ አካባቢዎች',
                subtitle: 'ቦሌ · ካዛንቺስ · ሳርቤት',
                prompt: 'በአዲስ አበባ ለመቆየት ምርጡ አካባቢ የቱ ነው?',
                icon: MapPin,
            },
            {
                id: 'hotels',
                title: 'በቦሌ አቅራቢያ ሆቴሎች',
                subtitle: 'ለበረራ ትራንዚት እና ለንግድ',
                prompt: 'በቦሌ አውሮፕላን ማረፊያ አቅራቢያ ምርጥ ሆቴሎች',
                icon: Building2,
            },
            {
                id: 'shuttles',
                title: 'የአውሮፕላን ማረፊያ ሻትል',
                subtitle: 'የመድረሻ ሰዓት እና አገልግሎት',
                prompt: 'የቦሌ አውሮፕላን ማረፊያ ሻትል መረጃ',
                icon: CarFront,
            },
            {
                id: 'halls',
                title: 'የስብሰባ አዳራሾች',
                subtitle: 'አቅም እና የዝግጅት አቀማመጥ',
                prompt: 'የስብሰባ አዳራሾችን እና አቅማቸውን አወዳድር',
                icon: Users,
            },
            {
                id: 'flights',
                title: 'ከADD የሚነሱ በረራዎች',
                subtitle: 'ተርሚናል 1 እና 2 · መስመሮች',
                prompt: 'Best domestic flights from Addis Ababa',
                icon: Plane,
            },
            {
                id: 'verify',
                title: 'የFA- ቦታ ማስያዣ ፍተሻ',
                subtitle: 'ያለ መለያ ሁኔታን ይመልከቱ',
                opensVerify: true,
                icon: Ticket,
            },
        ];
    }

    return [
        {
            id: 'areas',
            title: 'Best Addis Areas',
            subtitle: 'Bole · Kazanchis · Sarbet · Bishoftu',
            prompt: 'Where is the best location to stay in Addis Ababa?',
            icon: MapPin,
        },
        {
            id: 'hotels',
            title: 'Hotels Near ADD',
            subtitle: 'Skylight, Radisson, top verified stays',
            prompt: 'Best hotels near Bole Airport (ADD)',
            icon: Building2,
        },
        {
            id: 'flights',
            title: 'Flights & ADD Guide',
            subtitle: 'Domestic hubs & Terminal 1/2 tips',
            prompt: 'Best domestic flights from Addis Ababa',
            icon: Plane,
        },
        {
            id: 'shuttles',
            title: 'Airport Shuttles',
            subtitle: 'Meet-and-greet pickups & drive times',
            prompt: 'Bole Airport shuttle times & best options',
            icon: CarFront,
        },
        {
            id: 'halls',
            title: 'Conference Halls',
            subtitle: 'Corridors, capacities & hall setups',
            prompt: 'Compare conference halls & capacities in Addis',
            icon: Users,
        },
        {
            id: 'verify',
            title: 'Check FA- Booking',
            subtitle: 'Guest reservation status lookup',
            opensVerify: true,
            icon: Ticket,
        },
    ];
}

export function BookaddisAiChatCore({
    embedded = false,
    hotelIdOverride,
    hotelNameOverride,
    initialPrompt,
    onConsumedInitialPrompt,
    onClose,
    expanded,
    onToggleExpand,
}: {
    embedded?: boolean;
    hotelIdOverride?: string;
    hotelNameOverride?: string;
    initialPrompt?: string;
    onConsumedInitialPrompt?: () => void;
    onClose?: () => void;
    expanded?: boolean;
    onToggleExpand?: () => void;
}) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { locale } = useTranslations();

    const hotelContext = useMemo(() => {
        const match = pathname?.match(/^\/hotels\/([^/]+)/);
        const rawId = hotelIdOverride || (match?.[1] && match[1] !== 'map' ? match[1] : undefined);
        const hotelName = hotelNameOverride || searchParams.get('name') || undefined;
        return {
            pathname: pathname || '/',
            hotelId: rawId,
            hotelName,
            checkIn: searchParams.get('checkIn') || undefined,
            checkOut: searchParams.get('checkOut') || undefined,
        };
    }, [pathname, searchParams, hotelIdOverride, hotelNameOverride]);

    const [messages, setMessages] = useState<UiMessage[]>(() => [
        buildWelcomeMessage(locale, hotelContext.hotelName),
    ]);
    const hasHydratedStorage = useRef(false);

    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [showVerifyBox, setShowVerifyBox] = useState(false);
    const [lookupRef, setLookupRef] = useState('');
    const [lookupContact, setLookupContact] = useState('');

    const endRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const starterTopics = useMemo(() => getStarterTopics(locale), [locale]);
    const isInitialState = messages.length === 1 && messages[0]?.id === 'welcome';

    useEffect(() => {
        if (initialPrompt && initialPrompt.trim()) {
            setInput(initialPrompt.trim());
            onConsumedInitialPrompt?.();
            setTimeout(() => inputRef.current?.focus(), 60);
        }
    }, [initialPrompt, onConsumedInitialPrompt]);

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, showVerifyBox, sending]);

    useEffect(() => {
        if (typeof window === 'undefined' || embedded || hasHydratedStorage.current) return;
        hasHydratedStorage.current = true;
        try {
            const raw = window.sessionStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as UiMessage[];
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setMessages(parsed);
                }
            }
        } catch {
            /* ignore */
        }
    }, [embedded]);

    useEffect(() => {
        if (typeof window === 'undefined' || embedded || !hasHydratedStorage.current) return;
        try {
            window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
        } catch {
            /* ignore */
        }
    }, [messages, embedded]);

    const sendPrompt = useCallback(
        async (
            promptText: string,
            lookupOverride?: { reference: string; verification: string },
        ) => {
            const trimmed = promptText.trim();
            if (!trimmed || sending) return;

            const userMsg: UiMessage = {
                id: `u-${Date.now()}`,
                role: 'user',
                content: trimmed,
            };
            const historySnapshot = messages
                .filter((m) => m.id !== 'welcome')
                .slice(-10)
                .map((m) => ({ role: m.role, content: m.content }));

            setMessages((prev) => [...prev, userMsg]);
            if (!lookupOverride) setInput('');
            setSending(true);

            try {
                const token = await auth?.currentUser?.getIdToken().catch(() => null);
                const res = await fetch('/api/ai/chat', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify({
                        message: trimmed,
                        history: historySnapshot,
                        locale,
                        mode: 'concierge',
                        pageContext: hotelContext,
                        ...(lookupOverride ? { lookup: lookupOverride } : {}),
                    }),
                });
                const data = (await res.json().catch(() => ({}))) as Partial<AiChatResponse> & {
                    error?: string;
                };
                if (!res.ok) {
                    throw new Error(data.error || 'Concierge service unavailable');
                }
                if (data.needsVerificationPrompt) {
                    setShowVerifyBox(true);
                } else if (data.reservationCard) {
                    setShowVerifyBox(false);
                }

                setMessages((prev) => [
                    ...prev,
                    {
                        id: `a-${Date.now()}`,
                        role: 'assistant',
                        content: data.reply || 'Let me know how else I can assist your trip.',
                        hotelCards: data.hotelCards,
                        reservationCard: data.reservationCard ?? null,
                        reservations: data.reservations,
                        quickLinks: data.quickLinks,
                        webSources: data.webSources,
                        suggestedPrompts: data.suggestedPrompts,
                        needsVerificationPrompt: data.needsVerificationPrompt,
                        provider: data.provider,
                    },
                ]);
            } catch (err) {
                setMessages((prev) => [
                    ...prev,
                    {
                        id: `e-${Date.now()}`,
                        role: 'assistant',
                        content:
                            err instanceof Error
                                ? `${err.message}. You can also reach our team under Help.`
                                : 'Could not reach BookAddis Concierge right now.',
                        quickLinks: [{ label: 'Open Help Desk', href: '/help' }],
                    },
                ]);
            } finally {
                setSending(false);
            }
        },
        [sending, messages, locale, hotelContext],
    );

    const handleVerifyLookupSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const refClean = lookupRef.trim().toUpperCase();
        const contactClean = lookupContact.trim();
        if (!refClean || !contactClean) return;
        void sendPrompt(`Check reservation status for ${refClean}`, {
            reference: refClean,
            verification: contactClean,
        });
    };

    const handleClear = () => {
        setMessages([buildWelcomeMessage(locale, hotelContext.hotelName)]);
        setShowVerifyBox(false);
        if (typeof window !== 'undefined' && !embedded) {
            window.sessionStorage.removeItem(STORAGE_KEY);
        }
    };

    return (
        <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
            {/* Editorial Hospitality Header — never truncates title mid-word */}
            <div className="px-3.5 sm:px-4 py-3 bg-gradient-to-r from-[#0A3D3A] via-[#0C6660] to-[#0D9488] text-white flex items-center justify-between gap-2.5 shrink-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative w-10 h-10 rounded-xl bg-white p-1.5 shadow-sm shrink-0 flex items-center justify-center">
                        <Image
                            src="/assets/images/logo-128.webp"
                            alt="BookAddis"
                            width={32}
                            height={32}
                            className="w-full h-full object-contain"
                        />
                        <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0C6660]"
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-[15px] font-bold leading-snug tracking-tight text-white">
                            BookAddis Concierge
                        </h2>
                        <p className="text-[11px] leading-snug text-teal-100/90 mt-0.5">
                            {hotelContext.hotelName
                                ? hotelContext.hotelName
                                : 'Hotels · Flights · Shuttles · Venues'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={handleClear}
                        title="Start new chat"
                        aria-label="Start new chat"
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 grid place-items-center transition-colors"
                    >
                        <RotateCcw className="w-4 h-4" />
                    </button>
                    {onToggleExpand ? (
                        <button
                            type="button"
                            onClick={onToggleExpand}
                            title={expanded ? 'Compact size' : 'Expand size'}
                            aria-label={expanded ? 'Compact size' : 'Expand size'}
                            className="hidden md:grid w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 place-items-center transition-colors"
                        >
                            {expanded ? (
                                <Minimize2 className="w-4 h-4" />
                            ) : (
                                <Maximize2 className="w-4 h-4" />
                            )}
                        </button>
                    ) : null}
                    {onClose ? (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close BookAddis Concierge"
                            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 grid place-items-center transition-colors"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    ) : null}
                </div>
            </div>

            {/* Clean Sub-Header Utility Bar */}
            <div className="px-4 py-2 bg-slate-50/95 dark:bg-slate-900/95 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="hidden xs:inline">No sign-in needed · </span>Ethiopia Guide
                </span>
                <button
                    type="button"
                    onClick={() => setShowVerifyBox((s) => !s)}
                    className={cn(
                        'min-h-[32px] px-3 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors',
                        showVerifyBox
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300',
                    )}
                >
                    <Ticket className="w-3.5 h-3.5 shrink-0" />
                    <span>Verify FA- Booking</span>
                </button>
            </div>

            {/* Guest Reservation Lookup Form */}
            {showVerifyBox ? (
                <form
                    onSubmit={handleVerifyLookupSubmit}
                    className="p-3.5 sm:p-4 bg-emerald-50/90 dark:bg-emerald-950/35 border-b border-emerald-200 dark:border-emerald-800/50 space-y-2.5 shrink-0"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            Check Reservation Status (Guests Welcome)
                        </span>
                        <button
                            type="button"
                            onClick={() => setShowVerifyBox(false)}
                            className="px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-md"
                        >
                            Hide
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <Input
                            value={lookupRef}
                            onChange={(e) => setLookupRef(e.target.value)}
                            placeholder="Ref e.g. FA-20261208-..."
                            className="h-10 text-xs sm:text-sm bg-white dark:bg-slate-900 rounded-xl"
                            required
                        />
                        <Input
                            value={lookupContact}
                            onChange={(e) => setLookupContact(e.target.value)}
                            placeholder="Booked email or phone"
                            className="h-10 text-xs sm:text-sm bg-white dark:bg-slate-900 rounded-xl"
                            required
                        />
                    </div>
                    <Button
                        type="submit"
                        size="sm"
                        disabled={sending}
                        className="w-full h-10 text-xs sm:text-sm font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl"
                    >
                        {sending ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                            <Ticket className="w-4 h-4 mr-2" />
                        )}
                        Look Up Booking Status
                    </Button>
                </form>
            ) : null}

            {/* Scrollable Message Canvas */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-3.5 bg-[#F6F8F8] dark:bg-slate-950/60">
                {messages.map((m, idx) => {
                    const isLatestAssistant =
                        idx === messages.length - 1 &&
                        m.role === 'assistant' &&
                        m.id !== 'welcome';

                    return (
                        <div
                            key={m.id}
                            className={cn(
                                'flex flex-col gap-2.5',
                                m.role === 'user' ? 'items-end' : 'items-start',
                            )}
                        >
                            {m.role === 'assistant' ? (
                                <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    <ConciergeCompassMark className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                    <span>BookAddis Concierge</span>
                                </div>
                            ) : null}

                            <div
                                className={cn(
                                    'max-w-[92%] sm:max-w-[88%] rounded-2xl px-4 py-3 text-[13px] sm:text-sm leading-relaxed shadow-[0_1px_3px_rgba(15,23,42,0.06)]',
                                    m.role === 'user'
                                        ? 'bg-[#0C6660] text-white rounded-br-sm'
                                        : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-tl-sm',
                                )}
                            >
                                {formatSimpleMarkdown(m.content)}
                            </div>

                            {/* Welcome Starter Topic Grid — clean hospitality cards instead of text strip */}
                            {m.id === 'welcome' && isInitialState ? (
                                <div className="w-full grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2.5 pt-1">
                                    {starterTopics.map((topic) => {
                                        const Icon = topic.icon;
                                        return (
                                            <button
                                                key={topic.id}
                                                type="button"
                                                disabled={sending}
                                                onClick={() => {
                                                    if (topic.opensVerify) {
                                                        setShowVerifyBox(true);
                                                    } else if (topic.prompt) {
                                                        void sendPrompt(topic.prompt);
                                                    }
                                                }}
                                                className="group min-h-[60px] p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500/70 hover:bg-teal-50/40 dark:hover:bg-teal-950/25 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-start gap-3 text-left transition-all"
                                            >
                                                <div className="w-9 h-9 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 group-hover:bg-teal-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                                                    <Icon className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                                        {topic.title}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                                        {topic.subtitle}
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : null}

                            {/* Interactive Reservation Status Card */}
                            {m.reservationCard ? (
                                <div className="w-full max-w-[94%] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 shadow-xs space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400">
                                            {m.reservationCard.reference}
                                        </span>
                                        <span
                                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusPillClass(
                                                m.reservationCard.status,
                                            )}`}
                                        >
                                            {m.reservationCard.status}
                                        </span>
                                    </div>
                                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                        {m.reservationCard.title}
                                    </div>
                                    {m.reservationCard.subtitle ? (
                                        <div className="text-xs text-slate-500">
                                            {m.reservationCard.subtitle}
                                        </div>
                                    ) : null}
                                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                                        {m.reservationCard.guidance}
                                    </p>
                                </div>
                            ) : null}

                            {/* Interactive Hotel Recommendation Cards */}
                            {m.hotelCards && m.hotelCards.length > 0 ? (
                                <div className="w-full max-w-[96%] space-y-2">
                                    {m.hotelCards.slice(0, 3).map((hc) => (
                                        <Link
                                            key={hc.id}
                                            href={hc.href}
                                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 min-h-[58px] hover:border-teal-500 transition shadow-2xs"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="text-xs sm:text-[13px] font-bold flex items-center gap-2">
                                                    <Hotel className="w-4 h-4 text-teal-600 shrink-0" />
                                                    <span className="truncate">{hc.name}</span>
                                                </div>
                                                <div className="text-[11px] text-slate-500 truncate mt-0.5 pl-6">
                                                    {hc.location} · {hc.priceSource}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {hc.nightlyEtb > 0 ? (
                                                    <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400 tabular-nums">
                                                        {formatCurrency(hc.nightlyEtb, 'ETB')}/n
                                                    </span>
                                                ) : (
                                                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                                                        Explore
                                                    </span>
                                                )}
                                                <ChevronRight className="w-4 h-4 text-slate-400" />
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            ) : null}

                            {/* Service Quick Navigation Links */}
                            {m.quickLinks && m.quickLinks.length > 0 ? (
                                <div className="flex flex-wrap gap-2 max-w-[96%]">
                                    {m.quickLinks
                                        .filter((ql) => isSafeHttpOrRelativeUrl(ql.href))
                                        .map((ql) => (
                                            <Link
                                                key={ql.href}
                                                href={ql.href}
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 hover:text-teal-700 min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 shadow-2xs transition"
                                            >
                                                {ql.label}
                                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                            </Link>
                                        ))}
                                </div>
                            ) : null}

                            {/* General Web Travel Sources */}
                            {m.webSources && m.webSources.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-2 max-w-[96%] pt-0.5">
                                    <span className="text-[11px] font-medium text-slate-400">
                                        Travel guide reference:
                                    </span>
                                    {m.webSources
                                        .filter((ws) => isSafeHttpOrRelativeUrl(ws.url))
                                        .map((ws) => (
                                            <a
                                                key={ws.url}
                                                href={ws.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-slate-400 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition"
                                            >
                                                {ws.title}
                                                <ExternalLink className="w-3 h-3" />
                                            </a>
                                        ))}
                                </div>
                            ) : null}

                            {/* Contextual Follow-up Prompts Inline with Latest Reply */}
                            {isLatestAssistant &&
                            m.suggestedPrompts &&
                            m.suggestedPrompts.length > 0 ? (
                                <div className="flex flex-wrap gap-2 max-w-[96%] pt-1">
                                    {m.suggestedPrompts.slice(0, 4).map((p) => (
                                        <button
                                            key={p}
                                            type="button"
                                            disabled={sending}
                                            onClick={() => void sendPrompt(p)}
                                            className="min-h-[36px] rounded-full bg-teal-50/90 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60 hover:bg-teal-100 dark:hover:bg-teal-900/50 px-3.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-200 transition"
                                        >
                                            {p}
                                        </button>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    );
                })}

                {sending ? (
                    <div className="flex items-center gap-2.5 px-1 py-1 text-xs font-medium text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin text-teal-600 shrink-0" />
                        <span>Finding Ethiopia hotels, routes &amp; venue details...</span>
                    </div>
                ) : null}
                <div ref={endRef} />
            </div>

            {/* Clean Composer Dock — strictly pinned & visible at bottom */}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void sendPrompt(input);
                }}
                className="p-2.5 sm:p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
            >
                <Input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                        locale === 'am'
                            ? 'ስለ ሆቴል፣ አካባቢ፣ በረራ፣ ሻትል ወይም FA-... ይጠይቁ...'
                            : 'Ask about best hotels, locations, flights, shuttles...'
                    }
                    disabled={sending}
                    className="flex-1 min-w-0 h-10 sm:h-11 px-3 sm:px-3.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
                />
                <Button
                    type="submit"
                    size="sm"
                    disabled={sending || !input.trim()}
                    aria-label="Send message"
                    className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl bg-[#0C6660] hover:bg-[#0A4F4A] text-white shrink-0 gap-1.5 min-w-[44px]"
                >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline text-xs font-bold">Send</span>
                </Button>
            </form>
        </div>
    );
}

export function BookaddisAiAssistant() {
    const [open, setOpen] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [pendingPrompt, setPendingPrompt] = useState('');

    useEffect(() => {
        const onOpen = (e: Event) => {
            setOpen(true);
            const custom = e as CustomEvent<{ prompt?: string }>;
            if (custom?.detail?.prompt) {
                setPendingPrompt(custom.detail.prompt);
            }
        };
        window.addEventListener('bookaddis:open-ai-chat', onOpen);
        return () => window.removeEventListener('bookaddis:open-ai-chat', onOpen);
    }, []);

    return (
        <>
            {/* Desktop Website Floating Concierge Button (mobile/in-app webview uses top bar + mobile menu Chat entry) */}
            {!open ? (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-label="Open BookAddis Travel Concierge Chat"
                    className={cn(
                        'concierge-standout hidden md:inline-flex fixed right-5 bottom-24 z-[65] items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0A3D3A] via-[#0C6660] to-[#0D9488] hover:from-[#08302E] hover:to-[#0F766E] text-white border border-teal-300/45 transition-transform duration-200 hover:-translate-y-0.5 active:scale-95',
                        'h-12 px-5 mb-1',
                    )}
                >
                    <span className="relative w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                        <ConciergeCompassMark className="w-4 h-4 text-amber-200" />
                        <span
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5"
                        >
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 ring-1 ring-[#0A3D3A]" />
                        </span>
                    </span>
                    <span className="text-sm font-bold tracking-tight whitespace-nowrap">
                        Travel Concierge
                    </span>
                </button>
            ) : null}

            <AnimatePresence>
                {open ? (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setOpen(false)}
                            className="fixed inset-0 bg-black/45 backdrop-blur-[2px] z-[75] md:hidden"
                        />
                        <motion.aside
                            aria-label="BookAddis Travel Concierge"
                            initial={{ opacity: 0, y: 20, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 20, scale: 0.98 }}
                            transition={{ duration: 0.18, ease: 'easeOut' }}
                            className={cn(
                                'fixed z-[80] flex flex-col min-h-0 overflow-hidden shadow-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900',
                                'max-md:inset-x-2.5 max-md:top-[4.5rem] max-md:bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-md:rounded-2xl',
                                expanded
                                    ? 'md:bottom-24 md:right-5 md:w-[560px] md:h-[670px] md:max-h-[calc(100vh-7.5rem)] md:rounded-2xl'
                                    : 'md:bottom-24 md:right-5 md:w-[440px] md:h-[600px] md:max-h-[calc(100vh-7.5rem)] md:rounded-2xl',
                            )}
                        >
                            <BookaddisAiChatCore
                                expanded={expanded}
                                initialPrompt={pendingPrompt}
                                onConsumedInitialPrompt={() => setPendingPrompt('')}
                                onToggleExpand={() => setExpanded((e) => !e)}
                                onClose={() => setOpen(false)}
                            />
                        </motion.aside>
                    </>
                ) : null}
            </AnimatePresence>
        </>
    );
}
