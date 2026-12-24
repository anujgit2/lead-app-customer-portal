"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Parse a stored `YYYY-MM-DD` into a local Date, or null when it is empty or not a date. */
function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplay(value: string): string {
  const date = parseIso(value);
  if (!date) return "";
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

/** Monday-first grid for the month of `view`, padded with days from the neighbouring months. */
function gridFor(view: Date): Date[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

/**
 * Date field styled with the portal's field tokens and popover. Keeps the native date input's
 * contract: `value` is `YYYY-MM-DD` (or empty), and `onChange` receives the same format.
 */
export function PortalDatePicker({
  id,
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
  disabled,
  invalid,
  describedBy,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const selected = parseIso(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Date>(() => selected ?? new Date());
  const [cursor, setCursor] = useState<Date>(() => selected ?? new Date());
  const [keyboardMove, setKeyboardMove] = useState(false);
  // days: pick a day. months: pick a month of the year. years: pick a year (12 at a time).
  const [mode, setMode] = useState<"days" | "months" | "years">("days");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const todayIso = toIso(new Date());

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  // Move focus to the day the keyboard landed on, so arrow keys keep working.
  useEffect(() => {
    if (!open || !keyboardMove) return;
    const button = rootRef.current?.querySelector<HTMLButtonElement>(`[data-date="${toIso(cursor)}"]`);
    button?.focus();
  }, [cursor, open, keyboardMove]);

  const openMenu = () => {
    if (disabled) return;
    const base = selected ?? new Date();
    setView(base);
    setCursor(base);
    setKeyboardMove(false);
    setMode("days");
    setOpen(true);
  };

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  const pick = (date: Date) => {
    onChange(toIso(date));
    close(true);
  };

  /** Previous / next: a month in day view, a year in month view, twelve years in year view. */
  const shiftView = (direction: -1 | 1) => {
    const step = mode === "days" ? 1 : 12;
    setView((current) => new Date(current.getFullYear(), current.getMonth() + direction * step, 1));
  };

  const yearPageStart = view.getFullYear() - (view.getFullYear() % 12);
  const headTitle =
    mode === "days"
      ? `${MONTHS[view.getMonth()]} ${view.getFullYear()}`
      : mode === "months"
        ? String(view.getFullYear())
        : `${yearPageStart} – ${yearPageStart + 11}`;

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = (days: number) => {
      if (mode !== "days") return;
      event.preventDefault();
      setKeyboardMove(true);
      const next = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + days);
      setCursor(next);
      setView(new Date(next.getFullYear(), next.getMonth(), 1));
    };
    switch (event.key) {
      case "ArrowLeft":
        move(-1);
        break;
      case "ArrowRight":
        move(1);
        break;
      case "ArrowUp":
        move(-7);
        break;
      case "ArrowDown":
        move(7);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
    }
  };

  const days = gridFor(view);
  const selectedIso = selected ? toIso(selected) : "";

  return (
    <div ref={rootRef} className={`ap-date${open ? " open" : ""}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="ap-select-trigger ap-date-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(event) => {
          if (!open && ["Enter", " ", "ArrowDown"].includes(event.key)) {
            event.preventDefault();
            openMenu();
          }
        }}
      >
        <span className={selected ? undefined : "ap-select-placeholder"}>{selected ? formatDisplay(value) : placeholder}</span>
        <CalendarDays aria-hidden="true" className="ap-select-chev" />
      </button>
      {open ? (
        <div role="dialog" aria-label="Choose date" className="ap-date-menu" onKeyDown={onMenuKeyDown}>
          <div className="ap-date-head">
            <button type="button" className="ap-date-nav" aria-label={mode === "days" ? "Previous month" : mode === "months" ? "Previous year" : "Previous years"} onClick={() => shiftView(-1)}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ap-date-title"
              aria-live="polite"
              aria-label={mode === "years" ? undefined : `Change to ${mode === "days" ? "month" : "year"} view`}
              disabled={mode === "years"}
              onClick={() => setMode(mode === "days" ? "months" : "years")}
            >
              {headTitle}
            </button>
            <button type="button" className="ap-date-nav" aria-label={mode === "days" ? "Next month" : mode === "months" ? "Next year" : "Next years"} onClick={() => shiftView(1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          {mode === "months" ? (
            <div className="ap-date-pick-grid">
              {MONTHS.map((name, index) => (
                <button
                  key={name}
                  type="button"
                  className={`ap-date-pick${index === view.getMonth() ? " is-current" : ""}`}
                  onClick={() => {
                    setView(new Date(view.getFullYear(), index, 1));
                    setMode("days");
                  }}
                >
                  {name.slice(0, 3)}
                </button>
              ))}
            </div>
          ) : null}
          {mode === "years" ? (
            <div className="ap-date-pick-grid">
              {Array.from({ length: 12 }, (_, i) => yearPageStart + i).map((year) => (
                <button
                  key={year}
                  type="button"
                  className={`ap-date-pick${year === view.getFullYear() ? " is-current" : ""}`}
                  onClick={() => {
                    setView(new Date(year, view.getMonth(), 1));
                    setMode("months");
                  }}
                >
                  {year}
                </button>
              ))}
            </div>
          ) : null}
          {mode === "days" ? (
          <div className="ap-date-grid" role="grid" aria-label={`${MONTHS[view.getMonth()]} ${view.getFullYear()}`}>
            {WEEKDAYS.map((day) => (
              <span key={day} className="ap-date-weekday" aria-hidden="true">
                {day}
              </span>
            ))}
            {days.map((date) => {
              const iso = toIso(date);
              const outside = date.getMonth() !== view.getMonth();
              const isSelected = iso === selectedIso;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  data-date={iso}
                  tabIndex={toIso(cursor) === iso ? 0 : -1}
                  aria-pressed={isSelected}
                  aria-label={`${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`}
                  className={[
                    "ap-date-day",
                    outside ? "is-outside" : "",
                    isToday ? "is-today" : "",
                    isSelected ? "is-selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => pick(date)}
                  onFocus={() => setCursor(date)}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
          ) : null}
          <div className="ap-date-foot">
            <button type="button" className="ap-link-btn" onClick={() => { onChange(""); close(true); }}>
              Clear
            </button>
            <button type="button" className="ap-link-btn" onClick={() => pick(new Date())}>
              Today
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
