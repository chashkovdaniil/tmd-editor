import * as React from "react";
import { IconName, setIcon } from "obsidian";
import { MOBILE_TOOLBAR_SPACE, usesMobileToolbar } from "../mobileToolbar";

const TIMER_DURATION = 3 * 60; // 180 seconds

type TimerState = "idle" | "running" | "paused";

// Pill geometry
const PILL_W = 232;
const PILL_H = 56;
const PILL_STROKE = 3;
const PILL_INS = PILL_STROKE / 2; // 1.5 — inset so stroke center sits inside container
const PILL_CAP = PILL_H / 2; // 28 — outer cap radius
const PILL_ARC_R = PILL_CAP - PILL_INS; // 26.5 — arc radius at stroke center
const PILL_STRAIGHT = PILL_W - PILL_H; // 176 — length of one straight section
const PILL_PERIMETER = 2 * PILL_STRAIGHT + 2 * Math.PI * PILL_ARC_R; // ≈ 518.5

// SVG path starts at center-top, goes clockwise around the pill
const PILL_PATH = [
  `M ${PILL_W / 2} ${PILL_INS}`,
  `L ${PILL_W - PILL_CAP} ${PILL_INS}`,
  `A ${PILL_ARC_R} ${PILL_ARC_R} 0 0 1 ${PILL_W - PILL_CAP} ${PILL_H - PILL_INS}`,
  `L ${PILL_CAP} ${PILL_H - PILL_INS}`,
  `A ${PILL_ARC_R} ${PILL_ARC_R} 0 0 1 ${PILL_CAP} ${PILL_INS}`,
  `L ${PILL_W / 2} ${PILL_INS}`,
].join(" ");

// Circular idle button geometry
const CIRC_SIZE = 60;
const CIRC_STROKE = 4;
const CIRC_R = CIRC_SIZE / 2 - CIRC_STROKE / 2; // 28
const CIRC_CIRCUM = 2 * Math.PI * CIRC_R;

const formatTime = (secs: number): string => {
  const m = Math.floor(secs / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

interface TIconProps {
  icon: IconName;
  style?: React.CSSProperties;
}

const TIcon: React.FC<TIconProps> = ({ icon, style }) => {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (ref.current) {
      ref.current.textContent = "";
      setIcon(ref.current, icon);
    }
  }, [icon]);
  return <span ref={ref} aria-hidden="true" style={style} />;
};

const ctrlBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 32,
  height: 32,
  padding: 0,
  border: "none",
  borderRadius: 8,
  background: "transparent",
  cursor: "pointer",
  color: "var(--text-normal)",
};

export const TimerWidget: React.FC = () => {
  const [timerState, setTimerState] = React.useState<TimerState>("idle");
  const [remaining, setRemaining] = React.useState(TIMER_DURATION);
  const intervalRef = React.useRef<number | null>(null);

  const stopInterval = React.useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startInterval = React.useCallback(() => {
    stopInterval();
    intervalRef.current = window.setInterval(() => {
      setRemaining(prev => {
        if (prev <= 1) {
          if (intervalRef.current !== null) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          setTimerState("idle");
          return TIMER_DURATION;
        }
        return prev - 1;
      });
    }, 1000);
  }, [stopInterval]);

  React.useEffect(() => () => stopInterval(), [stopInterval]);

  const handleStart = () => {
    setRemaining(TIMER_DURATION);
    setTimerState("running");
    startInterval();
  };

  const handlePause = () => {
    stopInterval();
    setTimerState("paused");
  };

  const handleResume = () => {
    setTimerState("running");
    startInterval();
  };

  const handleStop = () => {
    stopInterval();
    setTimerState("idle");
    setRemaining(TIMER_DURATION);
  };

  // arcOffset = 0 → full orange arc (just started); = PERIMETER → empty (time's up)
  const arcOffset = PILL_PERIMETER * (1 - remaining / TIMER_DURATION);

  const wrapperStyle: React.CSSProperties = {
    position: "fixed",
    bottom: usesMobileToolbar() ? MOBILE_TOOLBAR_SPACE : 80,
    right: 24,
    zIndex: 200,
  };

  if (timerState === "idle") {
    const decorArc = CIRC_CIRCUM * (5 / 6);
    const decorGap = CIRC_CIRCUM - decorArc;
    return (
      <div style={wrapperStyle}>
        <button
          onClick={handleStart}
          title="Запустить таймер на 3 минуты"
          style={{
            position: "relative",
            width: CIRC_SIZE,
            height: CIRC_SIZE,
            padding: 0,
            border: "none",
            borderRadius: "50%",
            background: "var(--background-primary)",
            boxShadow: "0 4px 20px rgba(0, 0, 0, 0.15)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width={CIRC_SIZE}
            height={CIRC_SIZE}
            style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
          >
            <circle
              cx={CIRC_SIZE / 2}
              cy={CIRC_SIZE / 2}
              r={CIRC_R}
              fill="none"
              stroke="var(--background-modifier-border)"
              strokeWidth={CIRC_STROKE}
            />
            <circle
              cx={CIRC_SIZE / 2}
              cy={CIRC_SIZE / 2}
              r={CIRC_R}
              fill="none"
              stroke="#f5a623"
              strokeWidth={CIRC_STROKE}
              strokeDasharray={`${decorArc} ${decorGap}`}
              strokeLinecap="round"
              transform={`rotate(-90 ${CIRC_SIZE / 2} ${CIRC_SIZE / 2})`}
            />
          </svg>
          <TIcon
            icon="timer"
            style={{ position: "relative", zIndex: 1, color: "var(--text-normal)" }}
          />
        </button>
      </div>
    );
  }

  return (
    <div style={wrapperStyle}>
      <div style={{ position: "relative", width: PILL_W, height: PILL_H }}>
        {/* Background layer */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: PILL_CAP,
            background: "var(--background-primary)",
            boxShadow: "0 8px 32px rgba(0, 0, 0, 0.18)",
          }}
        />
        {/* Progress border */}
        <svg
          width={PILL_W}
          height={PILL_H}
          style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
        >
          <path
            d={PILL_PATH}
            fill="none"
            stroke="var(--background-modifier-border)"
            strokeWidth={PILL_STROKE}
          />
          <path
            d={PILL_PATH}
            fill="none"
            stroke="#f5a623"
            strokeWidth={PILL_STROKE}
            strokeLinecap="round"
            strokeDasharray={PILL_PERIMETER}
            strokeDashoffset={arcOffset}
          />
        </svg>
        {/* Controls */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              fontFamily: "var(--font-monospace, monospace)",
              letterSpacing: 1,
              color: "var(--text-normal)",
              minWidth: 64,
              textAlign: "center",
            }}
          >
            {formatTime(remaining)}
          </span>
          <button
            onClick={timerState === "paused" ? handleResume : handlePause}
            title={timerState === "paused" ? "Продолжить" : "Пауза"}
            style={ctrlBtnStyle}
          >
            <TIcon icon={timerState === "paused" ? "play" : "pause"} />
          </button>
          <button
            onClick={handleStop}
            title="Стоп"
            style={ctrlBtnStyle}
          >
            <span
              style={{
                display: "block",
                width: 14,
                height: 14,
                borderRadius: 3,
                background: "#e03e3e",
              }}
            />
          </button>
        </div>
      </div>
    </div>
  );
};
