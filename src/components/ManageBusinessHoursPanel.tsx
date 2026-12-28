"use client";

import { useState } from "react";
import {
  EMPTY_BUSINESS_HOURS,
  WEEKDAY_KEYS,
  WEEKDAY_LABELS,
  emptyWeeklySchedule,
  type CompanyBusinessHours,
  type DayHours,
  type WeeklySchedule,
} from "@/lib/business-hours";

type Props = {
  token: string;
  initialHours: CompanyBusinessHours;
};

const TIME_OPTIONS: string[] = (() => {
  const out: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) {
      out.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return out;
})();

function formatOptionLabel(hhmm: string): string {
  const [hs, ms] = hhmm.split(":");
  const h = Number(hs);
  const m = Number(ms);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function dayFromState(
  closed: boolean,
  open: string,
  close: string,
): DayHours {
  if (closed) return { closed: true };
  return { closed: false, open, close };
}

export function ManageBusinessHoursPanel({ token, initialHours }: Props) {
  const seed = initialHours ?? EMPTY_BUSINESS_HOURS;
  const initialSchedule = seed.schedule ?? emptyWeeklySchedule();
  const [enabled, setEnabled] = useState(Boolean(seed.schedule));
  const [emergency24_7, setEmergency24_7] = useState(
    Boolean(seed.emergency24_7),
  );
  const [days, setDays] = useState<
    Record<string, { closed: boolean; open: string; close: string }>
  >(() => {
    const out: Record<
      string,
      { closed: boolean; open: string; close: string }
    > = {};
    for (const key of WEEKDAY_KEYS) {
      const d = initialSchedule[key];
      out[key] = d.closed
        ? { closed: true, open: "09:00", close: "17:00" }
        : { closed: false, open: d.open, close: d.close };
    }
    return out;
  });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const setDay = (
    key: string,
    patch: Partial<{ closed: boolean; open: string; close: string }>,
  ) => {
    setDays((prev) => ({
      ...prev,
      [key]: { ...prev[key]!, ...patch },
    }));
  };

  const applyWeekdays = () => {
    const mon = days.mon!;
    setDays((prev) => {
      const next = { ...prev };
      for (const key of ["tue", "wed", "thu", "fri"] as const) {
        next[key] = { ...mon };
      }
      return next;
    });
  };

  const save = async () => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      let schedule: WeeklySchedule | null = null;
      if (enabled) {
        schedule = {} as WeeklySchedule;
        for (const key of WEEKDAY_KEYS) {
          const d = days[key]!;
          schedule[key] = dayFromState(d.closed, d.open, d.close);
        }
      }

      const res = await fetch(`/api/manage/${token}/hours/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schedule,
          emergency24_7: emergency24_7,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        hours?: CompanyBusinessHours;
      };
      if (!res.ok) {
        setError(data?.error || "Unable to save business hours");
        return;
      }
      if (data.hours) {
        setEnabled(Boolean(data.hours.schedule));
        setEmergency24_7(Boolean(data.hours.emergency24_7));
        if (data.hours.schedule) {
          const next: typeof days = {};
          for (const key of WEEKDAY_KEYS) {
            const d = data.hours.schedule[key];
            next[key] = d.closed
              ? { closed: true, open: "09:00", close: "17:00" }
              : { closed: false, open: d.open, close: d.close };
          }
          setDays(next);
        }
      }
      setNote(data.message || "Saved.");
    } catch {
      setError("Unable to save business hours");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      id="business-hours"
      className="mt-5 scroll-mt-24 rounded-[12px] border border-border bg-bg px-4 py-4"
    >
      <div className="text-[13px] font-extrabold uppercase tracking-[0.6px] text-navy">
        Business hours &amp; Open now
      </div>
      <p className="mt-1.5 mb-4 text-[13.5px] leading-[1.5] text-muted">
        Set your weekly hours so homeowners see an honest Open now / Closes at /
        Opens at status (Michigan time). Leave this off if you are unsure —
        we will not guess or show Closed without data. Saves live (no admin
        review).
      </p>

      <label className="flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={enabled}
          disabled={busy}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        <span>Publish structured weekly hours</span>
      </label>

      {enabled ? (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-outline !px-2.5 !py-1.5 !text-[12px]"
              disabled={busy}
              onClick={applyWeekdays}
            >
              Copy Monday → Fri
            </button>
          </div>
          <div className="grid gap-2">
            {WEEKDAY_KEYS.map((key) => {
              const d = days[key]!;
              return (
                <div
                  key={key}
                  className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[7rem_auto_1fr]"
                >
                  <div className="text-[13px] font-bold text-navy">
                    {WEEKDAY_LABELS[key]}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted">
                    <input
                      type="checkbox"
                      checked={d.closed}
                      disabled={busy}
                      onChange={(e) =>
                        setDay(key, { closed: e.target.checked })
                      }
                    />
                    Closed
                  </label>
                  {!d.closed ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="field-input !w-auto !py-1.5 !text-[13px]"
                        value={d.open}
                        disabled={busy}
                        onChange={(e) => setDay(key, { open: e.target.value })}
                        aria-label={`${WEEKDAY_LABELS[key]} opens`}
                      >
                        {TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {formatOptionLabel(t)}
                          </option>
                        ))}
                      </select>
                      <span className="text-[12px] text-faint">to</span>
                      <select
                        className="field-input !w-auto !py-1.5 !text-[13px]"
                        value={d.close}
                        disabled={busy}
                        onChange={(e) =>
                          setDay(key, { close: e.target.value })
                        }
                        aria-label={`${WEEKDAY_LABELS[key]} closes`}
                      >
                        {TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {formatOptionLabel(t)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="text-[12.5px] text-faint">—</span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mb-0 text-[12px] text-faint">
            Overnight windows are supported (e.g. 10:00 PM → 2:00 AM).
          </p>
        </div>
      ) : null}

      <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13.5px] text-navy">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={emergency24_7}
          disabled={busy}
          onChange={(e) => setEmergency24_7(e.target.checked)}
        />
        <span>24/7 emergency service</span>
      </label>
      <p className="mt-1 mb-0 text-[12.5px] text-muted">
        Shows a 24/7 emergency badge on your listing and city lists. Separate
        from weekly shop hours.
      </p>

      <div className="mt-4">
        <button
          type="button"
          className="btn-outline !px-3 !py-2 !text-[13px]"
          disabled={busy}
          onClick={() => void save()}
        >
          {busy ? "Saving…" : "Save hours"}
        </button>
      </div>
      {note ? (
        <p className="mt-3 mb-0 text-[12.5px] font-semibold text-success">
          {note}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 mb-0 text-[12.5px] font-semibold text-[#B42318]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
