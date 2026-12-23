import { describe, expect, it } from "vitest";

import { placeLabel } from "./placeLabel";

const place = (barStart: number, barEnd: number, labelWidth = 150) =>
    placeLabel({ labelWidth, rowWidth: 1000, barStart, barEnd, now: 200 });

describe("placeLabel", () => {
    it("doesn't expand a label that already fits", () => {
        expect(place(300, 600)).toEqual({ start: 300, width: 300, expandedStart: 300, expandedWidth: 300 });
    });

    it("keeps a short bar's label inside it and expands to the full text", () => {
        expect(place(300, 350)).toEqual({ start: 300, width: 50, expandedStart: 300, expandedWidth: 150 });
    });

    it("starts running tasks at the needle, unless only the elapsed part has room", () => {
        expect(place(0, 400)).toMatchObject({ start: 200, width: 200 });
        expect(place(80, 230)).toMatchObject({ start: 80, width: 120 });
    });

    it("uses the whole bar for ended tasks", () => {
        expect(place(50, 120)).toMatchObject({ start: 50, width: 70 });
    });

    it("expands to the left at the right edge, and never past the row", () => {
        expect(place(930, 980)).toMatchObject({ start: 930, expandedStart: 850, expandedWidth: 150 });
        expect(place(930, 980, 1200)).toMatchObject({ expandedStart: 0, expandedWidth: 1000 });
    });
});
