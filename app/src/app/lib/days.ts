// calendar days as whole numbers since 1970-01-01, which avoids timezone and daylight saving shifts
const MS_PER_DAY = 86_400_000;

export const toDay = (date: Date) => Math.floor(date.getTime() / MS_PER_DAY);

export const fromDay = (day: number) => new Date(day * MS_PER_DAY);

export const toIsoDay = (day: number) => fromDay(day).toISOString().slice(0, 10);

// the user's local date, not the UTC one
export const getToday = () => {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_PER_DAY;
};

// 1970-01-01 was a Thursday
export const startOfWeek = (day: number) => day - ((((day + 3) % 7) + 7) % 7);

export const formatDay = (day: number, options: Intl.DateTimeFormatOptions) =>
    fromDay(day).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

export type DayRange = { start: number; end: number };
export type DragMode = "move" | "start" | "end";

export const dragRange = ({ start, end }: DayRange, mode: DragMode, delta: number): DayRange => {
    if (mode === "start") return { start: Math.min(start + delta, end), end };
    if (mode === "end") return { start, end: Math.max(end + delta, start) };
    return { start: start + delta, end: end + delta };
};
