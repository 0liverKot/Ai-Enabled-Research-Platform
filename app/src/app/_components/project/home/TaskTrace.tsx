import Link from "next/link";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { placeLabel, type LabelPlacement } from "./placeLabel";

export type TraceTask = {
    id: string;
    name: string;
    start: number;
    end: number;
    source: string;
    href?: string;
};

type TaskTraceProps = {
    task: TraceTask;
    today: number;
    firstDay: number;
    daysShown: number;
};

// matches px-2 on the label, plus a pixel for rounding
const LABEL_PADDING_PX = 17;

const relativeDays = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

const getTiming = ({ start, end }: TraceTask, today: number) => {
    if (start > today) return `starts ${relativeDays.format(start - today, "day")}`;
    return `${end < today ? "ended" : "ends"} ${relativeDays.format(end - today, "day")}`;
};

const TaskTrace = ({ task, today, firstDay, daysShown }: TaskTraceProps) => {
    const toPercent = (day: number) => Math.min(Math.max(((day - firstDay) / daysShown) * 100, 0), 100);

    const left = toPercent(task.start);
    const right = toPercent(task.end + 1);
    const now = toPercent(today + 0.5);
    const elapsed = Math.min(Math.max(((now - left) / (right - left)) * 100, 0), 100);

    const details = `${task.source}, ${getTiming(task, today)}`;

    const rowRef = useRef<HTMLLIElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);
    const [placement, setPlacement] = useState<LabelPlacement | null>(null);

    useLayoutEffect(() => {
        const row = rowRef.current;
        const text = textRef.current;
        if (!row || !text) return;

        const update = () => {
            const rowWidth = row.clientWidth;
            setPlacement(
                placeLabel({
                    // an inline element's width covers all of its text, even while the label around it truncates
                    labelWidth: Math.ceil(text.getBoundingClientRect().width) + LABEL_PADDING_PX,
                    rowWidth,
                    barStart: (left / 100) * rowWidth,
                    barEnd: (right / 100) * rowWidth,
                    now: (now / 100) * rowWidth,
                }),
            );
        };
        update();
        void document.fonts.ready.then(update);

        const observer = new ResizeObserver(update);
        observer.observe(row);
        return () => observer.disconnect();
    }, [left, right, now, task.name, details]);

    const isTruncated = placement !== null && placement.expandedWidth > placement.width;
    const labelStyle = placement
        ? ({
              "--start": `${placement.start}px`,
              "--width": `${placement.width}px`,
              "--expanded-start": `${placement.expandedStart}px`,
              "--expanded-width": `${placement.expandedWidth}px`,
          } as CSSProperties)
        : { visibility: "hidden" as const };

    const content = (
        <>
            <span
                aria-hidden="true"
                className="motion-safe:animate-trace absolute inset-y-1"
                style={{
                    left: `${left}%`,
                    width: `${right - left}%`,
                    background: `linear-gradient(to right, var(--color-plate-elapsed) ${elapsed}%, var(--color-plate-bar) ${elapsed}%)`,
                }}
            />
            <span
                className={`absolute inset-y-1 left-(--start) z-20 w-(--width) truncate px-2 leading-8 ${
                    isTruncated
                        ? "group-hover:bg-plate-bar group-focus-visible:bg-plate-bar group-hover:left-(--expanded-start) group-hover:w-(--expanded-width) group-focus-visible:left-(--expanded-start) group-focus-visible:w-(--expanded-width) motion-safe:transition-[left,width,background-color] motion-safe:duration-200"
                        : ""
                }`}
                style={labelStyle}
            >
                <span ref={textRef}>
                    <span className="font-bold group-hover:underline">{task.name}</span>
                    <span className="text-plate-muted ml-2.5 text-sm">{details}</span>
                </span>
            </span>
        </>
    );

    return (
        <li ref={rowRef}>
            {task.href ? (
                <Link
                    href={task.href}
                    className="group focus-visible:outline-signal relative block h-10 outline-offset-[-2px] focus-visible:outline-2"
                >
                    {content}
                </Link>
            ) : (
                <div className="group relative h-10">{content}</div>
            )}
        </li>
    );
};

export default TaskTrace;
