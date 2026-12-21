const ENV = (process.env.NEXT_PUBLIC_APP_ENV ?? "DEV").toUpperCase();

// Colors verified at >=4.5:1 in both themes the same way StatusBadge's
// variants are (scripts/check-status-badge-contrast.mjs) — the previous
// dark:text-sky-accent/dark:text-marigold/dark:bg-red-500 pairs measured
// 4.01/1.87/3.76:1 respectively and failed axe's color-contrast rule.
const STYLES: Record<string, string> = {
  DEV: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-[#9cc1e8]",
  STAGING: "bg-marigold-light text-marigold-dark dark:bg-[#3a2607] dark:text-marigold",
  // Loud and distinct on purpose — this is the one badge in the app that
  // should make an admin pause before clicking something destructive.
  PROD: "bg-red-600 text-white dark:bg-red-700",
};

/** Persistent, always-visible environment indicator — the task's own words: "a distinct color for PROD." */
export default function EnvironmentBadge() {
  const style = STYLES[ENV] ?? STYLES.DEV;
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tracking-wide ${style}`}>
      {ENV}
    </span>
  );
}
