import { describe, expect, it } from "vitest";

import { dragRange, startOfWeek, toDay, toIsoDay } from "./days";

const day = (iso: string) => toDay(new Date(iso));

describe("days", () => {
    it("round-trips dates, including across a clock change", () => {
        for (const iso of ["1969-12-31", "2026-03-29", "2028-02-29"]) expect(toIsoDay(day(iso))).toBe(iso);
        expect(day("2026-03-30") - day("2026-03-28")).toBe(2);
    });

    it.each([
        ["2026-01-05", "2026-01-05"],
        ["2026-01-11", "2026-01-05"],
        ["1969-12-28", "1969-12-22"],
    ])("starts the week of %s on Monday %s", (iso, monday) => {
        expect(toIsoDay(startOfWeek(day(iso)))).toBe(monday);
    });
});

describe("dragRange", () => {
    const range = { start: 10, end: 14 };

    it("keeps the length when moving", () => {
        expect(dragRange(range, "move", -3)).toEqual({ start: 7, end: 11 });
    });

    it("changes one end when resizing, down to a single day", () => {
        expect(dragRange(range, "start", 2)).toEqual({ start: 12, end: 14 });
        expect(dragRange(range, "start", 9)).toEqual({ start: 14, end: 14 });
        expect(dragRange(range, "end", 2)).toEqual({ start: 10, end: 16 });
        expect(dragRange(range, "end", -9)).toEqual({ start: 10, end: 10 });
    });
});
