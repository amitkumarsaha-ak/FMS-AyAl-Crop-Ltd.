/**
 * AYAL Crop Limited - Facility Management System (FMS)
 * Brand & Theme Configuration (Light & Dark Modes)
 *
 * Primary brand color (#17542D) is extracted from the AYAL Crop Limited logo.
 * You can customize these values directly or let `syncThemeFromLogo()` dynamically
 * sample the logo image at runtime.
 */

export type ThemeMode = 'light' | 'dark';

export interface BrandTheme {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  primarySubtle: string;
  secondary: string;
  accent: string;
  surfaceBase: string;
  surfaceCard: string;
  surfaceBorder: string;
}

export const defaultBrandTheme: BrandTheme = {
  primary: '#17542D',
  primaryHover: '#114022',
  primaryLight: '#E8F3EC',
  primarySubtle: '#F3F9F5',
  secondary: '#1E6B3B',
  accent: '#0F766E',
  surfaceBase: '#F8FAFC',
  surfaceCard: '#FFFFFF',
  surfaceBorder: '#E2E8F0',
};

export const defaultDarkTheme: BrandTheme = {
  primary: '#1E743E',
  primaryHover: '#175A30',
  primaryLight: '#132D1D',
  primarySubtle: '#0F2217',
  secondary: '#26874B',
  accent: '#14B8A6',
  surfaceBase: '#0B1120',
  surfaceCard: '#111827',
  surfaceBorder: '#1F2937',
};

function clampChannel(val: number): number {
  return Math.max(0, Math.min(255, Math.round(val)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => clampChannel(x).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function mixWithWhite(r: number, g: number, b: number, weight: number): string {
  return rgbToHex(
    r + (255 - r) * weight,
    g + (255 - g) * weight,
    b + (255 - b) * weight
  );
}

function mixWithDark(r: number, g: number, b: number, weight: number): string {
  return rgbToHex(
    r * (1 - weight) + 15 * weight,
    g * (1 - weight) + 23 * weight,
    b * (1 - weight) + 42 * weight
  );
}

function darken(r: number, g: number, b: number, factor: number): string {
  return rgbToHex(r * (1 - factor), g * (1 - factor), b * (1 - factor));
}

function lighten(r: number, g: number, b: number, factor: number): string {
  return mixWithWhite(r, g, b, factor);
}

export function applyThemeVariables(theme: BrandTheme, mode: ThemeMode = 'light'): void {
  if (typeof document === 'undefined') return;
  const rootEl = document.documentElement;
  if (mode === 'dark') {
    rootEl.classList.add('dark');
  } else {
    rootEl.classList.remove('dark');
  }

  const root = rootEl.style;
  root.setProperty('--brand-primary', theme.primary);
  root.setProperty('--brand-primary-hover', theme.primaryHover);
  root.setProperty('--brand-primary-light', theme.primaryLight);
  root.setProperty('--brand-primary-subtle', theme.primarySubtle);
  root.setProperty('--brand-secondary', theme.secondary);
  root.setProperty('--brand-accent', theme.accent);
  root.setProperty('--surface-base', theme.surfaceBase);
  root.setProperty('--surface-card', theme.surfaceCard);
  root.setProperty('--surface-border', theme.surfaceBorder);
}

/**
 * Dynamically extracts the dominant brand color from the AYAL Crop Limited logo
 * and updates CSS custom properties for either light or dark mode.
 */
export function syncThemeFromLogo(
  logoSrc = '/images/ayal-logo.png',
  mode: ThemeMode = 'light'
): Promise<BrandTheme> {
  const fallback = mode === 'dark' ? defaultDarkTheme : defaultBrandTheme;
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(fallback);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          applyThemeVariables(fallback, mode);
          resolve(fallback);
          return;
        }

        const sampleWidth = 120;
        const sampleHeight = Math.max(24, Math.round((img.height / img.width) * sampleWidth));
        canvas.width = sampleWidth;
        canvas.height = sampleHeight;
        ctx.drawImage(img, 0, 0, sampleWidth, sampleHeight);

        const { data } = ctx.getImageData(0, 0, sampleWidth, sampleHeight);
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha > 150) {
            rSum += data[i];
            gSum += data[i + 1];
            bSum += data[i + 2];
            count++;
          }
        }

        if (count === 0) {
          applyThemeVariables(fallback, mode);
          resolve(fallback);
          return;
        }

        const r = Math.round(rSum / count);
        const g = Math.round(gSum / count);
        const b = Math.round(bSum / count);

        const dynamicTheme: BrandTheme =
          mode === 'dark'
            ? {
                ...defaultDarkTheme,
                primary: lighten(r, g, b, 0.14),
                primaryHover: rgbToHex(r, g, b),
                primaryLight: mixWithDark(r, g, b, 0.72),
                primarySubtle: mixWithDark(r, g, b, 0.84),
                secondary: lighten(r, g, b, 0.24),
              }
            : {
                ...defaultBrandTheme,
                primary: rgbToHex(r, g, b),
                primaryHover: darken(r, g, b, 0.22),
                primaryLight: mixWithWhite(r, g, b, 0.88),
                primarySubtle: mixWithWhite(r, g, b, 0.94),
                secondary: rgbToHex(clampChannel(r + 8), clampChannel(g + 24), clampChannel(b + 14)),
              };

        applyThemeVariables(dynamicTheme, mode);
        resolve(dynamicTheme);
      } catch {
        applyThemeVariables(fallback, mode);
        resolve(fallback);
      }
    };
    img.onerror = () => {
      applyThemeVariables(fallback, mode);
      resolve(fallback);
    };
    img.src = logoSrc;
  });
}
