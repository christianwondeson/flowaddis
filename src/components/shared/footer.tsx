"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, Facebook, Instagram, Linkedin, Mail, Phone, MessageCircle } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { BOOKADDIS_ETHIOPIA_PHONE, BOOKADDIS_INTERNATIONAL_LINES } from "@/lib/contact-phones";
import { useTranslations } from "@/components/providers/locale-provider";
import { toast } from "sonner";

function TikTokIcon({ className }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64v-3.4a6.34 6.34 0 1 0 5.46 6.26V8.12a8.16 8.16 0 0 0 4.65 1.48V6.69h-.01z" />
        </svg>
    );
}

export const Footer: React.FC = () => {
    const { t } = useTranslations();
    const year = new Date().getFullYear();
    const [email, setEmail] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [showIntlLines, setShowIntlLines] = useState(false);

    const subscribe = async (e: React.FormEvent) => {
        e.preventDefault();
        const value = email.trim();
        if (!value.includes("@") || value.length < 5) {
            toast.error(t("footer.newsletterInvalid"));
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch("/api/newsletter", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: value }),
            });
            const data = (await res.json().catch(() => ({}))) as {
                already?: boolean;
                message?: string;
            };
            if (!res.ok) {
                toast.error(data.message || t("footer.newsletterError"));
                return;
            }
            toast.success(
                data.already
                    ? t("footer.newsletterAlready")
                    : t("footer.newsletterSuccess"),
            );
            setEmail("");
        } catch {
            toast.error(t("footer.newsletterError"));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <footer className="bg-brand-dark text-white pt-8 pb-6 sm:pt-12 sm:pb-8 lg:pt-16 lg:pb-10">
            <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                {/* Main grid: compact mobile layout (~45% shorter) + balanced 12-col desktop */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-8 mb-6 sm:mb-10">
                    {/* Brand + social icons */}
                    <div className="space-y-3 lg:col-span-3">
                        <Logo light={false} showText={true} textLight={true} />
                        <p className="text-gray-400 text-xs sm:text-sm leading-relaxed max-w-sm">
                            {t("footer.tagline")}
                        </p>
                        <div className="flex items-center gap-3 pt-1">
                            <a
                                href="https://facebook.com/bookaddis"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 w-8 rounded-lg bg-white/5 hover:bg-teal-500/20 text-gray-400 hover:text-teal-400 grid place-items-center transition-colors"
                                aria-label="Facebook"
                            >
                                <Facebook className="w-4 h-4" />
                            </a>
                            <a
                                href="https://instagram.com/bookaddis"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 w-8 rounded-lg bg-white/5 hover:bg-teal-500/20 text-gray-400 hover:text-teal-400 grid place-items-center transition-colors"
                                aria-label="Instagram"
                            >
                                <Instagram className="w-4 h-4" />
                            </a>
                            <a
                                href="https://www.tiktok.com/@flowaddis"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 w-8 rounded-lg bg-white/5 hover:bg-teal-500/20 text-gray-400 hover:text-teal-400 grid place-items-center transition-colors"
                                aria-label="TikTok"
                            >
                                <TikTokIcon className="w-4 h-4" />
                            </a>
                            <a
                                href="https://www.linkedin.com/company/flowaddis"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 w-8 rounded-lg bg-white/5 hover:bg-teal-500/20 text-gray-400 hover:text-teal-400 grid place-items-center transition-colors"
                                aria-label="LinkedIn"
                            >
                                <Linkedin className="w-4 h-4" />
                            </a>
                        </div>
                    </div>

                    {/* Mobile 2-column compact links (Company + Destinations side by side); expands cleanly on lg */}
                    <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:col-span-4">
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider mb-2.5 sm:mb-4 text-white">
                                {t("footer.company")}
                            </h3>
                            <ul className="space-y-2 sm:space-y-2.5 text-gray-400 text-xs sm:text-sm">
                                <li>
                                    <Link href="/about" className="hover:text-teal-400 transition-colors">
                                        {t("footer.aboutUs")}
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/contact" className="hover:text-teal-400 transition-colors">
                                        {t("footer.contactUs")}
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/privacy" className="hover:text-teal-400 transition-colors">
                                        {t("footer.privacyPolicy")}
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/terms" className="hover:text-teal-400 transition-colors">
                                        {t("footer.termsOfService")}
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        <div>
                            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider mb-2.5 sm:mb-4 text-white">
                                {t("footer.destinations")}
                            </h3>
                            <ul className="space-y-2 sm:space-y-2.5 text-gray-400 text-xs sm:text-sm">
                                <li>
                                    <Link href="/hotels?query=Addis Ababa" className="hover:text-teal-400 transition-colors">
                                        Addis Ababa
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/hotels?query=Bahir Dar" className="hover:text-teal-400 transition-colors">
                                        Bahir Dar
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/hotels?query=Lalibela" className="hover:text-teal-400 transition-colors">
                                        Lalibela
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/flights" className="hover:text-teal-400 transition-colors">
                                        {t("nav.flights")}
                                    </Link>
                                </li>
                            </ul>
                        </div>
                    </div>

                    {/* Support: primary Ethiopia + WhatsApp + Email upfront, international lines collapsible on mobile */}
                    <div className="lg:col-span-3">
                        <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider mb-2.5 sm:mb-4 text-white">
                            {t("footer.support")}
                        </h3>
                        <ul className="space-y-2 sm:space-y-2.5 text-gray-400 text-xs sm:text-sm">
                            <li className="flex items-center gap-2">
                                <Phone className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                <span className="text-gray-500 text-[10px] font-semibold uppercase tracking-wide shrink-0">
                                    {t("footer.ethiopia")}
                                </span>
                                <a href={`tel:${BOOKADDIS_ETHIOPIA_PHONE.tel}`} className="text-gray-200 hover:text-teal-400 transition-colors truncate">
                                    {BOOKADDIS_ETHIOPIA_PHONE.display}
                                </a>
                            </li>

                            {/* Always visible on md+, collapsible drawer on mobile */}
                            <li className="md:hidden">
                                <button
                                    type="button"
                                    onClick={() => setShowIntlLines((prev) => !prev)}
                                    aria-expanded={showIntlLines}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-400 hover:text-teal-300 py-0.5 transition-colors"
                                >
                                    <span>International lines ({BOOKADDIS_INTERNATIONAL_LINES.length})</span>
                                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showIntlLines ? "rotate-180" : ""}`} />
                                </button>
                                {showIntlLines ? (
                                    <ul className="mt-2 pl-3 border-l border-white/10 space-y-1.5 animate-panel-reveal">
                                        {BOOKADDIS_INTERNATIONAL_LINES.map((line) => (
                                            <li key={line.region} className="flex items-center gap-2 text-xs">
                                                <span className="text-gray-500 text-[10px] uppercase tracking-wide w-14 shrink-0">
                                                    {line.region}
                                                </span>
                                                <a href={`tel:${line.tel}`} className="text-gray-300 hover:text-teal-400 transition-colors">
                                                    {line.display}
                                                </a>
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                            </li>

                            {BOOKADDIS_INTERNATIONAL_LINES.map((line) => (
                                <li key={line.region} className="hidden md:flex items-center gap-2">
                                    <Phone className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                    <span className="text-gray-500 text-[10px] font-semibold uppercase tracking-wide w-14 shrink-0">
                                        {line.region}
                                    </span>
                                    <a href={`tel:${line.tel}`} className="hover:text-teal-400 transition-colors truncate">
                                        {line.display}
                                    </a>
                                </li>
                            ))}

                            <li className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                                <a href="mailto:info@bookaddis.com" className="inline-flex items-center gap-1.5 hover:text-teal-400 transition-colors">
                                    <Mail className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                    <span>info@bookaddis.com</span>
                                </a>
                                <a
                                    href="https://wa.me/251921929159"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 hover:text-green-400 transition-colors"
                                >
                                    <MessageCircle className="w-3.5 h-3.5 text-green-500 shrink-0" />
                                    <span>{t("footer.whatsApp")}</span>
                                </a>
                                <Link href="/help" className="hover:text-teal-400 transition-colors font-medium text-gray-300">
                                    {t("footer.helpCenter")}
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Newsletter */}
                    <div className="lg:col-span-2">
                        <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider mb-2 sm:mb-4 text-white">
                            {t("footer.followUs")}
                        </h3>
                        <p className="text-gray-400 text-xs sm:text-sm mb-2.5 leading-snug">
                            {t("footer.newsletterHint")}
                        </p>
                        <form onSubmit={subscribe} className="flex gap-2">
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder={t("common.email")}
                                required
                                autoComplete="email"
                                className="h-9 bg-white/5 border border-white/10 rounded-xl px-3 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-primary w-full min-w-0 transition-colors"
                            />
                            <button
                                type="submit"
                                disabled={submitting}
                                className="h-9 bg-teal-600 px-3.5 rounded-xl text-xs sm:text-sm font-bold hover:bg-teal-700 text-white transition-colors shrink-0 disabled:opacity-60"
                            >
                                {submitting ? t("common.loading") : t("common.subscribe")}
                            </button>
                        </form>
                    </div>
                </div>

                <div className="border-t border-white/10 pt-4 sm:pt-6 flex flex-col sm:flex-row justify-between items-center gap-2.5 sm:gap-4">
                    <p className="text-gray-500 text-xs">{t("footer.copyright", { year })}</p>
                    <div className="flex gap-5">
                        <Link href="/privacy" className="text-gray-500 hover:text-teal-400 text-xs transition-colors">
                            {t("footer.privacyPolicy")}
                        </Link>
                        <Link href="/terms" className="text-gray-500 hover:text-teal-400 text-xs transition-colors">
                            {t("footer.termsOfService")}
                        </Link>
                    </div>
                </div>
            </div>
        </footer>
    );
};
