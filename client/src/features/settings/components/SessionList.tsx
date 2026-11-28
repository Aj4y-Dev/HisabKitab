import SessionRow from "./SessionRow";
import type { SecuritySession } from "../types";

interface SessionListProps {
  sessions: SecuritySession[];
  onSignOut: (id: string) => void;
  signingOutId?: string | null;
}

export default function SessionList({
  sessions,
  onSignOut,
  signingOutId = null,
}: SessionListProps) {
  return (
    <div>
      {sessions.map((session) => (
        <SessionRow
          key={session.id}
          session={session}
          onSignOut={onSignOut}
          signingOut={signingOutId === session.id}
        />
      ))}
    </div>
  );
}
