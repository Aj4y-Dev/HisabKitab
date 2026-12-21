#!/usr/bin/env node
/**
 * Verifies every StatusBadge variant's text/background pair meets WCAG AA
 * (>=4.5:1, normal text) in both light and dark mode. Run after any edit
 * to src/components/ui/status-badge.tsx's VARIANT_CLASSES — this script
 * hardcodes the resolved hex values rather than parsing Tailwind classes,
 * so a color change there must be mirrored here by hand.
 *
 * Usage: node scripts/check-status-badge-contrast.mjs
 */

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const num = parseInt(n, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function relativeLuminance({ r, g, b }) {
  const linearize = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(hexA, hexB) {
  const lA = relativeLuminance(hexToRgb(hexA));
  const lB = relativeLuminance(hexToRgb(hexB));
  const [lighter, darker] = lA > lB ? [lA, lB] : [lB, lA];
  return (lighter + 0.05) / (darker + 0.05);
}

// Resolved hex for every variant in status-badge.tsx, both themes. The
// emerald/red/indigo values are Tailwind v4's actual rendered sRGB output
// (Tailwind v4 defines its palette in OKLCH; getComputedStyle reports it
// back as lab(), converted to hex via a canvas fillStyle round-trip — see
// diag-lab-to-hex.mjs in session scratch — NOT the v3-era hex these shade
// names used to map to, which were visibly different and the reason an
// earlier pass of this check used slightly-off approximations). The rest
// are this project's own design tokens (src/styles/globals.css) or
// badge-local hardcoded colors, which render as the literal hex given.
const VARIANTS = {
  success: { light: ["#ecfdf5", "#006045"], dark: ["#002c22", "#00d492"] },
  danger: { light: ["#fef2f2", "#c10007"], dark: ["#460809", "#ff6467"] },
  warning: { light: ["#fbcb7c", "#7a4a0a"], dark: ["#3a2607", "#f5a623"] },
  info: { light: ["#e8eef5", "#2e5a8f"], dark: ["#1f2f42", "#9cc1e8"] },
  neutral: { light: ["#e8eef5", "#475569"], dark: ["#1f2f42", "#94a3b8"] },
  purple: { light: ["#eef2ff", "#432dd7"], dark: ["#1e1a4d", "#a3b3ff"] },
};

const MIN_RATIO = 4.5;
let failed = false;

for (const [variant, themes] of Object.entries(VARIANTS)) {
  for (const [theme, [bg, fg]] of Object.entries(themes)) {
    const ratio = contrastRatio(bg, fg);
    const pass = ratio >= MIN_RATIO;
    if (!pass) failed = true;
    console.log(
      `${pass ? "PASS" : "FAIL"}  ${ratio.toFixed(2)}:1  ${variant.padEnd(8)} ${theme.padEnd(5)} (bg ${bg} / text ${fg})`,
    );
  }
}

if (failed) {
  console.error("\nOne or more StatusBadge variants fall below WCAG AA (4.5:1).");
  process.exit(1);
} else {
  console.log("\nAll StatusBadge variants pass WCAG AA (4.5:1) in both themes.");
}
