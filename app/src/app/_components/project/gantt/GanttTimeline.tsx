import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from "react";
import { startOfWeek, toDay, type DayRange } from "~/app/lib/days";
import GanttBar from "./GanttBar";
import type { GanttTask } from "./GanttChart";
import GanttHeader from "./GanttHeader";

const MAX_AVATARS = 3;
// days kept visible to the left of a day when jumping to it
const JUMP_OFFSET_DAYS = 3;
// empty space (px) around the tasks, wide enough that every zoom level scrolls even on a 4K screen
const PADDING_BEFORE_PX = 1120;
const PADDING_AFTER_PX = 4400;

export type GanttTimelineHandle = { scrollToDay: (day: number, behavior?: ScrollBehavior) => void };

type GanttTimelineProps = {
    ref: Ref<GanttTimelineHandle>;
    tasks: GanttTask[];
    // days covered by every task, including ones without a row
    bounds: DayRange | null;
    isLoading: boolean;
    today: number;
    dayWidth: number;
    canManage: (task: GanttTask) => boolean;
    // must keep the same identity between renders
    onVisibleChange: (range: DayRange) => void;
    onOpen: (task: GanttTask) => void;
    onReschedule: (task: GanttTask, range: DayRange) => Promise<void>;
};

const GanttTimeline = ({
    ref,
    tasks,
    bounds,
    isLoading,
    today,
    dayWidth,
    canManage,
    onVisibleChange,
    onOpen,
    onReschedule,
}: GanttTimelineProps) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    // tracked separately, since the browser clamps el.scrollLeft as soon as zooming out narrows the chart
    const scrollLeftRef = useRef(0);
    const lastViewRef = useRef<{ rangeStart: number; dayWidth: number } | null>(null);

    const { rangeStart, totalDays } = useMemo(() => {
        let first = Math.min(today, bounds?.start ?? today);
        let last = Math.max(today, bounds?.end ?? today);
        for (const task of tasks) {
            first = Math.min(first, toDay(task.startDate));
            last = Math.max(last, toDay(task.endDate));
        }
        // starts on a Monday so the weekly background pattern lines up
        const start = startOfWeek(first - Math.ceil(PADDING_BEFORE_PX / dayWidth));
        return { rangeStart: start, totalDays: startOfWeek(last + Math.ceil(PADDING_AFTER_PX / dayWidth)) - start };
    }, [tasks, bounds, today, dayWidth]);

    // starts at today, then keeps the same date in view when the zoom or range changes
    useLayoutEffect(() => {
        const el = scrollRef.current;
        if (!el) return;

        const last = lastViewRef.current;
        const leftDay = last ? last.rangeStart + scrollLeftRef.current / last.dayWidth : today - JUMP_OFFSET_DAYS;
        if (last?.rangeStart !== rangeStart || last.dayWidth !== dayWidth) {
            el.scrollLeft = (leftDay - rangeStart) * dayWidth;
            scrollLeftRef.current = el.scrollLeft;
        }
        lastViewRef.current = { rangeStart, dayWidth };
    }, [rangeStart, dayWidth, today]);

    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;

        const report = () => {
            const start = rangeStart + Math.floor(el.scrollLeft / dayWidth);
            onVisibleChange({ start, end: start + Math.ceil(el.clientWidth / dayWidth) });
        };
        report();

        const observer = new ResizeObserver(report);
        observer.observe(el);
        el.addEventListener("scroll", report, { passive: true });
        return () => {
            observer.disconnect();
            el.removeEventListener("scroll", report);
        };
    }, [rangeStart, dayWidth, onVisibleChange]);

    useImperativeHandle(ref, () => ({
        scrollToDay: (day, behavior) =>
            scrollRef.current?.scrollTo({ left: (day - JUMP_OFFSET_DAYS - rangeStart) * dayWidth, behavior }),
    }), [rangeStart, dayWidth]);

    const weekWidth = 7 * dayWidth;
    const lineWidth = dayWidth >= 24 ? dayWidth : weekWidth;

    return (
        <div
            ref={scrollRef}
            data-gantt-scroll
            onScroll={(e) => {
                scrollLeftRef.current = e.currentTarget.scrollLeft;
            }}
            className="bg-primary-main min-h-0 flex-1 overflow-auto rounded-md border"
        >
            <div className="relative isolate flex min-h-full flex-col" style={{ width: `calc(15rem + ${totalDays * dayWidth}px)` }}>
                <div
                    aria-hidden="true"
                    className="absolute top-14 right-0 bottom-0 left-60 -z-10"
                    style={{
                        backgroundImage: `linear-gradient(to right, var(--color-primary-tertiary) 1px, transparent 1px), linear-gradient(to right, transparent ${5 * dayWidth}px, hsl(220 8% 88% / 0.4) ${5 * dayWidth}px)`,
                        backgroundSize: `${lineWidth}px 100%, ${weekWidth}px 100%`,
                    }}
                >
                    <div
                        className="bg-accent-main absolute inset-y-0 w-0.5"
                        style={{ left: (today - rangeStart + 0.5) * dayWidth }}
                    />
                </div>

                <div className="bg-primary-secondary sticky top-0 z-20 flex border-b">
                    <div className="bg-primary-secondary sticky left-0 z-10 flex w-60 shrink-0 items-end border-r p-2">
                        Task
                    </div>
                    <GanttHeader
                        scrollRef={scrollRef}
                        rangeStart={rangeStart}
                        totalDays={totalDays}
                        dayWidth={dayWidth}
                        today={today}
                    />
                </div>

                {tasks.map((task) => (
                    <div key={task.id} className="flex h-12 shrink-0 border-b">
                        <button
                            type="button"
                            onClick={() => onOpen(task)}
                            className="bg-primary-secondary hover:bg-primary-tertiary sticky left-0 z-10 flex w-60 shrink-0 items-center gap-2 border-r px-2 text-left"
                        >
                            <span
                                className="h-3 w-3 shrink-0 rounded-full"
                                style={{ backgroundColor: task.color }}
                            />
                            <span className="mr-auto truncate">{task.name}</span>
                            <span className="flex shrink-0 items-center -space-x-2">
                                {task.assignees.slice(0, MAX_AVATARS).map((user) => (
                                    <img
                                        key={user.id}
                                        src={user.image ?? "/images/user.png"}
                                        alt={user.name}
                                        title={user.name}
                                        className="bg-primary-main h-6 w-6 rounded-full border object-cover"
                                    />
                                ))}
                                {task.assignees.length > MAX_AVATARS && (
                                    <span className="text-text-muted pl-3 text-xs">
                                        +{task.assignees.length - MAX_AVATARS}
                                    </span>
                                )}
                            </span>
                        </button>

                        <div className="relative flex-1">
                            <GanttBar
                                task={task}
                                rangeStart={rangeStart}
                                dayWidth={dayWidth}
                                canManage={canManage(task)}
                                onOpen={() => onOpen(task)}
                                onReschedule={(range) => onReschedule(task, range)}
                            />
                        </div>
                    </div>
                ))}

                <div className="flex flex-1">
                    <div className="bg-primary-secondary sticky left-0 z-10 w-60 shrink-0 border-r" />
                    {tasks.length === 0 && !isLoading && (
                        <p className="text-text-muted sticky left-60 self-start p-4">
                            {bounds ? "No tasks around these dates." : "No tasks yet. Add one to start the chart."}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default GanttTimeline;
