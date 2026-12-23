"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { fromDay, getToday, toDay, toIsoDay, type DayRange } from "~/app/lib/days";
import { api, type RouterOutputs } from "~/trpc/react";
import GanttTaskPopUp from "./GanttTaskPopUp";
import GanttTimeline, { type GanttTimelineHandle } from "./GanttTimeline";

export type GanttTask = RouterOutputs["gantt"]["list"][number];

const ZOOM_LEVELS = [
    { label: "Days", dayWidth: 40 },
    { label: "Weeks", dayWidth: 16 },
    { label: "Months", dayWidth: 6 },
];

// tasks are fetched in pages covering this many days, as they're scrolled to
const PAGE_DAYS = 120;
// how far beyond the visible days to load
const PRELOAD_DAYS = 30;

const toPage = (day: number) => Math.floor(day / PAGE_DAYS);
const pageStart = (page: number) => page * PAGE_DAYS;
const pageEnd = (page: number) => pageStart(page + 1) - 1;

const byDate = (a: GanttTask, b: GanttTask) =>
    a.startDate.getTime() - b.startDate.getTime() ||
    a.endDate.getTime() - b.endDate.getTime() ||
    (a.id < b.id ? -1 : 1);

type GanttChartProps = {
    groupId: string;
    userId: string;
};

const GanttChart = ({ groupId, userId }: GanttChartProps) => {
    const utils = api.useUtils();
    const [today] = useState(getToday);

    const [pages, setPages] = useState(() => [toPage(today)]);
    const toInput = (page: number) => ({ groupId, from: toIsoDay(pageStart(page)), to: toIsoDay(pageEnd(page)) });
    const lists = api.useQueries((t) => pages.map((page) => t.gantt.list(toInput(page))));
    const boundsQuery = api.gantt.bounds.useQuery({ groupId });
    const { data: members } = api.group.members.useQuery({ groupId });

    const timelineRef = useRef<GanttTimelineHandle>(null);
    const [dayWidth, setDayWidth] = useState(40);
    const [openTask, setOpenTask] = useState<GanttTask | "new" | null>(null);
    const [error, setError] = useState<string | null>(null);

    const loadDays = useCallback(({ start, end }: DayRange) => {
        const wanted: number[] = [];
        for (let page = toPage(start); page <= toPage(end); page++) wanted.push(page);

        setPages((loaded) => {
            const missing = wanted.filter((page) => !loaded.includes(page));
            return missing.length > 0 ? [...loaded, ...missing] : loaded;
        });
    }, []);

    const handleVisibleChange = useCallback(
        ({ start, end }: DayRange) => loadDays({ start: start - PRELOAD_DAYS, end: end + PRELOAD_DAYS }),
        [loadDays],
    );

    // a task spanning several pages is returned by each of them
    const tasks = [
        ...new Map(lists.flatMap((list) => list.data ?? []).map((task) => [task.id, task])).values(),
    ].sort(byDate);

    const bounds = useMemo(
        () =>
            boundsQuery.data
                ? { start: toDay(boundsQuery.data.startDate), end: toDay(boundsQuery.data.endDate) }
                : null,
        [boundsQuery.data],
    );

    const isLoadingTasks = lists.some((list) => list.isPending);
    const hasFailedTasks = lists.some((list) => list.isError && !list.data);

    const isAdmin = members?.some((member) => member.user.id === userId && member.role === "ADMIN") ?? false;
    const canManage = (task: GanttTask) => isAdmin || task.createdById === userId;

    // the shared scope sends quick successive drags in order
    const reschedule = api.gantt.update.useMutation({ scope: { id: `gantt-${groupId}` } });

    // moves the task between loaded pages too, so each one matches what the server would return
    const setDates = (task: GanttTask, start: number, end: number) => {
        const moved = { ...task, startDate: fromDay(start), endDate: fromDay(end) };
        for (const page of pages) {
            const overlaps = start <= pageEnd(page) && end >= pageStart(page);
            utils.gantt.list.setData(toInput(page), (old) => {
                const others = old?.filter((other) => other.id !== task.id);
                return others && overlaps ? [...others, moved] : others;
            });
        }
    };

    const handleReschedule = async (task: GanttTask, { start, end }: DayRange) => {
        setError(null);
        // a refetch already in progress would overwrite the new dates
        await Promise.all(pages.map((page) => utils.gantt.list.cancel(toInput(page))));
        setDates(task, start, end);

        reschedule.mutateAsync({ taskId: task.id, startDate: toIsoDay(start), endDate: toIsoDay(end) }).then(
            () => utils.gantt.bounds.invalidate({ groupId }),
            (err: Error) => {
                setDates(task, toDay(task.startDate), toDay(task.endDate));
                setError(`Couldn't move "${task.name}": ${err.message}`);
                void utils.gantt.invalidate();
            },
        );
    };

    return (
        <div className="flex h-full w-full flex-col">
            <div className="flex items-center gap-3 border-b p-4">
                <h1 className="text-2xl">Gantt Chart</h1>
                <span role="status" className="text-text-muted mr-auto text-sm">
                    {isLoadingTasks && "Loading tasks..."}
                </span>

                <button
                    type="button"
                    onClick={() => timelineRef.current?.scrollToToday()}
                    className="hover:bg-primary-tertiary rounded-md border px-3 py-1"
                >
                    Today
                </button>

                <div role="group" aria-label="Zoom" className="flex overflow-hidden rounded-md border">
                    {ZOOM_LEVELS.map((level) => (
                        <button
                            key={level.label}
                            type="button"
                            aria-pressed={level.dayWidth === dayWidth}
                            onClick={() => setDayWidth(level.dayWidth)}
                            className={`px-3 py-1 ${
                                level.dayWidth === dayWidth
                                    ? "bg-accent-main text-text-inverted"
                                    : "hover:bg-primary-tertiary"
                            }`}
                        >
                            {level.label}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    disabled={!members}
                    onClick={() => setOpenTask("new")}
                    className="bg-accent-main text-text-accent-secondary hover:bg-accent-secondary rounded-md px-3 py-1 disabled:opacity-50"
                >
                    Add task
                </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2 p-4">
                {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
                {(hasFailedTasks || boundsQuery.isError) && (
                    <p role="alert" className="text-sm text-red-500">Couldn&apos;t load some tasks.</p>
                )}
                {boundsQuery.data !== undefined && (
                    <GanttTimeline
                        ref={timelineRef}
                        tasks={tasks}
                        bounds={bounds}
                        today={today}
                        dayWidth={dayWidth}
                        canManage={canManage}
                        onVisibleChange={handleVisibleChange}
                        onOpen={setOpenTask}
                        onReschedule={handleReschedule}
                    />
                )}
            </div>

            {openTask && members && (
                <GanttTaskPopUp
                    groupId={groupId}
                    task={openTask === "new" ? null : openTask}
                    members={members.map((member) => member.user)}
                    canManage={openTask === "new" || canManage(openTask)}
                    today={today}
                    onSaved={loadDays}
                    onClose={() => setOpenTask(null)}
                />
            )}
        </div>
    );
};

export default GanttChart;
