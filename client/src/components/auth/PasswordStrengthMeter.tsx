function scorePassword(password: string): number {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(score, 4);
}

const LABELS = ["Very weak", "Weak", "Fair", "Good", "Strong"];
const BAR_COLORS = [
  "bg-red-500",
  "bg-orange-500",
  "bg-marigold",
  "bg-sky-accent",
  "bg-green-500",
];
const LABEL_COLORS = [
  "text-red-500",
  "text-orange-500",
  "text-marigold-dark dark:text-marigold-light",
  "text-sky-accent",
  "text-green-600 dark:text-green-400",
];

export default function PasswordStrengthMeter({
  password,
}: {
  password: string;
}) {
  if (!password) return null;
  const score = scorePassword(password);

  return (
    <div className="mt-1.5" aria-live="polite">
      <div className="flex gap-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${
              i < score ? BAR_COLORS[score] : "bg-border dark:bg-dark-border"
            }`}
          />
        ))}
      </div>
      <p className={`mt-1 text-xs font-medium ${LABEL_COLORS[score]}`}>
        {LABELS[score]}
      </p>
    </div>
  );
}
