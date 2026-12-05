"use client";

import React, { useMemo, useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { clsx } from 'clsx';
import { X, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Receipt } from './receipt';
import { PaymentForm } from './payment-form';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency } from '@/lib/currency';
import { useTripStore } from '@/store/trip-store';
import { useAuth } from '@/components/providers/auth-provider';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { consumeMatchedFlightDraft } from '@/lib/booking-draft-storage';
import type { PaymentSuccessResult } from '@/lib/payment-success';
import {
    COUNTRY_PHONE_CONFIGS,
    getCountryConfig,
    validateEmail,
    validatePhoneNumber,
    type CountryPhoneConfig,
} from '@/lib/phone-validation';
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
    const [step, setStep] = useState<'form' | 'payment' | 'receipt'>('form');
    const [bookingData, setBookingData] = useState<any>(null);

    const {
        register,
        handleSubmit,
        formState: { errors },
        reset,
        setValue,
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
    const selectedCountry: CountryPhoneConfig = useMemo(
        () => getCountryConfig(countryCode),
        [countryCode],
    );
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
        reset({ name: '', email: '', phone: '' });
        setCountryCode('ET');
        setNationalNumber('');
        toast.success('Please enter your contact details to continue.');
    }, [isOpen, pathname, reset]);

    useEffect(() => {
        if (!isOpen || !user?.email) return;
        setValue('email', user.email, { shouldValidate: true });
    }, [isOpen, user?.email, setValue]);

    const resolveBookingEmail = (data: FlightBookingFormData) =>
        user?.email?.trim() ? user.email.trim() : data.email;

    const handleAddToTrip = (data: FlightBookingFormData) => {
        const email = resolveBookingEmail(data);
        addToTrip({
            type: 'flight',
            price,
            details: {
                serviceName,
                customerName: data.name,
                email,
                phone: data.phone,
                flightDetails: flightData,
            },
        });
        onClose();
        reset();
        toast.success('Added to Trip! You can continue booking other services.');
    };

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
                : price;
        const settledCurrency = result.currency || (isLocal ? 'ETB' : 'USD');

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
                    "fixed inset-0 z-10000 flex items-center justify-center bg-brand-dark/60 backdrop-blur-md",
                    step === 'receipt' ? "p-3 sm:p-4" : "p-4"
                )}
            >
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    className={clsx(
                        "relative flex flex-col bg-white dark:bg-slate-900 shadow-2xl border border-transparent dark:border-slate-700 overflow-hidden z-10001",
                        step === 'receipt'
                            ? "w-full max-w-lg max-h-[96vh] rounded-2xl sm:rounded-3xl"
                            : "w-full max-w-md sm:max-w-lg md:max-w-xl max-h-[90vh] rounded-3xl"
                    )}
                >
                    {step !== 'receipt' ? (
                        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-slate-700">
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
                        step === 'receipt' ? "p-3 sm:p-5" : "p-6"
                    )}>
                        {step === 'form' && (
                            <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-5">
                                <div className="bg-brand-gray p-5 rounded-2xl border border-gray-100">
                                    <h3 className="font-bold text-brand-dark text-lg mb-1">{serviceName}</h3>
                                    <p className="text-brand-primary font-extrabold text-2xl">
                                        {formatCurrency(price, flightData?.price?.currency || 'USD')}
                                    </p>
                                    {flightData && (
                                        <div className="mt-2 text-xs text-gray-500">
                                            {flightData.departureTime} • {flightData.airline}
                                        </div>
                                    )}
                                </div>

                                <CameraDocumentScanner
                                    mode="identity"
                                    triggerLabel="Scan Passport to Autofill Passenger Name"
                                    getAuthToken={() =>
                                        acquireScannerIdToken({
                                            email: user?.email || undefined,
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
                                    {...register('name')}
                                    error={errors.name?.message}
                                />
                                <Input
                                    id="email"
                                    label="Email Address"
                                    type="email"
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

                                <div>
                                    <div className="flex items-center justify-between mb-1.5 ml-1">
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">Phone Number</label>
                                        {countryCode === 'ET' && nationalNumber.trim() ? (() => {
                                            const check = validatePhoneNumber(nationalNumber, 'ET');
                                            return check.carrier ? (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                                                    {check.carrier}
                                                </span>
                                            ) : null;
                                        })() : null}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <div className="col-span-1">
                                            <Select value={countryCode} onValueChange={(v) => {
                                                setCountryCode(v);
                                                updatePhoneE164(COUNTRIES.find(c => c.code === v) || selectedCountry, nationalNumber);
                                            }}>
                                                <SelectTrigger className="w-full text-xs h-11">
                                                    <span className="flex items-center gap-2">
                                                        <span>{selectedCountry.flag}</span>
                                                        <span className="font-bold">{selectedCountry.dial}</span>
                                                    </span>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {COUNTRIES.map(c => (
                                                        <SelectItem key={c.code} value={c.code}>
                                                            <span className="flex items-center gap-2 text-sm">
                                                                <span>{c.flag}</span>
                                                                <span className="w-6 inline-block font-medium">{c.dial}</span>
                                                                <span className="text-gray-700">{c.name}</span>
                                                            </span>
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="col-span-1 sm:col-span-2">
                                            <Input
                                                id="phone"
                                                label={undefined as any}
                                                type="tel"
                                                placeholder={selectedCountry.placeholder}
                                                value={nationalNumber}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    setNationalNumber(v);
                                                    updatePhoneE164(selectedCountry, v);
                                                }}
                                                error={errors.phone?.message}
                                            />
                                        </div>
                                    </div>
                                    {countryCode === 'ET' && !errors.phone && (
                                        <p className="text-[11px] text-gray-500 mt-1 ml-1">
                                            Ethio telecom: <strong>9...</strong> · Safaricom: <strong>7...</strong> (9 digits)
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col sm:flex-row gap-3 pt-4">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={handleSubmit(handleAddToTrip)}
                                        className="w-full sm:flex-1"
                                    >
                                        <ShoppingBag className="w-4 h-4 mr-2" /> Add to Trip
                                    </Button>
                                    <Button type="submit" className="w-full sm:flex-1">
                                        Book Now
                                    </Button>
                                </div>
                            </form>
                        )}

                        {step === 'payment' && (
                            <PaymentForm
                                amount={price}
                                onSuccess={handlePaymentSuccess}
                                onCancel={() => setStep('form')}
                                isLocal={isLocal}
                                bookingType="flight"
                                source="rapidapi"
                                externalItemId={flightOfferToken}
                                currencyCode={flightData?.price?.currency || 'USD'}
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
