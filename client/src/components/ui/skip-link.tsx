/**
 * Invisible until focused (Tab from a fresh page load lands here first) —
 * jumps keyboard users straight to #main-content, past the sidebar/topbar
 * nav that would otherwise require tabbing through every link first.
 */
export default function SkipLink({ targetId = "main-content" }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg"
    >
      Skip to content
    </a>
  );
}
