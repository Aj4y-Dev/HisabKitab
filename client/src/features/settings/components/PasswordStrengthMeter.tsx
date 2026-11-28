import { getPasswordStrength } from "../utils";

interface PasswordStrengthMeterProps {
  password: string;
}

const SEGMENT_CLASSES: Record<string, string> = {
  empty: "bg-border",
  weak: "bg-destructive",
  fair: "bg-warning",
  strong: "bg-success",
};

const LABELS: Record<string, string> = {
  empty: "",
  weak: "Weak",
  fair: "Fair",
  strong: "Strong",
};

const FILLED_SEGMENTS: Record<string, number> = {
  empty: 0,
  weak: 1,
  fair: 2,
  strong: 3,
};

export default function PasswordStrengthMeter({
  password,
}: PasswordStrengthMeterProps) {
  const strength = getPasswordStrength(password);
  if (strength === "empty") return null;

  const filled = FILLED_SEGMENTS[strength];

  return (
    <div className="mt-2 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full ${
              i < filled ? SEGMENT_CLASSES[strength] : "bg-border"
            }`}
          />
        ))}
      </div>
      <span className="text-xs font-medium text-muted-foreground">
        {LABELS[strength]}
      </span>
    </div>
  );
}
