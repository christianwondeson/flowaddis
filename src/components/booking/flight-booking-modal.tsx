"use client";

import React, { useMemo, useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { clsx } from 'clsx';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Receipt } from './receipt';
import { PaymentForm } from './payment-form';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency } from '@/lib/currency';
import { useEtbUsdRate } from '@/hooks/use-etb-usd-rate';
import { etbToUsdDisplay, usdToEtbDisplay } from '@/lib/etb-usd';
import { useTripStore } from '@/store/trip-store';
import { useAuth } from '@/components/providers/auth-provider';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { consumeMatchedFlightDraft } from '@/lib/booking-draft-storage';
import type { PaymentSuccessResult } from '@/lib/payment-success';
import {
    COUNTRY_PHONE_CONFIGS,
    validateEmail,
    validatePhoneNumber,
    type CountryPhoneConfig,
} from '@/lib/phone-validation';
import { GuestPhoneField } from './guest-phone-field';
import { parsePhoneToCountryAndNational } from '@/lib/guest-details-utils';
import { CameraDocumentScanner } from './camera-document-scanner';
import { acquireScannerIdToken } from '@/lib/scanner-auth';
import {
    notifyIdentityScanOutcome,
    resolveIdentityNames,
    resolveMatchingPhoneCountry,
    toIdentityMetadataSnapshot,
} from '@/lib/scanner-prefill';
import type { IdentityScanMetadataSnapshot } from '@/lib/scanner-types';

interface FlightBookingModalProps {
    isOpen: boolean;
    onClose: () => void;
    serviceName?: string;
    price?: number;
    flightData?: any;
    isLocal?: boolean;
}

const normalizePhone = (v: string) => v.replace(/[^+\d]/g, '');

const COUNTRIES: CountryPhoneConfig[] = COUNTRY_PHONE_CONFIGS;

const flightBookingSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z
        .string()
        .email('Invalid email address')
        .refine((v) => validateEmail(v).isValid, {
            message: 'Please enter a valid email address (e.g. name@example.com)',
        }),
    phone: z.string()
        .transform(normalizePhone)
        .refine((v) => /^\+?[1-9]\d{7,14}$/.test(v), 'Enter a valid international phone number (e.g. +14155552671)'),
});

type FlightBookingFormData = z.infer<typeof flightBookingSchema>;

