type LabelPlacementInput = {
    labelWidth: number;
    rowWidth: number;
    barStart: number;
    barEnd: number;
    now: number;
};

// start and width keep the label inside its bar, the expanded ones show all of its text
export type LabelPlacement = { start: number; width: number; expandedStart: number; expandedWidth: number };

// all values in px, the needle at now splits a running task's bar in two
export const placeLabel = ({ labelWidth, rowWidth, barStart, barEnd, now }: LabelPlacementInput): LabelPlacement => {
    const elapsed = { start: barStart, width: Math.min(barEnd, now) - barStart };
    const remainingStart = Math.max(barStart, now);
    const remaining = { start: remainingStart, width: barEnd - remainingStart };

    const { start, width } = remaining.width >= labelWidth || remaining.width >= elapsed.width ? remaining : elapsed;
    const expandedWidth = Math.min(Math.max(labelWidth, width), rowWidth);

    return { start, width, expandedStart: Math.min(start, rowWidth - expandedWidth), expandedWidth };
};
