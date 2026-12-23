import Link from "next/link";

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

    // labels of started tasks line up on the needle, late starters get theirs before the bar to stay on screen
    const isUpcoming = task.start > today;
    const isLabelBefore = isUpcoming && left > 60;
    const labelStyle = isLabelBefore
        ? { right: `${100 - left}%`, maxWidth: `${left - now}%` }
        : { left: `${isUpcoming ? left : now}%`, maxWidth: `${100 - (isUpcoming ? left : now)}%` };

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
            <span className="absolute inset-y-0 z-20 flex items-center gap-2.5 px-4 whitespace-nowrap" style={labelStyle}>
                <span className="truncate font-bold group-hover:underline" title={task.name}>
                    {task.name}
                </span>
                <span className="text-plate-muted min-w-0 truncate text-sm">
                    {task.source}, {getTiming(task, today)}
                </span>
            </span>
        </>
    );

    return (
        <li>
            {task.href ? (
                <Link
                    href={task.href}
                    className="group focus-visible:outline-signal relative block h-10 outline-offset-[-2px] focus-visible:outline-2"
                >
                    {content}
                </Link>
            ) : (
                <div className="relative h-10">{content}</div>
            )}
        </li>
    );
};

export default TaskTrace;
