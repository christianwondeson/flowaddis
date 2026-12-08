'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  IdCard,
  ImagePlus,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { clsx } from 'clsx';
import { useScannerViewport } from '@/hooks/use-scanner-viewport';
import type { ScanIdentityResult, ScannerMode } from '@/lib/scanner-types';

type IdentityHint = 'auto' | 'passport' | 'national_id';

export interface CameraDocumentScannerProps {
  mode?: ScannerMode;
  getAuthToken: () => Promise<string | null>;
  onIdentityScanned?: (result: ScanIdentityResult) => void;
  triggerLabel?: string;
  triggerSubtext?: string;
  className?: string;
}

const MAX_CANVAS_SIDE_PX = 1600;

async function sourceToJpegBlob(
  source: HTMLVideoElement | Blob,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  let bitmap: ImageBitmap | null = null;
  try {
    let srcW = 0;
    let srcH = 0;
    let drawTarget: CanvasImageSource;
    if (source instanceof HTMLVideoElement) {
      srcW = source.videoWidth;
      srcH = source.videoHeight;
      drawTarget = source;
    } else {
      bitmap = await createImageBitmap(source);
      srcW = bitmap.width;
      srcH = bitmap.height;
      drawTarget = bitmap;
    }

    if (srcW < 64 || srcH < 64) {
      throw new Error('Captured frame resolution is too small.');
    }

    const scale = Math.min(1, MAX_CANVAS_SIDE_PX / Math.max(srcW, srcH));
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    ctx.drawImage(drawTarget, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.86),
    );
    if (!blob) {
      throw new Error('Could not encode camera image.');
    }
    return blob;
  } finally {
    bitmap?.close();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 0;
    canvas.height = 0;
  }
}

