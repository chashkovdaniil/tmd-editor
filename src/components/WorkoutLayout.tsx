import * as React from "react";
import { EditorButton, tmdUi } from "./tmdUi";

export const workoutUi = {
  workoutTitleCard: {
    marginBottom: 12,
    padding: "18px 20px",
    border: "1px solid var(--background-modifier-border)",
    borderRadius: 16,
    background: "linear-gradient(135deg, var(--background-secondary), var(--background-primary))",
  },
  workoutTitle: {
    margin: 0,
    fontSize: 28,
    lineHeight: 1.2,
  },
  exerciseHeader: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
    marginBottom: 14,
  },
  exerciseTitleRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  exerciseBadge: {
    display: "inline-flex",
    flex: "0 0 auto",
    alignItems: "center",
    justifyContent: "center",
    width: 30,
    height: 30,
    borderRadius: 999,
    background: "var(--interactive-accent)",
    color: "var(--text-on-accent)",
    fontSize: 13,
    fontWeight: 700,
  },
  exerciseName: {
    margin: 0,
    overflow: "hidden",
    fontSize: 21,
    lineHeight: 1.25,
    textOverflow: "ellipsis",
  },
  setNumberCell: {
    width: 1,
    padding: "8px 10px",
    borderBottom: "1px solid var(--background-modifier-border)",
    color: "var(--text-muted)",
    fontSize: 12,
    fontWeight: 700,
    textAlign: "center",
    verticalAlign: "middle",
    whiteSpace: "nowrap",
  },
  tableInput: {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 10px",
    border: "1px solid var(--background-modifier-border)",
    borderRadius: 8,
    background: "var(--background-primary)",
    color: "var(--text-normal)",
    outline: "none",
  },
} satisfies Record<string, React.CSSProperties>;

export function WorkoutTitleCard({ title, focusable }: {
  title: string; focusable?: boolean;
}) {
  return (
    <div style={workoutUi.workoutTitleCard}>
      <span style={tmdUi.overline}>Тренировка</span>
      <h2 tabIndex={focusable ? -1 : undefined} style={workoutUi.workoutTitle}>{title}</h2>
    </div>
  );
}

export function WorkoutExerciseCard({ position, name, note, actions, children }: React.PropsWithChildren<{
  position: number; name: string; note?: string | null; actions?: React.ReactNode;
}>) {
  return (
    <section style={tmdUi.exerciseCard}>
      <div style={workoutUi.exerciseHeader}>
        <div style={workoutUi.exerciseTitleRow}>
          <span style={workoutUi.exerciseBadge}>{position}</span>
          <h3 style={workoutUi.exerciseName}>{name}</h3>
        </div>
        {actions}
      </div>
      {note && <div style={tmdUi.note}>{note}</div>}
      {children}
    </section>
  );
}

interface AddSetButtonProps {
  onClick: () => void;
  disabled?: boolean;
}

export const AddSetButton: React.FC<AddSetButtonProps> = ({ onClick, disabled }) => {
  const [pressed, setPressed] = React.useState(false);

  const pressedStyle: React.CSSProperties = pressed
    ? {
        transform: "scale(1.045)",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.25)",
        filter: "brightness(1.08)",
      }
    : {};

  return (
    <EditorButton
      type="button"
      onClick={onClick}
      disabled={disabled}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      style={{
        width: "100%",
        transition: "transform 0.12s ease, box-shadow 0.12s ease, filter 0.12s ease",
        ...pressedStyle,
      }}
      variant="primary"
    >
      + Подход
    </EditorButton>
  );
};
