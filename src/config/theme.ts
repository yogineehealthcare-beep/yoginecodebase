/**
 * Yoginee Healthcare — Centralized Design Tokens
 * Luxury Dark Emerald, Forest Green & Metallic Champagne Gold Palette.
 */

export const colors = {
  primary: '#103D29',        // Royal Herbal Green
  primaryDark: '#07291B',    // Deep Forest Green
  botanical: '#278447',      // Botanical Green
  secondary: '#286B46',      // Satin Upper Highlight Green
  midGreen: '#164931',       // Satin Mid Green
  gold: '#C6A15B',           // Champagne Gold
  goldLight: '#E7D2A0',      // Light Champagne Gold
  cream: '#F5F1E5',          // Warm Ivory
  mattePearl: '#F5F6F3',     // Matte Pearl
  white: '#FFFFFF',          // Pure White
  textPrimary: '#151C18',    // Primary Ink Text
  textSecondary: '#68736B',  // Secondary Muted Text
  border: '#E2E5E0',
  borderLight: '#EFF1ED',
  success: '#1D7A42',
  error: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
  bgPage: '#F5F6F3',
  bgCard: '#FFFFFF',
  overlay: 'rgba(7, 41, 27, 0.58)',
} as const;

export const typography = {
  fontFamily: "'Poppins', system-ui, -apple-system, sans-serif",
  fontFamilyHeading: "'Times New Roman', Times, serif",
  sizes: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.25rem',
    '2xl': '1.5rem',
    '3xl': '1.875rem',
    '4xl': '2.25rem',
    '5xl': '3rem',
  },
  weights: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },
} as const;

export const spacing = {
  px: '1px',
  0: '0',
  0.5: '0.125rem',
  1: '0.25rem',
  1.5: '0.375rem',
  2: '0.5rem',
  2.5: '0.625rem',
  3: '0.75rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  8: '2rem',
  10: '2.5rem',
  12: '3rem',
  16: '4rem',
  20: '5rem',
  24: '6rem',
} as const;

export const radii = {
  none: '0',
  sm: '0.25rem',
  md: '0.375rem',
  lg: '0.5rem',
  xl: '0.625rem',
  '2xl': '0.875rem',
  full: '9999px',
} as const;

export const shadows = {
  sm: '0 1px 2px rgba(7, 41, 27, 0.06)',
  md: '0 4px 12px -2px rgba(7, 41, 27, 0.10)',
  lg: '0 12px 24px -4px rgba(7, 41, 27, 0.14)',
  satinButton: 'inset 0 1px 0 rgba(231, 210, 160, 0.28), 0 2px 6px rgba(7, 41, 27, 0.25)',
} as const;

export const animation = {
  fast: '150ms',
  normal: '260ms',
  slow: '450ms',
  easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
} as const;

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1440px',
  '3xl': '1920px',
} as const;

export const zIndex = {
  dropdown: 40,
  sticky: 50,
  overlay: 60,
  modal: 70,
  toast: 80,
  tooltip: 90,
} as const;
