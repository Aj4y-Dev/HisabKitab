const ENV = (process.env.NEXT_PUBLIC_APP_ENV ?? "DEV").toUpperCase();

const STYLES: Record<string, string> = {
  DEV: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
  STAGING: "bg-marigold-light text-marigold-dark dark:bg-marigold/15 dark:text-marigold",
  // Loud and distinct on purpose — this is the one badge in the app that
  // should make an admin pause before clicking something destructive.
  PROD: "bg-red-600 text-white dark:bg-red-500",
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
