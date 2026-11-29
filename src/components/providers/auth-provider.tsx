"use client";

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { auth, db } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import type { MultiFactorResolver } from 'firebase/auth';
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onIdTokenChanged,

    GoogleAuthProvider,
    signInWithPopup,
    reauthenticateWithPopup,
    sendEmailVerification,
    sendPasswordResetEmail,
    RecaptchaVerifier,
    signInWithPhoneNumber,
    User as FirebaseUser,
    ConfirmationResult,
    EmailAuthProvider,
    reauthenticateWithCredential,
    updatePassword,
    updateProfile,
    getMultiFactorResolver,
    multiFactor,
    PhoneAuthProvider,
    PhoneMultiFactorGenerator,
    initializeRecaptchaConfig,
} from 'firebase/auth';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/react-query';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { getUserDocSnapshotPreferServer } from '@/lib/firestore-user-doc';
import { generateUserPromoCode } from '@/lib/hotel-promotions';
import { AuthContextType, RegisterOptions, User, UserRole } from '@/types/auth';
import { toast } from 'sonner';

import { APP_CONSTANTS } from '@/lib/constants';
import { validatePasswordStrength } from '@/lib/password-policy';
import { parseHotelPartnerStatus, parseUserRole } from '@/lib/auth-helpers';
// import { setAuthCookie, clearAuthCookie, deleteAuthCookie } from '@/lib/utils/cookies'; // Deprecated in favor of HttpOnly cookies
import { useUserProfile } from '@/hooks/use-user-profile';
import {
    assertEmailLoginAllowed,
    clearEmailLoginGuard,
    recordEmailLoginFailure,
} from '@/lib/login-attempt-guard';
import {
    assertPasswordResetAllowed,
    recordPasswordResetRequest,
} from '@/lib/password-reset-attempt-guard';
import { MfaSignInRequiredError } from '@/lib/mfa-sign-in-error';
import {
    getFirebaseAuthUserMessage,
    logFirebaseAuthError,
} from '@/lib/firebase-auth-user-message';
import { clearAuthRelatedSessionStorage } from '@/lib/auth-helpers';

let lastSyncToken = '';
let lastSyncTime = 0;
let syncPromise: Promise<Response> | null = null;

async function postSessionCookie(token: string): Promise<Response> {
    const now = Date.now();
    // Deduplicate in-flight and recent requests for the same token within 10 seconds
    if (token === lastSyncToken && now - lastSyncTime < 10000 && syncPromise) {
        return syncPromise;
    }
    lastSyncToken = token;
    lastSyncTime = now;
    syncPromise = fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
    }).finally(() => {
        syncPromise = null;
    });
    return syncPromise;
}

