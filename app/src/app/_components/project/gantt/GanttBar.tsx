import type { KeyboardEvent, PointerEvent } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import { dragRange, formatDay, toDay, type DayRange, type DragMode } from "~/app/lib/days";
import type { GanttTask } from "./GanttChart";

// movement (px) below this still counts as a click
const CLICK_TOLERANCE_PX = 4;

type GanttBarProps = {
    task: GanttTask;
    rangeStart: number;
    dayWidth: number;
    canManage: boolean;
    onOpen: () => void;
    onReschedule: (range: DayRange) => Promise<void>;
};

const getTextColor = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1f2937" : "#ffffff";
};

const formatDate = (day: number) => formatDay(day, { day: "numeric", month: "short", year: "numeric" });

const GanttBar = ({ task, rangeStart, dayWidth, canManage, onOpen, onReschedule }: GanttBarProps) => {
    const saved = { start: toDay(task.startDate), end: toDay(task.endDate) };

    const [preview, setPreview] = useState<DayRange | null>(null);
    const dragRef = useRef<{ mode: DragMode; x: number; from: DayRange; to: DayRange } | null>(null);
    const wasDraggedRef = useRef(false);

    // a dropped bar keeps its preview until the new dates arrive, so it doesn't flash back to the old ones
    useLayoutEffect(() => {
        if (!dragRef.current) setPreview(null);
    }, [saved.start, saved.end]);

    const { start, end } = preview ?? saved;
    const width = (end - start + 1) * dayWidth;
    const handleWidth = Math.min(8, width / 4);
    const dates = `${formatDate(start)} – ${formatDate(end)}`;

    const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
        wasDraggedRef.current = false;
        if (!canManage || e.button !== 0) return;

        const mode = (e.target as HTMLElement).dataset.mode as DragMode | undefined;
        // the last drag may still be on its way into the cache, so start from what's on screen
        const from = preview ?? saved;
        dragRef.current = { mode: mode ?? "move", x: e.clientX, from, to: from };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: PointerEvent) => {
        const drag = dragRef.current;
        if (!drag) return;

        const distance = e.clientX - drag.x;
        if (Math.abs(distance) >= CLICK_TOLERANCE_PX) wasDraggedRef.current = true;
        if (wasDraggedRef.current) {
            drag.to = dragRange(drag.from, drag.mode, Math.round(distance / dayWidth));
            setPreview(drag.to);
        }
    };

    const handlePointerUp = () => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (!drag) return;

        const { from, to } = drag;
        if (to.start !== from.start || to.end !== from.end) void onReschedule(to);
    };

    const cancelDrag = () => {
        dragRef.current = null;
        setPreview(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && dragRef.current) cancelDrag();
    };

    const handleClick = () => {
        if (!wasDraggedRef.current) onOpen();
        wasDraggedRef.current = false;
    };

    return (
        <button
            type="button"
            title={`${task.name}\n${dates}`}
            aria-label={`${task.name}, ${dates}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={cancelDrag}
            onKeyDown={handleKeyDown}
            onClick={handleClick}
            className={`focus-visible:outline-accent-main absolute top-2 h-8 overflow-clip rounded-md text-left text-sm shadow-sm select-none focus-visible:outline-2 focus-visible:outline-offset-2 ${
                canManage ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer"
            } ${preview ? "opacity-80 shadow-lg" : "hover:brightness-95"}`}
            style={{
                left: (start - rangeStart) * dayWidth,
                width,
                backgroundColor: task.color,
                color: getTextColor(task.color),
            }}
        >
            {/* sticky so the name stays readable when the bar's start is scrolled out of view */}
            {width >= 40 && (
                <span className="pointer-events-none sticky left-60 inline-block max-w-full truncate px-3 align-top leading-8">
                    {task.name}
                </span>
            )}

            {canManage && (
                <>
                    <span
                        data-mode="start"
                        className="absolute inset-y-0 left-0 cursor-ew-resize hover:bg-black/20"
                        style={{ width: handleWidth }}
                    />
                    <span
                        data-mode="end"
                        className="absolute inset-y-0 right-0 cursor-ew-resize hover:bg-black/20"
                        style={{ width: handleWidth }}
                    />
                </>
            )}
        </button>
    );
};

export default GanttBar;
