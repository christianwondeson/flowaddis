import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isScannerViewportWidth,
  SCANNER_MAX_VIEWPORT_PX,
} from '@/hooks/use-scanner-viewport';

describe('scanner viewport gating', () => {
  it('enables scanner only for mobile and tablet widths (< 1280px)', () => {
    expect(SCANNER_MAX_VIEWPORT_PX).toBe(1279);
    expect(isScannerViewportWidth(375)).toBe(true);
    expect(isScannerViewportWidth(768)).toBe(true);
    expect(isScannerViewportWidth(1024)).toBe(true);
    expect(isScannerViewportWidth(1279)).toBe(true);
    expect(isScannerViewportWidth(1280)).toBe(false);
    expect(isScannerViewportWidth(1440)).toBe(false);
    expect(isScannerViewportWidth(0)).toBe(false);
    expect(isScannerViewportWidth(-10)).toBe(false);
  });

  it('never uses navigator.userAgent or platform sniffing', () => {
    const hookSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/hooks/use-scanner-viewport.ts'),
      'utf8',
    );
    expect(hookSrc).not.toMatch(/userAgent|userAgentData|navigator\.platform/i);
  });
});
