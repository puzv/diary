"use client";

import { useEffect, useRef, useState } from "react";
import { formatDiaryDate, todayInDiaryZone } from "@/lib/entries";
import { solarTermsOfMonth } from "@/lib/solar-terms";
import moments from "./date-picker.module.css";
import { isMotionEnabled } from "./spring";

type DiaryDatePickerProps = {
  id: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
};

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"] as const;

type CalendarCell = {
  iso: string;
  dayNumber: number;
  inMonth: boolean;
  term?: string;
};

function parseYm(ym: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) {
    const today = todayInDiaryZone();
    return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
  }
  return { year: Number(match[1]), month: Number(match[2]) };
}

function shiftYm(ym: string, step: number): string {
  const { year, month } = parseYm(ym);
  const shifted = new Date(Date.UTC(year, month - 1 + step, 1));
  const y = shifted.getUTCFullYear();
  if (y < 1901 || y > 2100) return ym;
  return `${y}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

function buildCalendarGrid(ym: string): CalendarCell[] {
  const { year, month } = parseYm(ym);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;

  const termMap = new Map<string, string>();
  for (const mShift of [-1, 0, 1]) {
    const ref = new Date(Date.UTC(year, month - 1 + mShift, 1));
    for (const term of solarTermsOfMonth(ref.getUTCFullYear(), ref.getUTCMonth() + 1)) {
      termMap.set(term.date, term.name);
    }
  }

  const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(Date.UTC(year, month - 1, 1 - offset + i));
    const iso = d.toISOString().slice(0, 10);
    cells.push({
      iso,
      dayNumber: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month - 1 && d.getUTCFullYear() === year,
      term: termMap.get(iso),
    });
  }
  return cells;
}

export function DiaryDatePicker({
  id,
  name,
  value,
  onChange,
  disabled = false,
  ariaInvalid = false,
  ariaDescribedBy,
}: DiaryDatePickerProps) {
  const today = todayInDiaryZone();
  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [viewYm, setViewYm] = useState(() => (value || today).slice(0, 7));

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggleOpen() {
    if (disabled) return;
    if (!open) {
      setViewYm((value || today).slice(0, 7));
    }
    setOpen(prev => !prev);
  }

  function selectDate(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    setViewYm(prev => shiftYm(prev, delta));
    const grid = gridRef.current;
    if (grid && isMotionEnabled() && typeof grid.animate === "function") {
      grid.animate(
        [
          { transform: `translateX(${delta * 12}px)`, opacity: 0.32 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 220, easing: "cubic-bezier(.16, 1, .3, 1)" },
      );
    }
  }

  const { year, month } = parseYm(viewYm);
  const cells = open ? buildCalendarGrid(viewYm) : [];

  return (
    <div ref={rootRef} className={moments.datePickerRoot}>
      <input type="hidden" name={name} value={value} />
      <button
        id={id}
        type="button"
        data-moment-control=""
        className={moments.dateTrigger}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-invalid={ariaInvalid ? "true" : undefined}
        aria-describedby={ariaDescribedBy}
        onClick={toggleOpen}
      >
        <svg className={moments.dateIcon} width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="12" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.35" />
          <path d="M5.2 1.8V4.2M10.8 1.8V4.2M2 6.5H14" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
        <span className={moments.dateLabel}>{value ? formatDiaryDate(value) : "选择日期"}</span>
        <svg className={moments.dateChevron} width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="选择日记日期"
          className={moments.datePopover}
        >
          <div className={moments.dateHead}>
            <p className={moments.dateMonthLabel}>
              {year} 年 {month} 月
            </p>
            <div className={moments.dateNavGroup}>
              <button
                type="button"
                data-moment-control=""
                className={moments.dateNavBtn}
                aria-label="上个月"
                onClick={() => shiftMonth(-1)}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M8.5 3.5L5 7L8.5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button
                type="button"
                data-moment-control=""
                className={moments.dateNavBtn}
                aria-label="下个月"
                onClick={() => shiftMonth(1)}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M5.5 3.5L9 7L5.5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>

          <div className={moments.dateWeekdays} aria-hidden="true">
            {WEEKDAYS.map(day => <span key={day}>{day}</span>)}
          </div>

          <div ref={gridRef} className={moments.dateGrid} role="grid" aria-label={`${year} 年 ${month} 月`}>
            {cells.map(cell => {
              const selected = cell.iso === value;
              const isToday = cell.iso === today;
              const cellClass = [
                moments.dateCell,
                !cell.inMonth ? moments.dateCellOutside : "",
                isToday ? moments.dateCellToday : "",
                selected ? moments.dateCellSelected : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <button
                  key={cell.iso}
                  type="button"
                  data-moment-control=""
                  className={cellClass}
                  aria-label={`${formatDiaryDate(cell.iso)}${cell.term ? ` · ${cell.term}` : ""}`}
                  aria-pressed={selected}
                  onClick={() => selectDate(cell.iso)}
                >
                  <span>{cell.dayNumber}</span>
                  {cell.term && <span className={moments.dateTerm}>{cell.term}</span>}
                </button>
              );
            })}
          </div>

          <div className={moments.dateFoot}>
            <span>今日 · {today.slice(5).replace("-", "/")}</span>
            <button
              type="button"
              data-moment-control=""
              className={moments.dateTodayBtn}
              onClick={() => selectDate(today)}
            >
              回到今天
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