export const CameraDocumentScanner: React.FC<CameraDocumentScannerProps> = ({
  getAuthToken,
  onIdentityScanned,
  triggerLabel,
  triggerSubtext,
  className,
}) => {
  const isScannerViewport = useScannerViewport();
  const [open, setOpen] = useState(false);
  const [identityHint, setIdentityHint] = useState<IdentityHint>('auto');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [identityResult, setIdentityResult] =
    useState<ScanIdentityResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const classifyCameraError = (err: unknown): string => {
    const name =
      err instanceof DOMException ||
      (typeof err === 'object' && err !== null && 'name' in err)
        ? String((err as { name?: unknown }).name || '')
        : '';

    if (
      name === 'NotAllowedError' ||
      name === 'PermissionDeniedError' ||
      name === 'SecurityError'
    ) {
      return 'Camera permission was declined or blocked by the app WebView. Grant Camera access in your device settings (or ask the mobile app WebView to allow video capture), or use "Take Photo" / "Choose from Gallery" below.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No camera hardware was detected on this device. Use "Choose from Gallery" below.';
    }
    if (
      name === 'NotReadableError' ||
      name === 'TrackStartError' ||
      name === 'AbortError'
    ) {
      return 'Camera is locked by another app or WebView session. Close other camera apps or use "Take Photo" / "Choose from Gallery" below.';
    }
    return 'Live camera preview is unavailable in this browser. Use "Take Photo" or "Choose from Gallery" below.';
  };

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setCameraError(
        'Camera preview requires HTTPS in browsers and in-app WebViews. Use "Take Photo" or "Choose from Gallery" below.',
      );
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError(
        'Live camera preview is restricted in this in-app browser. Use "Take Photo" or "Choose from Gallery" below.',
      );
      return;
    }

    setCameraStarting(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (constraintErr) {
        const errName =
          typeof constraintErr === 'object' &&
          constraintErr !== null &&
          'name' in constraintErr
            ? String((constraintErr as { name?: unknown }).name || '')
            : '';
        if (
          errName === 'OverconstrainedError' ||
          errName === 'ConstraintNotSatisfiedError'
        ) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'environment' },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          }
        } else {
          throw constraintErr;
        }
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch (err) {
      setCameraError(classifyCameraError(err));
    } finally {
      setCameraStarting(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    if (!open || !isScannerViewport) {
      stopCamera();
      return;
    }
    if (!identityResult) {
      void startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, isScannerViewport, identityResult, startCamera, stopCamera]);

  const handleClose = () => {
    stopCamera();
    setOpen(false);
    setIdentityResult(null);
    setCameraError(null);
  };

  const uploadBlobForScan = async (rawSource: HTMLVideoElement | Blob) => {
    setProcessing(true);
    let imageBlob: Blob | null = null;
    try {
      const token = await getAuthToken();
      if (!token) {
        return;
      }

      imageBlob = await sourceToJpegBlob(rawSource);
      stopCamera();

      const form = new FormData();
      form.append('file', imageBlob, 'scan.jpg');
      if (identityHint !== 'auto') {
        form.append('hint', identityHint);
      }

      const res = await fetch('/api/scanner/identity', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: form,
      });

      const data = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;

      if (!res.ok) {
        const msg =
          (typeof data.error === 'string' && data.error) ||
          (typeof data.message === 'string' && data.message) ||
          'Could not read document. Please try again in better lighting.';
        toast.error(msg);
        void startCamera();
        return;
      }

      setIdentityResult(data as unknown as ScanIdentityResult);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Unable to process camera image.',
      );
      void startCamera();
    } finally {
      imageBlob = null;
      setProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadBlobForScan(file);
  };

  const handleRetake = () => {
    setIdentityResult(null);
    void startCamera();
  };

  const handleApplyResult = () => {
    if (identityResult) {
      onIdentityScanned?.(identityResult);
      handleClose();
    }
  };

  // Screen-size-only gating: never render camera hooks or modal on desktop (>= 1280px).
  if (!isScannerViewport) {
    return null;
  }

  const defaultTitle = 'Scan Passport or National ID';
  const defaultSub = 'Auto-fills traveler name & country code in seconds';

  return (
    <div className={clsx('xl:hidden', className)}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-between gap-3 rounded-xl border border-dashed border-brand-primary/45 bg-brand-primary/5 hover:bg-brand-primary/10 px-3.5 py-2.5 text-left transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-primary text-white shadow-xs">
            <IdCard className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {triggerLabel || defaultTitle}
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              {triggerSubtext || defaultSub}
            </p>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-brand-primary border border-brand-primary/20 shadow-2xs">
          <Camera className="h-3.5 w-3.5" />
          Scan
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-10050 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={defaultTitle}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <IdCard className="h-5 w-5 text-brand-primary" />
                <h3 className="text-sm font-bold text-slate-900">
                  {triggerLabel || defaultTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close scanner"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 overflow-y-auto">
              {!identityResult && (
                <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                  {(
                    [
                      ['auto', 'Auto Detect'],
                      ['passport', 'Passport'],
                      ['national_id', 'Fayda / National ID'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setIdentityHint(val)}
                      className={clsx(
                        'flex-1 rounded-lg py-1.5 px-2 transition-colors',
                        identityHint === val
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {!identityResult ? (
                <>
                  <div className="relative w-full aspect-[1.42/1] overflow-hidden rounded-2xl bg-slate-950 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-white/75 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)]" />
                    <div className="pointer-events-none absolute bottom-2.5 inset-x-4 text-center">
                      <span className="inline-block rounded-full bg-slate-950/75 px-3 py-1 text-[11px] font-medium text-white">
                        Align passport MRZ page or Fayda ID inside the frame
                      </span>
                    </div>

                    {(cameraStarting || processing) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 text-white gap-2">
                        <Loader2 className="h-7 w-7 animate-spin" />
                        <span className="text-xs font-semibold">
                          {processing ? 'Scanning in memory...' : 'Starting camera...'}
                        </span>
                      </div>
                    )}
                  </div>

                  {cameraError && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{cameraError}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {!cameraError && (
                      <button
                        type="button"
                        disabled={processing || cameraStarting}
                        onClick={() =>
                          videoRef.current &&
                          void uploadBlobForScan(videoRef.current)
                        }
                        className="w-full h-11 rounded-xl bg-brand-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-brand-primary/90 disabled:opacity-50"
                      >
                        <Camera className="h-4 w-4" />
                        Capture & Scan
                      </button>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-100 disabled:opacity-50"
                      >
                        Take Photo
                      </button>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => galleryInputRef.current?.click()}
                        className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <ImagePlus className="h-4 w-4" />
                        Choose from Gallery
                      </button>
                    </div>
                  </div>
                </>
              ) : identityResult ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4" />
                        {identityResult.documentType === 'passport'
                          ? 'Passport Read'
                          : identityResult.documentType === 'national_id'
                            ? 'National / Fayda ID Read'
                            : 'Identity Read'}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        {Math.round(identityResult.confidence * 100)}% confidence
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-xs pt-1">
                      <div>
                        <dt className="text-slate-500">Full Name</dt>
                        <dd className="font-bold text-slate-900">
                          {identityResult.fullName || 'Not detected'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Nationality</dt>
                        <dd className="font-bold text-slate-900">
                          {identityResult.nationalityCode || '—'}{' '}
                          {identityResult.dialCode ? `(${identityResult.dialCode})` : ''}
                        </dd>
                      </div>
                      {identityResult.expiryDate && (
                        <div>
                          <dt className="text-slate-500">Expiry</dt>
                          <dd
                            className={clsx(
                              'font-bold',
                              identityResult.expired ? 'text-red-600' : 'text-slate-900',
                            )}
                          >
                            {identityResult.expiryDate}
                            {identityResult.expired ? ' (Expired)' : ''}
                          </dd>
                        </div>
                      )}
                      {identityResult.documentNumber && (
                        <div>
                          <dt className="text-slate-500">ID / Passport No.</dt>
                          <dd className="font-mono font-semibold text-slate-900">
                            ••••{identityResult.documentNumber.slice(-4)}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  {identityResult.warnings.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 space-y-1">
                      {identityResult.warnings.map((w) => (
                        <p key={w} className="flex items-start gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="flex-1 h-10 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retake
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyResult}
                      className="flex-1 h-10 rounded-xl bg-brand-primary text-xs font-bold text-white hover:bg-brand-primary/90"
                    >
                      Apply Details
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Processed in memory only to pre-fill traveler details. Document images are never stored on disk.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
