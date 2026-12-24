import { useEffect, useState, type RefObject } from "react";
import { formatDay, fromDay, startOfWeek, toDay } from "~/app/lib/days";

// the visible window moves in steps of this many days, so most scroll events don't re-render
const STEP_DAYS = 28;

type GanttHeaderProps = {
    scrollRef: RefObject<HTMLDivElement | null>;
    rangeStart: number;
    totalDays: number;
    dayWidth: number;
    today: number;
};

// only renders labels near the visible area, since one far-off task can make the chart decades wide
const GanttHeader = ({ scrollRef, rangeStart, totalDays, dayWidth, today }: GanttHeaderProps) => {
    const [firstStep, setFirstStep] = useState(0);
    const [stepCount, setStepCount] = useState(1);

    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;

        const stepWidth = STEP_DAYS * dayWidth;
        const update = () => {
            setFirstStep(Math.floor(el.scrollLeft / stepWidth));
            setStepCount(Math.ceil(el.clientWidth / stepWidth) + 1);
        };
        update();

        const observer = new ResizeObserver(update);
        observer.observe(el);
        el.addEventListener("scroll", update, { passive: true });
        return () => {
            observer.disconnect();
            el.removeEventListener("scroll", update);
        };
    }, [scrollRef, dayWidth, rangeStart]);

    const rangeEnd = rangeStart + totalDays;
    const from = Math.max(rangeStart, rangeStart + (firstStep - 1) * STEP_DAYS);
    const to = Math.min(rangeEnd, rangeStart + (firstStep + stepCount + 1) * STEP_DAYS);

    const months: { start: number; end: number }[] = [];
    for (let day = from; day < to; ) {
        const date = fromDay(day);
        const monthStart = toDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)));
        const nextMonth = toDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)));
        months.push({ start: Math.max(monthStart, rangeStart), end: Math.min(nextMonth, rangeEnd) });
        day = nextMonth;
    }

    const tickDays = dayWidth >= 24 ? 1 : 7;
    const ticks: number[] = [];
    for (let day = startOfWeek(from); day < to; day += tickDays) ticks.push(day);

    return (
        <div className="relative h-14 flex-1">
            {months.map(({ start, end }) => (
                <div
                    key={start}
                    className="absolute top-0 h-7 overflow-clip border-l border-neutral-300"
                    style={{ left: (start - rangeStart) * dayWidth, width: (end - start) * dayWidth }}
                >
                    <span className="sticky left-60 inline-block max-w-full truncate px-2 align-top text-sm leading-7 font-bold font-stretch-125%">
                        {formatDay(start, { month: "long", year: "numeric" })}
                    </span>
                </div>
            ))}

            {ticks.map((day) => (
                <span
                    key={day}
                    className={`absolute bottom-0 h-7 text-center text-xs leading-7 ${
                        day === today ? "text-text-accent font-semibold" : "text-text-muted"
                    }`}
                    style={{ left: (day - rangeStart) * dayWidth, width: tickDays * dayWidth }}
                >
                    {fromDay(day).getUTCDate()}
                </span>
            ))}
        </div>
    );
};

export default GanttHeader;
