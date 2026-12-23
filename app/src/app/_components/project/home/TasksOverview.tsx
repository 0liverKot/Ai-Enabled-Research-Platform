"use client";

import { useEffect, useState } from "react";
import { formatDay, fromDay, getToday, toDay, toIsoDay } from "~/app/lib/days";
import { api } from "~/trpc/react";
import { useMyGroups } from "../groups/useMyGroups";
import TaskTrace, { type TraceTask } from "./TaskTrace";

type TasksOverviewProps = {
    className?: string;
    currentUserId: string;
};

type Scope = "mine" | "everyone";

const SCOPES: { id: Scope; label: string }[] = [
    { id: "mine", label: "My tasks" },
    { id: "everyone", label: "Everyone's" },
];

const DAYS_BEFORE = 4;
const DAYS_SHOWN = 21;
const MAX_COLLAPSED = 6;

// running tasks by nearest end, then upcoming by nearest start, then ended
const compareTasks = (today: number) => (a: TraceTask, b: TraceTask) => {
    const rank = (task: TraceTask) => (task.end < today ? 2 : task.start > today ? 1 : 0);
    return rank(a) - rank(b) || (rank(a) === 1 ? a.start - b.start : a.end - b.end) || a.name.localeCompare(b.name);
};

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

const TasksOverview = ({ className, currentUserId }: TasksOverviewProps) => {
    // the server can't know the user's local date, so the chart is dated after mounting
    const [today, setToday] = useState<number | null>(null);
    const [scope, setScope] = useState<Scope>("mine");
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        const update = () => setToday(getToday());
        update();
        // keeps "today" correct in a tab left open overnight
        window.addEventListener("focus", update);
        return () => window.removeEventListener("focus", update);
    }, []);

    const { groups, isPending: groupsPending, isError: groupsError } = useMyGroups();
    const charts = [{ id: null, name: "Personal" }, ...groups];
    const firstDay = (today ?? 0) - DAYS_BEFORE;
    const range = { from: toIsoDay(firstDay), to: toIsoDay(firstDay + DAYS_SHOWN - 1) };

    const queries = api.useQueries((t) =>
        charts.map((chart) => t.gantt.list({ groupId: chart.id, ...range }, { enabled: today !== null })),
    );

    const allTasks = queries.flatMap((query, index) =>
        (query.data ?? []).map((task) => ({
            id: task.id,
            name: task.name,
            start: toDay(task.startDate),
            end: toDay(task.endDate),
            source: charts[index]!.name,
            href: task.groupId === null ? undefined : `/project/chat/${task.groupId}/gantt`,
            isMine: task.groupId === null || task.assignees.some((assignee) => assignee.id === currentUserId),
        })),
    );
    const tasks = allTasks
        .filter((task) => scope === "everyone" || task.isMine)
        .sort(compareTasks(today ?? 0));
    const visibleTasks = showAll ? tasks : tasks.slice(0, MAX_COLLAPSED);

    const isPending = today === null || groupsPending || queries.some((query) => query.isPending);
    const isError = groupsError || queries.some((query) => query.isError);

    const runningCount = tasks.filter((task) => today !== null && task.start <= today && task.end >= today).length;
    const upcomingCount = tasks.filter((task) => today !== null && task.start > today).length;
    const nowLeft = `${((DAYS_BEFORE + 0.5) / DAYS_SHOWN) * 100}%`;

    return (
        <section
            aria-labelledby="tasks-heading"
            className={`${className ?? ""} bg-plate text-text-inverted relative overflow-hidden`}
        >
            <div className="flex h-36 items-start justify-end px-6 pt-5">
                {today !== null && (
                    <h1
                        aria-label={formatDay(today, { weekday: "long", day: "numeric", month: "long" })}
                        className="absolute top-3 flex items-center gap-4 pl-4"
                        style={{ left: nowLeft }}
                    >
                        <span aria-hidden="true" className="text-signal text-[8rem] leading-32 font-extrabold tracking-tighter font-stretch-125%">
                            {formatDay(today, { day: "numeric" })}
                        </span>
                        <span aria-hidden="true" className="text-2xl leading-7 font-bold font-stretch-125%">
                            {formatDay(today, { weekday: "long" })}
                            <br />
                            {formatDay(today, { month: "long" })}
                        </span>
                    </h1>
                )}

                <div className="flex flex-col items-end gap-2">
                    <h2 id="tasks-heading" className="sr-only">
                        Tasks
                    </h2>
                    {groups.length > 0 && (
                        <div role="group" aria-label="Tasks to show" className="border-plate-line flex border">
                            {SCOPES.map(({ id, label }) => (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={scope === id}
                                    onClick={() => setScope(id)}
                                    className={`focus-visible:outline-signal h-8 px-3 text-sm font-semibold transition-colors focus-visible:outline-2 ${
                                        scope === id ? "bg-text-inverted text-ink" : "text-plate-muted hover:bg-plate-elapsed"
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                    <p className="text-plate-muted text-sm" aria-live="polite">
                        {!isPending && !isError && tasks.length > 0 && `${runningCount} in progress, ${upcomingCount} coming up`}
                    </p>
                </div>
            </div>

            <div aria-hidden="true" className="relative h-11">
                {today !== null &&
                    Array.from({ length: DAYS_SHOWN }, (_, index) => {
                        const day = firstDay + index;
                        const isMonday = fromDay(day).getUTCDay() === 1;
                        const isFirstOfMonth = formatDay(day, { day: "numeric" }) === "1";
                        return (
                            <span
                                key={day}
                                className={`absolute inset-y-0 flex justify-center text-sm tabular-nums ${
                                    isMonday ? "font-bold" : "text-plate-muted"
                                }`}
                                style={{ left: `${(index / DAYS_SHOWN) * 100}%`, width: `${100 / DAYS_SHOWN}%` }}
                            >
                                {/* today's number is the large one above */}
                                {day !== today &&
                                    formatDay(day, { day: "numeric", month: isFirstOfMonth ? "short" : undefined })}
                            </span>
                        );
                    })}
                <span
                    className="ruler-x text-plate-line absolute inset-x-0 bottom-0 h-2"
                    style={{ "--ruler-step": `calc(100% / ${DAYS_SHOWN * 4})` } as React.CSSProperties}
                />
                <span
                    className="ruler-x text-plate-muted absolute inset-x-0 bottom-0 h-4"
                    style={{ "--ruler-step": `calc(100% / ${DAYS_SHOWN})` } as React.CSSProperties}
                />
            </div>

            <div className="border-plate-muted relative min-h-40 border-t py-3">
                {visibleTasks.length > 0 && today !== null && (
                    <ul>
                        {visibleTasks.map((task) => (
                            <TaskTrace key={task.id} task={task} today={today} firstDay={firstDay} daysShown={DAYS_SHOWN} />
                        ))}
                    </ul>
                )}

                {tasks.length === 0 && (
                    <div className="relative z-20 py-6 pr-6 pl-4" style={{ marginLeft: nowLeft }}>
                        {isPending && !isError && <p className="text-plate-muted">Loading tasks</p>}
                        {!isPending && !isError && (
                            <>
                                <p className="text-lg font-bold">Nothing on the chart right now</p>
                                <p className="text-plate-muted mt-1 max-w-[56ch] text-sm">
                                    {groups.length > 0
                                        ? "Tasks assigned to you in a group's gantt chart appear here from the days around today."
                                        : "Once you're in a group, the tasks assigned to you will run across this chart."}
                                </p>
                            </>
                        )}
                    </div>
                )}
                {isError && (
                    <p className="relative z-20 py-2 pl-4" style={{ marginLeft: nowLeft }}>
                        {"Some tasks couldn't be loaded. Reload the page to try again."}
                    </p>
                )}
                {tasks.length > MAX_COLLAPSED && (
                    <button
                        type="button"
                        aria-expanded={showAll}
                        onClick={() => setShowAll((isShowingAll) => !isShowingAll)}
                        className="focus-visible:outline-signal hover:bg-plate-elapsed relative z-20 h-9 px-2 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2"
                        style={{ marginLeft: `calc(${nowLeft} + 0.5rem)` }}
                    >
                        {showAll ? "Show fewer" : `Show ${plural(tasks.length - MAX_COLLAPSED, "more task")}`}
                    </button>
                )}
            </div>

            {today !== null && (
                <span
                    aria-hidden="true"
                    className="bg-signal motion-safe:animate-needle absolute inset-y-0 z-10 -ml-px w-0.5"
                    style={{ left: nowLeft }}
                />
            )}
        </section>
    );
};

export default TasksOverview;