export const FlightBookingModal: React.FC<FlightBookingModalProps> = ({
    isOpen,
    onClose,
    serviceName = 'Flight Booking',
    price = 0,
    flightData,
    isLocal = true,
}) => {
    const pathname = usePathname();
    const { addToTrip, checkoutTrip, currentTrip } = useTripStore();
    const { user } = useAuth();
    const { etbPerUsd } = useEtbUsdRate();
    const rawFlightCurrency = String(flightData?.price?.currency || 'ETB').toUpperCase();
    const flightFxRate =
        typeof flightData?.price?.fxEtbPerUsd === 'number' && flightData.price.fxEtbPerUsd > 0
            ? flightData.price.fxEtbPerUsd
            : etbPerUsd;
    const isUsdInput = rawFlightCurrency === 'USD';
    const etbPrice = isUsdInput ? usdToEtbDisplay(price, flightFxRate) : price;
    const usdPrice = isUsdInput
        ? price
        : typeof flightData?.price?.amountUsd === 'number' && flightData.price.amountUsd > 0
          ? flightData.price.amountUsd
          : etbToUsdDisplay(etbPrice, flightFxRate);
    const displayCurrency = isUsdInput ? 'ETB' : rawFlightCurrency || 'ETB';
    const [step, setStep] = useState<'form' | 'payment' | 'receipt'>('form');
    const [bookingData, setBookingData] = useState<any>(null);

    const {
        register,
        handleSubmit,
        formState: { errors },
        reset,
        setValue,
        getValues,
        setError,
    } = useForm<FlightBookingFormData>({
        resolver: zodResolver(flightBookingSchema),
        defaultValues: {
            name: '',
            email: '',
            phone: '',
        },
    });

    // Country and national number UI state
    const [countryCode, setCountryCode] = useState<string>('ET');
    const [nationalNumber, setNationalNumber] = useState<string>('');
    const [scannedIdentity, setScannedIdentity] =
        useState<IdentityScanMetadataSnapshot | null>(null);

    /** RapidAPI flight offer token  required for server-side price verification at checkout */
    const flightOfferToken =
        (flightData?.selectionKey as string | undefined) ||
        (flightData?.id as string | undefined) ||
        '';

    const updatePhoneE164 = (cc: CountryPhoneConfig, nat: string) => {
        const natDigits = nat.replace(/\D/g, '');
        const e164 = `${cc.dial}${natDigits}`;
        setValue('phone', e164, { shouldValidate: true });
    };

    useEffect(() => {
        if (!isOpen) return;
        const draft = consumeMatchedFlightDraft(pathname);
        if (!draft) return;
        queueMicrotask(() => {
            reset({ name: '', email: '', phone: '' });
            setCountryCode('ET');
            setNationalNumber('');
            toast.success('Please enter your contact details to continue.');
        });
    }, [isOpen, pathname, reset]);

    useEffect(() => {
        if (!isOpen || !user) return;
        queueMicrotask(() => {
            if (user.email) {
                setValue('email', user.email, { shouldValidate: true });
            }
            if (user.name?.trim()) {
                setValue('name', user.name.trim(), { shouldValidate: true });
            }
            if (user.phone?.trim() && !nationalNumber.trim()) {
                const parsed = parsePhoneToCountryAndNational(user.phone, 'ET');
                setCountryCode(parsed.countryCode);
                setNationalNumber(parsed.nationalNumber);
                if (parsed.e164) setValue('phone', parsed.e164, { shouldValidate: true });
            }
        });
    }, [isOpen, user, setValue, nationalNumber]);

    const resolveBookingEmail = (data: FlightBookingFormData) =>
        user?.email?.trim() ? user.email.trim() : data.email;

    const handleFormSubmit = (data: FlightBookingFormData) => {
        // Detailed country and carrier validation
        const phoneCheck = validatePhoneNumber(nationalNumber, countryCode);
        if (!phoneCheck.isValid) {
            setError('phone', {
                type: 'validate',
                message: phoneCheck.error || 'Please enter a valid phone number',
            });
            return;
        }
        setBookingData({ ...data, phone: phoneCheck.normalizedE164, email: resolveBookingEmail(data) });
        setStep('payment');
    };

    const handlePaymentSuccess = async (result: PaymentSuccessResult) => {
        if (!bookingData) return;

        const formData = bookingData as FlightBookingFormData;
        const email = user?.email?.trim() ? user.email.trim() : formData.email;
        const settledAmount =
            typeof result.amount === 'number' && result.amount > 0
                ? result.amount
                : etbPrice;
        const settledCurrency = result.currency || displayCurrency;

        if (currentTrip.length === 0) {
            addToTrip({
                type: 'flight',
                price: settledAmount,
                details: {
                    serviceName,
                    customerName: formData.name,
                    email,
                    phone: formData.phone,
                    flightDetails: flightData,
                    currency: settledCurrency,
                },
            });
        }

        const userId = user?.id || 'guest-' + Math.random();
        const tripId = await checkoutTrip(userId);

        const newBooking = {
            id: result.bookingId || tripId,
            clientName: formData.name,
            email,
            phone: formData.phone,
            service: serviceName,
            date: new Date().toLocaleDateString(),
            amount: settledAmount,
            currency: settledCurrency,
            status: 'Confirmed' as const,
            paymentMethod: result.method,
            paymentReference:
                result.method === 'pay_on_site'
                    ? null
                    : result.paymentReference || null,
        };
        setBookingData(newBooking);
        setStep('receipt');
        const moneyLabel = formatCurrency(settledAmount, settledCurrency);
        toast.success(
            result.method === 'pay_on_site'
                ? `Booking reserved. Pay on site. · ${moneyLabel}`
                : `Payment successful! · ${moneyLabel}`,
        );
    };

    const handleClose = () => {
        onClose();
        setTimeout(() => {
            setStep('form');
            reset();
            setBookingData(null);
            setNationalNumber('');
        }, 500);
    };

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <div
                className={clsx(
                    "fixed inset-0 z-10000 flex items-end sm:items-center justify-center bg-brand-dark/60 backdrop-blur-md",
                    step === 'receipt' ? "p-2 sm:p-4" : "p-0 sm:p-4"
                )}
            >
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    className={clsx(
                        "relative flex flex-col bg-white dark:bg-slate-900 shadow-2xl border border-transparent dark:border-slate-700 overflow-hidden z-10001",
                        step === 'receipt'
                            ? "w-full max-w-lg max-h-[96dvh] rounded-t-2xl sm:rounded-3xl"
                            : "w-full sm:max-w-lg md:max-w-xl max-h-[min(92dvh,920px)] rounded-t-2xl sm:rounded-2xl"
                    )}
                >
                    {step !== 'receipt' ? (
                        <div className="flex justify-between items-center px-4 py-3.5 sm:px-6 sm:py-4 border-b border-gray-100 dark:border-slate-700">
                            <h2 className="text-xl font-bold text-brand-dark dark:text-foreground">
                                {step === 'form'
                                    ? 'Complete Your Flight Booking'
                                    : 'Secure Payment'}
                            </h2>
                            <button
                                onClick={handleClose}
                                className="p-2 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={handleClose}
                            className="absolute top-3.5 right-3.5 z-30 rounded-full bg-slate-100/90 dark:bg-slate-800/90 p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 transition-colors shadow-sm no-print"
                            type="button"
                            aria-label="Close"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}

                    <div className={clsx(
                        "min-h-0 flex-1 overflow-y-auto scrollbar-hide overscroll-contain",
                        step === 'receipt' ? "p-3 sm:p-5" : "px-4 py-4 sm:px-6 sm:py-5"
                    )}>
                        {step === 'form' && (
                            <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
                                <div className="bg-brand-gray p-4 rounded-2xl border border-gray-100">
                                    <h3 className="font-bold text-brand-dark text-base sm:text-lg mb-1">{serviceName}</h3>
                                    <div className="flex flex-wrap items-baseline gap-2">
                                        <p className="text-brand-primary font-extrabold text-xl sm:text-2xl">
                                            {formatCurrency(etbPrice, displayCurrency)}
                                        </p>
                                        {displayCurrency === 'ETB' && usdPrice > 0 && (
                                            <span className="text-xs font-semibold text-slate-500">
                                                (≈ {formatCurrency(usdPrice, 'USD')})
                                            </span>
                                        )}
                                    </div>
                                    {flightData && (
                                        <div className="mt-1.5 text-xs text-gray-500">
                                            {flightData.departureTime} • {flightData.airline}
                                        </div>
                                    )}
                                </div>

                                <CameraDocumentScanner
                                    mode="identity"
                                    triggerLabel="Scan Passport to Autofill Passenger Name"
                                    getAuthToken={() =>
                                        acquireScannerIdToken({
                                            email: getValues('email') || user?.email || undefined,
                                            phone: getValues('phone') || undefined,
                                            name: getValues('name') || undefined,
                                        })
                                    }
                                    onIdentityScanned={(res) => {
                                        const names = resolveIdentityNames(res);
                                        if (names.fullName) {
                                            setValue('name', names.fullName, { shouldValidate: true });
                                        }
                                        const matched = resolveMatchingPhoneCountry(res, COUNTRIES);
                                        if (matched) {
                                            setCountryCode(matched.code);
                                            updatePhoneE164(matched, nationalNumber);
                                        }
                                        setScannedIdentity(toIdentityMetadataSnapshot(res));
                                        notifyIdentityScanOutcome(res, names.fullName);
                                    }}
                                />

                                <Input
                                    id="name"
                                    label="Passenger Full Name"
                                    autoComplete="name"
                                    {...register('name')}
                                    error={errors.name?.message}
                                />
                                <Input
                                    id="email"
                                    label="Email Address"
                                    type="email"
                                    inputMode="email"
                                    autoComplete="email"
                                    readOnly={!!user?.email}
                                    title={user?.email ? 'Bookings use your signed-in account email' : undefined}
                                    className={user?.email ? 'bg-gray-50 text-gray-800 cursor-not-allowed' : undefined}
                                    {...register('email')}
                                    error={errors.email?.message}
                                />
                                {user?.email && (
                                    <p className="text-xs text-gray-500 -mt-2">
                                        Confirmations are sent to your account email. To use another address, sign out and
                                        book as a guest or use a different account.
                                    </p>
                                )}

                                <GuestPhoneField
                                    countryCode={countryCode}
                                    nationalNumber={nationalNumber}
                                    error={errors.phone?.message}
                                    onChange={({ countryCode: nextCc, nationalNumber: nextNat, e164 }) => {
                                        setCountryCode(nextCc);
                                        setNationalNumber(nextNat);
                                        setValue('phone', e164, { shouldValidate: true });
                                    }}
                                />

                                <div className="pt-2">
                                    <Button type="submit" className="w-full h-11 font-bold text-sm sm:text-base rounded-xl">
                                        Continue to Payment
                                    </Button>
                                </div>
                            </form>
                        )}

                        {step === 'payment' && (
                            <PaymentForm
                                amount={etbPrice}
                                amountUsd={usdPrice > 0 ? usdPrice : undefined}
                                fxEtbPerUsd={flightFxRate}
                                onSuccess={handlePaymentSuccess}
                                onCancel={() => setStep('form')}
                                isLocal={isLocal}
                                bookingType="flight"
                                source="rapidapi"
                                externalItemId={flightOfferToken}
                                currencyCode={displayCurrency}
                                externalSnapshot={{
                                    serviceName,
                                    type: 'flight',
                                    airline: flightData?.airline,
                                    flightNumber: flightData?.flightNumber,
                                    guestName: (bookingData as FlightBookingFormData | null)?.name,
                                    guestEmail: (bookingData as FlightBookingFormData | null)?.email,
                                    guestPhone: (bookingData as FlightBookingFormData | null)?.phone,
                                    customerName: (bookingData as FlightBookingFormData | null)?.name,
                                    email: (bookingData as FlightBookingFormData | null)?.email,
                                    phone: (bookingData as FlightBookingFormData | null)?.phone,
                                    listing_currency: displayCurrency,
                                    listing_amount: etbPrice,
                                    ...(usdPrice > 0 ? { amount_usd: usdPrice } : {}),
                                    ...(flightFxRate > 0 ? { fx_etb_per_usd: flightFxRate } : {}),
                                    ...(scannedIdentity ? { identityScan: scannedIdentity } : {}),
                                }}
                                customerPhone={(bookingData as FlightBookingFormData | null)?.phone}
                            />
                        )}

                        {step === 'receipt' && bookingData && (
                            <Receipt booking={bookingData} onClose={handleClose} kind={bookingData.paymentMethod === 'pay_on_site' ? 'reservation' : 'paid'} />
                        )}
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
