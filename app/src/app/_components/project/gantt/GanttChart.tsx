"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fromDay, getToday, toDay, toIsoDay, type DayRange } from "~/app/lib/days";
import { api, type RouterOutputs } from "~/trpc/react";
import { primaryButton, secondaryButton } from "../groups/buttonStyles";
import { PlusIcon } from "../Icons";
import GanttTaskPopUp from "./GanttTaskPopUp";
import GanttTimeline, { type GanttTimelineHandle } from "./GanttTimeline";

export type GanttTask = RouterOutputs["gantt"]["list"][number];

// tasks within bufferDays of the visible days still get a row
const DAYS_ZOOM = { label: "Days", dayWidth: 40, bufferDays: 7 };
const ZOOM_LEVELS = [
    DAYS_ZOOM,
    { label: "Weeks", dayWidth: 16, bufferDays: 21 },
    { label: "Months", dayWidth: 6, bufferDays: 60 },
];

// tasks are fetched in pages covering this many days, as they're scrolled to
const PAGE_DAYS = 120;
// how far beyond the buffer to load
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
    const [zoom, setZoom] = useState(DAYS_ZOOM);
    const [visible, setVisible] = useState<DayRange>({ start: today, end: today });
    // a day to scroll to once the chart is wide enough to include it
    const [focusDay, setFocusDay] = useState<number | null>(null);
    const [openTask, setOpenTask] = useState<GanttTask | "new" | null>(null);
    const [error, setError] = useState<string | null>(null);

    const { dayWidth, bufferDays } = zoom;

    const handleVisibleChange = useCallback(
        (range: DayRange) => {
            setVisible((old) => (old.start === range.start && old.end === range.end ? old : range));

            const margin = bufferDays + PRELOAD_DAYS;
            const wanted: number[] = [];
            for (let page = toPage(range.start - margin); page <= toPage(range.end + margin); page++) {
                wanted.push(page);
            }
            setPages((loaded) => {
                const missing = wanted.filter((page) => !loaded.includes(page));
                return missing.length > 0 ? [...loaded, ...missing] : loaded;
            });
        },
        [bufferDays],
    );

    // a task spanning several pages is returned by each of them
    const tasks = [
        ...new Map(lists.flatMap((list) => list.data ?? []).map((task) => [task.id, task])).values(),
    ]
        .filter(
            (task) =>
                toDay(task.startDate) <= visible.end + bufferDays && toDay(task.endDate) >= visible.start - bufferDays,
        )
        .sort(byDate);

    const bounds = useMemo(
        () =>
            boundsQuery.data
                ? { start: toDay(boundsQuery.data.startDate), end: toDay(boundsQuery.data.endDate) }
                : null,
        [boundsQuery.data],
    );

    useEffect(() => {
        if (focusDay === null || !bounds || focusDay < bounds.start || focusDay > bounds.end) return;
        timelineRef.current?.scrollToDay(focusDay);
        setFocusDay(null);
    }, [focusDay, bounds]);

    const handleSaved = ({ start, end }: DayRange) => {
        if (start > visible.end || end < visible.start) setFocusDay(start);
    };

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
        <div className="font-gauge bg-primary-main flex h-full w-full flex-col">
            <div className="flex flex-wrap items-center gap-2 px-6 pt-6 pb-3">
                <h1 className="text-xl font-bold font-stretch-125%">Gantt chart</h1>
                {/* takes only leftover space, so the buttons don't wrap whenever tasks load */}
                <span role="status" className="text-text-muted ml-2 min-w-0 flex-1 basis-0 truncate text-sm">
                    {isLoadingTasks && "Loading tasks"}
                </span>

                <button
                    type="button"
                    onClick={() => timelineRef.current?.scrollToDay(today, "smooth")}
                    className={secondaryButton}
                >
                    Today
                </button>

                <div role="group" aria-label="Zoom" className="flex -space-x-px">
                    {ZOOM_LEVELS.map((level) => (
                        <button
                            key={level.label}
                            type="button"
                            aria-pressed={level === zoom}
                            onClick={() => setZoom(level)}
                            className={`${secondaryButton} focus-visible:z-10 aria-pressed:bg-accent-main aria-pressed:text-text-accent-secondary`}
                        >
                            {level.label}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    disabled={!members}
                    onClick={() => setOpenTask("new")}
                    className={primaryButton}
                >
                    <PlusIcon className="h-4 w-4" />
                    Add task
                </button>
            </div>

            {error && <p role="alert" className="px-6 pb-3 text-sm text-red-700">{error}</p>}
            {(hasFailedTasks || boundsQuery.isError) && (
                <p role="alert" className="px-6 pb-3 text-sm text-red-700">Couldn&apos;t load some tasks.</p>
            )}

            <div className="flex min-h-0 flex-1 flex-col">
                {boundsQuery.data !== undefined && (
                    <GanttTimeline
                        ref={timelineRef}
                        tasks={tasks}
                        bounds={bounds}
                        isLoading={isLoadingTasks}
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
                    onSaved={handleSaved}
                    onClose={() => setOpenTask(null)}
                />
            )}
        </div>
    );
};

export default GanttChart;