declare global {
    interface Window {
        recaptchaVerifier: RecaptchaVerifier | undefined;
        confirmationResult: ConfirmationResult | undefined;
    }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => {
        if (typeof window !== 'undefined' && auth?.currentUser) {
            return auth.currentUser;
        }
        return null;
    });
    const [authLoading, setAuthLoading] = useState<boolean>(() => {
        if (typeof window !== 'undefined' && auth?.currentUser) {
            return false;
        }
        return true;
    });
    const queryClient = useQueryClient();
    const router = useRouter();
    const isRenderingRef = useRef<boolean>(false);
    const currentContainerIdRef = useRef<string | null>(null);
    const verifierRef = useRef<RecaptchaVerifier | null>(null);
    const renderPromiseRef = useRef<Promise<void> | null>(null);
    const requestIdRef = useRef<number>(0);

    useEffect(() => {
        if (!auth) {
            setAuthLoading(false);
            return;
        }

        // Prefetch Identity Platform reCAPTCHA config (managed key used for phone/MFA SMS).
        void initializeRecaptchaConfig(auth).catch((err) => {
            console.warn('[auth] initializeRecaptchaConfig failed', err);
        });

        const unsubscribe = onIdTokenChanged(auth, async (user) => {
            if (user) {
                // Guest checkout sessions (anonymous / guest_* custom token) must not set
                // the HttpOnly session cookie (would unlock /dashboard and bounce /signin).
                const isCheckoutGuest =
                    user.isAnonymous || user.uid.startsWith('guest_');
                if (!isCheckoutGuest) {
                    const token = await user.getIdToken(false);
                    const res = await postSessionCookie(token);
                    if (res.status === 429) {
                        toast.error(
                            'Too many session requests from this network. Wait a few minutes or refresh the page.',
                        );
                    } else if (!res.ok) {
                        console.warn('[auth] Session cookie sync failed:', res.status);
                    }
                }
                setFirebaseUser(user);
            } else {
                try {
                    await fetch('/api/auth/session', {
                        method: 'DELETE',
                        credentials: 'include',
                    });
                } catch {
                    /* ignore */
                }
                setFirebaseUser(null);
                queryClient.removeQueries({ queryKey: queryKeys.user.all });
            }
            setAuthLoading(false);
        });

        return () => {
            if (window.recaptchaVerifier) {
                window.recaptchaVerifier.clear();
                window.recaptchaVerifier = undefined;
            }
            unsubscribe();
        };
    }, [queryClient]);

    const { data: userProfile, isFetched, isError } = useUserProfile(firebaseUser);

    const profileReady = useMemo(() => {
        if (!firebaseUser) return true;
        const uid = firebaseUser.uid;
        const cached = queryClient.getQueryData<User>(queryKeys.user.profile(uid));
        if (cached?.id === uid) return true;
        return isFetched;
    }, [firebaseUser, queryClient, isFetched]);

    const profileError = useMemo(() => {
        if (!firebaseUser || !profileReady) return false;
        const uid = firebaseUser.uid;
        const cached = queryClient.getQueryData<User>(queryKeys.user.profile(uid));
        if (cached?.id === uid) return false;
        return isError;
    }, [firebaseUser, profileReady, queryClient, isError]);

    // Optimize: use useMemo to prevent recomputing on every render
    const user = useMemo(() => {
        // Guest checkout sessions power Nest JWT only  treat as signed-out in the UI.
        if (!firebaseUser || firebaseUser.isAnonymous || firebaseUser.uid.startsWith('guest_')) {
            return null;
        }
        const uid = firebaseUser.uid;
        const profileKey = queryKeys.user.profile(uid);
        const fromCache = queryClient.getQueryData<User>(profileKey);
        const resolved =
            fromCache?.id === uid ? fromCache : userProfile?.id === uid ? userProfile : undefined;
        return (
            resolved ?? {
                id: uid,
                email: firebaseUser.email || '',
                role: APP_CONSTANTS.ROLES.USER as UserRole,
                emailVerified: firebaseUser.emailVerified,
                name: firebaseUser.displayName || '',
            }
        );
    }, [userProfile, firebaseUser, queryClient]);

    const isCheckoutGuestUser =
        !!firebaseUser &&
        (firebaseUser.isAnonymous || firebaseUser.uid.startsWith('guest_'));
    const loading =
        authLoading || (!!firebaseUser && !isCheckoutGuestUser && !profileReady);

    const completeLoginAfterUser = useCallback(
        async (firebaseUser: FirebaseUser, loginEmail?: string): Promise<UserRole> => {
            if (loginEmail) clearEmailLoginGuard(loginEmail);
            const token = await firebaseUser.getIdToken();

            // Parallelize session cookie setup and user doc fetching for fast authentication
            const sessPromise = postSessionCookie(token);
            const userDocPromise = db
                ? (async () => {
                      await queryClient.cancelQueries({
                          queryKey: queryKeys.user.profile(firebaseUser.uid),
                      });
                      return getUserDocSnapshotPreferServer(
                          doc(db, 'users', firebaseUser.uid),
                      );
                  })().catch((e: unknown) => {
                      console.warn('[auth] userDoc snapshot failed, falling back:', e);
                      return null;
                  })
                : Promise.resolve(null);

            const [sessRes, userDoc] = await Promise.all([sessPromise, userDocPromise]);

            if (sessRes.status === 429) {
                await signOut(auth!);
                throw new Error(
                    'Too many authentication attempts from this network. Please wait and try again.',
                );
            }
            if (!sessRes.ok) {
                await signOut(auth!);
                throw new Error('Could not complete sign-in securely. Please try again.');
            }

            if (db && userDoc) {
                try {
                    if (userDoc.exists()) {
                        const userData = userDoc.data();
                        const role: UserRole = parseUserRole(userData.role);
                        const rawAdminStatus =
                            typeof userData.adminStatus === 'string'
                                ? userData.adminStatus.toLowerCase().trim()
                                : 'none';
                        const normalizedAdminStatus: User['adminStatus'] =
                            rawAdminStatus === 'pending' ||
                            rawAdminStatus === 'approved' ||
                            rawAdminStatus === 'rejected'
                                ? rawAdminStatus
                                : 'none';

                        const myPromo =
                            (userData.myPromoCode as string) ||
                            (userData.referralCode as string) ||
                            generateUserPromoCode(userData.name || firebaseUser.displayName || '');

                        const userProfileData: User = {
                            id: firebaseUser.uid,
                            email: firebaseUser.email!,
                            role,
                            emailVerified: firebaseUser.emailVerified,
                            name: userData.name || firebaseUser.displayName || '',
                            phone: userData.phone,
                            adminStatus: normalizedAdminStatus,
                            hotelPartnerStatus: parseHotelPartnerStatus(
                                userData.hotelPartnerStatus,
                            ),
                            hotelPartnerRequest: userData.hotelPartnerRequest,
                            referralCode: myPromo,
                            myPromoCode: myPromo,
                            referredBy: userData.referredBy as string | undefined,
                        };

                        queryClient.setQueryData(queryKeys.user.profile(firebaseUser.uid), userProfileData);
                        setFirebaseUser(firebaseUser);
                        // Microtask yield so React Query subscribers receive synchronous store update
                        await new Promise<void>((resolve) => queueMicrotask(() => resolve()));
                        return role;
                    }
                } catch (e: unknown) {
                    logFirebaseAuthError('completeLoginAfterUser.firestore', e);
                    const code =
                        typeof e === 'object' && e !== null && 'code' in e
                            ? String((e as { code?: string }).code)
                            : '';
                    /** Rules/network: still signed in with Firebase Auth  avoid generic toast + blocked redirect */
                    if (
                        code === 'permission-denied' ||
                        code === 'unavailable' ||
                        code === 'failed-precondition'
                    ) {
                        const fallback: User = {
                            id: firebaseUser.uid,
                            email: firebaseUser.email!,
                            role: APP_CONSTANTS.ROLES.USER,
                            emailVerified: firebaseUser.emailVerified,
                            name: firebaseUser.displayName || '',
                            adminStatus: 'none',
                        };
                        queryClient.setQueryData(queryKeys.user.profile(firebaseUser.uid), fallback);
                        setFirebaseUser(firebaseUser);
                        return APP_CONSTANTS.ROLES.USER;
                    }
                    throw new Error(getFirebaseAuthUserMessage(e, 'completeLoginAfterUser'));
                }
            }
            return APP_CONSTANTS.ROLES.USER;
        },
        [auth, db, queryClient],
    );

    const login = async (email: string, password?: string): Promise<UserRole> => {
        if (!auth) throw new Error('Auth not initialized');
        if (!password) throw new Error('Password required');

        assertEmailLoginAllowed(email);

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            return await completeLoginAfterUser(userCredential.user, email);
        } catch (error: unknown) {
            const code =
                typeof error === 'object' && error && 'code' in error
                    ? String((error as { code?: string }).code)
                    : '';
            if (code === 'auth/multi-factor-auth-required' && auth) {
                const resolver = getMultiFactorResolver(auth, error as never);
                throw new MfaSignInRequiredError(resolver, email);
            }
            if (
                code === 'auth/wrong-password' ||
                code === 'auth/user-not-found' ||
                code === 'auth/invalid-credential'
            ) {
                recordEmailLoginFailure(email);
            }
            throw new Error(getFirebaseAuthUserMessage(error, 'login'));
        }
    };

    const register = useCallback(async (
        name: string,
        email: string,
        password?: string,
        options?: RegisterOptions,
    ) => {
        if (!auth) throw new Error("Auth not initialized");
        if (!db) {
            console.error('❌ Firestore (db) is undefined!');
            throw new Error("Database not initialized");
        }
        if (!password) throw new Error("Password required");

        const pwCheck = validatePasswordStrength(password);
        if (!pwCheck.ok) {
            throw new Error(pwCheck.message);
        }

        const accountType = options?.accountType || 'guest';
        if (accountType === 'hotel_partner') {
            const asDraft = options?.hotelPartner?.asDraft !== false;
            const hotelName = options?.hotelPartner?.hotelName?.trim();
            if (!asDraft && !hotelName) {
                throw new Error('Hotel name is required for a partner account');
            }
        }

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Guests + hotel partners start as role=user.
            // Super Admin (BookAddis staff) is never self-serve  only via Admin Requests.
            // Hotel portal opens only after Super Admin assigns a hotel_membership.
            const role = APP_CONSTANTS.ROLES.USER;
            const referralCode = options?.referralCode?.trim();
            const myPromoCode = generateUserPromoCode(name);

            const userDocRef = doc(db, "users", user.uid);
            const userData: Record<string, unknown> = {
                name,
                email,
                role,
                adminStatus: 'none',
                hotelPartnerStatus: 'none',
                myPromoCode,
                referralCode: myPromoCode,
                createdAt: serverTimestamp(),
            };

            if (accountType === 'hotel_partner' && options?.hotelPartner) {
                const asDraft = options.hotelPartner.asDraft !== false;
                userData.hotelPartnerStatus = asDraft ? 'draft' : 'pending';
                userData.hotelPartnerRequest = {
                    hotelName:
                        options.hotelPartner.hotelName?.trim() || 'Draft application',
                    city: options.hotelPartner.city?.trim() || null,
                    phone: options.hotelPartner.phone?.trim() || null,
                    message: options.hotelPartner.message?.trim() || null,
                    preferredPlanCode:
                        options.hotelPartner.preferredPlanCode?.trim() || null,
                    ...(asDraft ? {} : { submittedAt: serverTimestamp() }),
                    ...(options.hotelPartner.kyc
                        ? { kyc: options.hotelPartner.kyc }
                        : {}),
                };
            }

            if (referralCode) {
                userData.referredBy = referralCode;
            }

            await setDoc(userDocRef, userData);

            const verifyDoc = await getDoc(userDocRef);
            if (!verifyDoc.exists()) {
                console.error('❌ Warning: Document was not found after creation!');
            }
        } catch (error) {
            throw new Error(getFirebaseAuthUserMessage(error, 'register'));
        }
    }, [auth, db, queryClient]);


    const loginWithGoogle = async (): Promise<UserRole> => {
        if (!auth) throw new Error("Auth not initialized");
        if (!db) throw new Error("Firestore not initialized. Please check your Firebase configuration.");

        const provider = new GoogleAuthProvider();
        try {
            const userCredential = await signInWithPopup(auth, provider);
            return await completeLoginAfterUser(userCredential.user);
        } catch (error: unknown) {
            const code =
                typeof error === 'object' && error && 'code' in error
                    ? String((error as { code?: string }).code)
                    : '';
            if (code === 'auth/multi-factor-auth-required' && auth) {
                const resolver = getMultiFactorResolver(auth, error as never);
                throw new MfaSignInRequiredError(resolver);
            }
            throw new Error(getFirebaseAuthUserMessage(error, 'loginWithGoogle'));
        }
    };

    const sendSmsForMfaSignIn = useCallback(
        async (
            resolver: MultiFactorResolver,
            hintIndex: number,
            recaptchaVerifier: RecaptchaVerifier,
        ): Promise<string> => {
            if (!auth) throw new Error('Auth not initialized');
            const hint = resolver.hints[hintIndex];
            if (!hint || hint.factorId !== PhoneMultiFactorGenerator.FACTOR_ID) {
                throw new Error('SMS verification is not available for this account.');
            }
            const phoneAuthProvider = new PhoneAuthProvider(auth);
            return phoneAuthProvider.verifyPhoneNumber(
                { multiFactorHint: hint, session: resolver.session },
                recaptchaVerifier,
            );
        },
        [auth],
    );

    const completeSmsMfaSignIn = useCallback(
        async (
            resolver: MultiFactorResolver,
            verificationId: string,
            smsCode: string,
            emailForRateLimitGuard?: string,
        ): Promise<UserRole> => {
            if (!auth) throw new Error('Auth not initialized');
            const cred = PhoneAuthProvider.credential(verificationId, smsCode.trim());
            const assertion = PhoneMultiFactorGenerator.assertion(cred);
            const userCred = await resolver.resolveSignIn(assertion);
            return completeLoginAfterUser(userCred.user, emailForRateLimitGuard);
        },
        [auth, completeLoginAfterUser],
    );

    const reauthenticateForMfaEnrollment = useCallback(
        async (password?: string) => {
            if (!auth?.currentUser) throw new Error('Not signed in');
            const u = auth.currentUser;
            const hasPwd = u.providerData.some((p) => p.providerId === 'password');
            if (hasPwd) {
                const email = u.email;
                if (!email) throw new Error('No email on account');
                if (!password?.trim()) throw new Error('Enter your password to continue');
                await reauthenticateWithCredential(u, EmailAuthProvider.credential(email, password));
                return;
            }
            const gp = new GoogleAuthProvider();
            await reauthenticateWithPopup(u, gp);
        },
        [auth],
    );

    const sendMfaEnrollmentSms = useCallback(
        async (e164Phone: string, recaptchaVerifier: RecaptchaVerifier): Promise<string> => {
            if (!auth?.currentUser) throw new Error('Not signed in');
            try {
                const session = await multiFactor(auth.currentUser).getSession();
                const phoneAuthProvider = new PhoneAuthProvider(auth);
                const verifyPromise = phoneAuthProvider.verifyPhoneNumber(
                    { phoneNumber: e164Phone.trim(), session },
                    recaptchaVerifier,
                );
                // Firebase can hang on reCAPTCHA / billing / region misconfig  surface that.
                const timeoutMs = 45_000;
                const timed = await Promise.race([
                    verifyPromise,
                    new Promise<never>((_, reject) => {
                        window.setTimeout(() => {
                            reject(
                                new Error(
                                    'SMS request timed out after 45s. Check: Blaze billing, Identity Platform upgrade, Ethiopia SMS region allow-list, reCAPTCHA solved, and browser Network tab for identitytoolkit.googleapis.com failures.',
                                ),
                            );
                        }, timeoutMs);
                    }),
                ]);
                return timed;
            } catch (error) {
                if (error instanceof Error && error.message.startsWith('SMS request timed out')) {
                    throw error;
                }
                throw new Error(getFirebaseAuthUserMessage(error, 'sendMfaEnrollmentSms'));
            }
        },
        [auth],
    );

    const completeMfaEnrollment = useCallback(
        async (verificationId: string, smsCode: string, displayName = 'Mobile phone') => {
            if (!auth?.currentUser) throw new Error('Not signed in');
            const cred = PhoneAuthProvider.credential(verificationId, smsCode.trim());
            const assertion = PhoneMultiFactorGenerator.assertion(cred);
            await multiFactor(auth.currentUser).enroll(assertion, displayName);
            toast.success('Two-factor authentication is enabled for your account.');
            await queryClient.invalidateQueries({ queryKey: queryKeys.user.all });
        },
        [auth, queryClient],
    );

    const sendVerificationEmail = async () => {
        if (!auth?.currentUser) throw new Error('No user logged in');
        try {
            const origin =
                typeof window !== 'undefined' ? window.location.origin : '';
            if (origin) {
                await sendEmailVerification(auth.currentUser, {
                    url: `${origin}/settings/mfa`,
                    handleCodeInApp: false,
                });
            } else {
                await sendEmailVerification(auth.currentUser);
            }
        } catch (error) {
            throw new Error(
                getFirebaseAuthUserMessage(error, 'sendVerificationEmail'),
            );
        }
    };

    const sendPasswordReset = async (email: string) => {
        if (!auth) throw new Error("Auth not initialized");
        assertPasswordResetAllowed(email);
        try {
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            if (origin) {
                await sendPasswordResetEmail(auth, email, {
                    url: `${origin}/reset-password`,
                    handleCodeInApp: false,
                });
            } else {
                await sendPasswordResetEmail(auth, email);
            }
            recordPasswordResetRequest(email);
        } catch (error) {
            throw new Error(getFirebaseAuthUserMessage(error, 'sendPasswordReset'));
        }
    };

    const changePassword = useCallback(
        async (currentPassword: string, newPassword: string) => {
            if (!auth?.currentUser) throw new Error('Not signed in');
            const u = auth.currentUser;
            const email = u.email;
            if (!email) throw new Error('No email on this account');

            const hasPasswordProvider = u.providerData.some((p) => p.providerId === 'password');
            if (!hasPasswordProvider) {
                throw new Error(
                    'Password change is only available for email/password accounts. For Google sign-in, use your Google account security settings.',
                );
            }

            const pwCheck = validatePasswordStrength(newPassword);
            if (!pwCheck.ok) {
                throw new Error(pwCheck.message);
            }

            try {
                const credential = EmailAuthProvider.credential(email, currentPassword);
                await reauthenticateWithCredential(u, credential);
                await updatePassword(u, newPassword);
                toast.success('Password updated successfully');
                await queryClient.invalidateQueries({ queryKey: queryKeys.user.all });
            } catch (error) {
                throw new Error(getFirebaseAuthUserMessage(error, 'changePassword'));
            }
        },
        [auth, queryClient],
    );

    const requireAuth = () => {
        if (!user && !loading) {
            const currentPath = window.location.pathname + window.location.search;
            router.push(`${APP_CONSTANTS.AUTH.SIGNIN_PATH}?${APP_CONSTANTS.AUTH.REDIRECT_PARAM}=${encodeURIComponent(currentPath)}`);
        }
    };

    const clearRecaptcha = useCallback(() => {
        if (typeof window === 'undefined') return;

        // Increment Request ID to invalidate any in-flight renders
        requestIdRef.current += 1;

        if (verifierRef.current) {
            try {
                verifierRef.current.clear();
            } catch (e) {
                // console.warn('Error clearing verifier ref:', e);
            }
            verifierRef.current = null;
        }

        if (window.recaptchaVerifier) {
            try {
                window.recaptchaVerifier.clear();
            } catch (e) {
                // console.warn('Error clearing global verifier:', e);
            }
            window.recaptchaVerifier = undefined;
        }

        if (currentContainerIdRef.current) {
            const element = document.getElementById(currentContainerIdRef.current);
            if (element) {
                element.innerHTML = '';
            }
            currentContainerIdRef.current = null;
        }

        isRenderingRef.current = false;
        renderPromiseRef.current = null;
    }, []);

    const logout = useCallback(async () => {
        if (!auth) throw new Error('Auth not initialized');
        clearRecaptcha();
        clearAuthRelatedSessionStorage();

        // Clear HttpOnly session first so middleware won't bounce back into /admin.
        try {
            await fetch('/api/auth/session', {
                method: 'DELETE',
                credentials: 'include',
            });
        } catch (e) {
            console.warn('[auth] Session cookie clear failed', e);
        }

        try {
            await signOut(auth);
        } catch (e) {
            console.warn('[auth] Firebase signOut failed', e);
        }

        setFirebaseUser(null);
        queryClient.removeQueries({ queryKey: queryKeys.user.all });
        queryClient.clear();

        router.replace('/');
        router.refresh();
    }, [auth, clearRecaptcha, queryClient, router]);

    const renderRecaptcha = useCallback(async (containerId: string = 'recaptcha-container', size: 'invisible' | 'normal' = 'invisible', onSolved?: () => void) => {
        if (!auth || typeof window === 'undefined') return;

        // 1. Mark this specific call with a new ID
        const myRequestId = ++requestIdRef.current;

        // 2. Small delay to allow any unmount cleanups to process
        await new Promise(resolve => setTimeout(resolve, 0));

        // 3. If a newer request already started during our delay, bail
        if (myRequestId !== requestIdRef.current) return;

        const element = document.getElementById(containerId);
        if (!element) return;

        // 4. Return existing promise if we're already rendering this container
        if (renderPromiseRef.current && currentContainerIdRef.current === containerId) {
            return renderPromiseRef.current;
        }

        // 5. If we're rendering something else, clear it first
        if (currentContainerIdRef.current && currentContainerIdRef.current !== containerId) {
            clearRecaptcha();
            // Be sure to update myRequestId as clearRecaptcha increments it
            requestIdRef.current = myRequestId;
        }

        const renderTask = (async () => {
            isRenderingRef.current = true;
            currentContainerIdRef.current = containerId;

            try {
                // Final safety check before new initialization
                if (myRequestId !== requestIdRef.current) return;

                if (element.hasChildNodes() && verifierRef.current) {
                    verifierRef.current.clear();
                    element.innerHTML = '';
                }

                // Final safety clear
                element.innerHTML = '';

                const verifier = new RecaptchaVerifier(auth, containerId, {
                    size: size,
                    callback: (token: string) => {
                        if (onSolved) onSolved();
                    },
                    'expired-callback': () => {
                        // console.warn('reCAPTCHA expired');
                    }
                });

                // Double check if we were cleared during constructor
                if (myRequestId !== requestIdRef.current) {
                    try { verifier.clear(); } catch (e) { }
                    return;
                }

                verifierRef.current = verifier;
                window.recaptchaVerifier = verifier;

                await verifier.render();

                // console.info(`reCAPTCHA rendered successfully in #${containerId}`);
            } catch (error) {
                console.error('Error rendering reCAPTCHA:', error);
                if (typeof window !== 'undefined') {
                    console.warn(
                        '[reCAPTCHA] Failed to render. Diagnostics:\n' +
                        '1. Authorized Domains: Verify that "' + (window.location?.hostname || 'bookaddis.com') + '" is added under Firebase Console -> Authentication -> Settings -> Authorized Domains.\n' +
                        '2. Network/QUIC Protocol Error: If you see net::ERR_QUIC_PROTOCOL_ERROR, UDP port 443 is blocked/dropped on your network. Disable QUIC at chrome://flags/#enable-quic.\n' +
                        '3. Ad-blocker or firewall blocking *.gstatic.com or google.com/recaptcha.'
                    );
                }
                if (myRequestId === requestIdRef.current) {
                    isRenderingRef.current = false;
                    currentContainerIdRef.current = null;
                    verifierRef.current = null;
                }
                throw error;
            } finally {
                if (myRequestId === requestIdRef.current) {
                    renderPromiseRef.current = null;
                }
            }
        })();

        renderPromiseRef.current = renderTask;
        return renderTask;
    }, [auth, clearRecaptcha]);

    // Obsolete: Phone auth removed
    const sendOtp = async (phoneNumber: string) => {
        throw new Error("Phone authentication is currently disabled.");
    };

    const value: AuthContextType = {
        user, // Use the memoized user which includes the fallback
        loading,
        profileReady,
        profileError,
        login,
        register,
        logout,
        loginWithGoogle,
        sendSmsForMfaSignIn,
        completeSmsMfaSignIn,
        reauthenticateForMfaEnrollment,
        sendMfaEnrollmentSms,
        completeMfaEnrollment,
        sendVerificationEmail,
        sendPasswordReset,
        changePassword,
        requireAuth,
        renderRecaptcha,
        clearRecaptcha
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
