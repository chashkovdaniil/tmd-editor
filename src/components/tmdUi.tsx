import * as React from "react";

// The workout editor and the SQLite archive use the same visual primitives.
export const tmdUi = {
  page: {
    width: "100%",
    margin: 0,
    padding: 0,
    color: "var(--text-normal)",
  },
  topPanel: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    marginBottom: 12,
    padding: "16px 18px",
    border: "1px solid var(--background-modifier-border)",
    borderRadius: 14,
    background: "var(--background-secondary)",
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.08)",
  },
  fileInfo: {
    minWidth: 0,
  },
  overline: {
    display: "block",
    marginBottom: 4,
    color: "var(--text-muted)",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  fileName: {
    display: "block",
    overflow: "hidden",
    color: "var(--text-normal)",
    fontSize: 22,
    fontWeight: 700,
    lineHeight: 1.2,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  exerciseCard: {
    margin: "0 0 12px",
    padding: 18,
    border: "1px solid var(--background-modifier-border)",
    borderRadius: 16,
    background: "var(--background-primary)",
    boxShadow: "0 10px 30px rgba(0, 0, 0, 0.06)",
  },
  tableWrap: {
    containerType: "inline-size",
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
  },
  tableCell: {
    padding: 8,
    borderBottom: "1px solid var(--background-modifier-border)",
    verticalAlign: "middle",
  },
  tableHeaderCell: {
    padding: "10px 8px",
    borderBottom: "1px solid var(--background-modifier-border)",
    color: "var(--text-muted)",
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  },
  note: {
    marginBottom: 14,
    padding: "10px 12px",
    borderLeft: "3px solid var(--interactive-accent)",
    borderRadius: 8,
    background: "var(--background-secondary)",
    color: "var(--text-muted)",
    fontStyle: "italic",
  },
  quoteError: {
    marginBottom: 12,
    padding: "10px 14px",
    border: "1px solid var(--background-modifier-border)",
    borderRadius: 10,
    background: "var(--background-secondary)",
    color: "var(--text-error)",
    fontSize: 13,
  },
} satisfies Record<string, React.CSSProperties>;

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dashed";

const buttonBaseStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 34,
  padding: "7px 12px",
  border: "1px solid var(--background-modifier-border)",
  borderRadius: 10,
  background: "var(--background-secondary)",
  color: "var(--text-normal)",
  cursor: "pointer",
  fontSize: 13,
  fontWeight: 600,
  lineHeight: 1.2,
};

const compactButtonStyle: React.CSSProperties = {
  width: 32,
  minHeight: 32,
  padding: 0,
};

const disabledButtonStyle: React.CSSProperties = {
  cursor: "not-allowed",
  opacity: 0.5,
};

const buttonVariantStyles: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    borderColor: "var(--interactive-accent)",
    background: "var(--interactive-accent)",
    color: "var(--text-on-accent)",
  },
  secondary: {},
  ghost: {
    borderColor: "transparent",
    background: "transparent",
    color: "var(--text-muted)",
  },
  danger: {
    borderColor: "var(--text-error)",
    background: "transparent",
    color: "var(--text-error)",
  },
  dashed: {
    borderColor: "var(--interactive-accent)",
    borderStyle: "dashed",
    background: "transparent",
    color: "var(--interactive-accent)",
  },
};

interface EditorButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  compact?: boolean;
  variant?: ButtonVariant;
}

export const EditorButton: React.FC<EditorButtonProps> = ({
  compact = false,
  disabled = false,
  style,
  variant = "secondary",
  ...buttonProps
}) => (
  <button
    {...buttonProps}
    disabled={disabled}
    style={{
      ...buttonBaseStyle,
      ...buttonVariantStyles[variant],
      ...(compact ? compactButtonStyle : {}),
      ...(disabled ? disabledButtonStyle : {}),
      ...style,
    }}
  />
);

export const disclosureUi = {
  card: { ...tmdUi.exerciseCard, padding: 0 },
  summary: {
    padding: "12px 16px",
    minHeight: 44,
    boxSizing: "border-box",
    borderRadius: 16,
    cursor: "pointer",
    color: "var(--text-normal)",
    fontSize: 15,
    fontWeight: 600,
    lineHeight: "20px",
  },
  body: { padding: "0 14px 12px", minWidth: 0 },
  count: {
    marginInlineStart: 8,
    padding: "2px 8px",
    borderRadius: 999,
    background: "var(--background-secondary)",
    color: "var(--text-muted)",
    fontSize: 12,
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
  muted: { color: "var(--text-muted)" },
} satisfies Record<string, React.CSSProperties>;
