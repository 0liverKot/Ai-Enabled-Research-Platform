import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { toDay, toIsoDay, type DayRange } from "~/app/lib/days";
import { api, type RouterOutputs } from "~/trpc/react";
import PersonAvatar from "../../ui/PersonAvatar";
import PopUpCloseButton from "../../ui/PopUpCloseButton";
import TextField from "../../ui/TextField";
import { primaryButton, secondaryButton } from "../groups/buttonStyles";
import { useDismiss } from "../groups/useDismiss";
import type { GanttTask } from "./GanttChart";

const COLORS = ["#7c3aed", "#2563eb", "#0d9488", "#16a34a", "#eab308", "#ea580c", "#dc2626", "#64748b"];

// catches half-typed years like 0202
const MIN_DATE = "2000-01-01";
const MAX_DATE = "2099-12-31";

type GanttTaskPopUpProps = {
    groupId: string;
    // null when creating a new task
    task: GanttTask | null;
    members: RouterOutputs["group"]["members"][number]["user"][];
    canManage: boolean;
    today: number;
    onSaved: (range: DayRange) => void;
    onClose: () => void;
};

const GanttTaskPopUp = ({ groupId, task, members, canManage, today, onSaved, onClose }: GanttTaskPopUpProps) => {
    const ref = useRef<HTMLDivElement>(null);

    const [name, setName] = useState(task?.name ?? "");
    const [description, setDescription] = useState(task?.description ?? "");
    const [color, setColor] = useState(task?.color ?? COLORS[0]!);
    const [startDate, setStartDate] = useState(toIsoDay(task ? toDay(task.startDate) : today));
    const [endDate, setEndDate] = useState(toIsoDay(task ? toDay(task.endDate) : today + 6));
    const [assigneeIds, setAssigneeIds] = useState(
        // anyone who has since left the group can't be saved again
        () => members.map(({ id }) => id).filter((id) => task?.assignees.some((user) => user.id === id)),
    );
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

    const utils = api.useUtils();
    const finish = async () => {
        await utils.gantt.invalidate();
        onClose();
    };
    const handleSaved = async (saved: GanttTask) => {
        await finish();
        onSaved({ start: toDay(saved.startDate), end: toDay(saved.endDate) });
    };
    const createMutation = api.gantt.create.useMutation({ onSuccess: handleSaved });
    const updateMutation = api.gantt.update.useMutation({ onSuccess: handleSaved });
    const deleteMutation = api.gantt.delete.useMutation({ onSuccess: finish });

    const isPending = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;
    const error = createMutation.error ?? updateMutation.error ?? deleteMutation.error;

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim() || isPending) return;

        const fields = {
            name: name.trim(),
            description: description.trim() || null,
            color,
            startDate,
            endDate,
            assigneeIds,
        };
        if (task) updateMutation.mutate({ taskId: task.id, ...fields });
        else createMutation.mutate({ groupId, ...fields });
    };

    const toggleAssignee = (id: string) =>
        setAssigneeIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

    useDismiss(ref, onClose);

    const title = !task ? "Add a task" : canManage ? "Edit task" : "Task details";

    // rendered in body, outside the chart's own font and colors
    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby="gantt-task-title"
                className="bg-primary-main flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl shadow-xl"
            >
                <div aria-hidden="true" className="bg-accent-main h-4 shrink-0" />

                <div className="mx-10 mt-6 flex shrink-0 items-center justify-between border-b pb-3">
                    <h2 id="gantt-task-title" className="text-xl font-semibold">{title}</h2>
                    <PopUpCloseButton onClick={onClose} />
                </div>

                <div className="min-h-0 overflow-y-auto px-10 pt-5 pb-8">
                    <form onSubmit={handleSubmit}>
                        <fieldset disabled={!canManage} className="flex min-w-0 flex-col">
                            <TextField
                                id="task-name"
                                label="Name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                maxLength={100}
                                required
                                autoFocus={canManage}
                            />

                            <TextField
                                id="task-description"
                                label="Description (optional)"
                                multiline
                                rows={3}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                maxLength={1000}
                            />

                            <div className="grid grid-cols-2 gap-4">
                                <TextField
                                    id="task-start"
                                    label="Start"
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    min={MIN_DATE}
                                    max={MAX_DATE}
                                    required
                                />
                                <TextField
                                    id="task-end"
                                    label="End"
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    min={startDate > MIN_DATE ? startDate : MIN_DATE}
                                    max={MAX_DATE}
                                    required
                                />
                            </div>

                            <span>Color</span>
                            <div className="mt-1 flex items-center gap-2">
                                {COLORS.map((option) => (
                                    <button
                                        key={option}
                                        type="button"
                                        aria-label={`Color ${option}`}
                                        aria-pressed={option === color}
                                        onClick={() => setColor(option)}
                                        className={`h-7 w-7 rounded-full ${
                                            option === color ? "outline-text-main outline-2 outline-offset-2" : ""
                                        }`}
                                        style={{ backgroundColor: option }}
                                    />
                                ))}
                                <input
                                    type="color"
                                    aria-label="Custom color"
                                    data-tooltip="Custom color"
                                    value={color}
                                    onChange={(e) => setColor(e.target.value)}
                                    className="ml-2 h-8 w-10 cursor-pointer"
                                />
                            </div>

                            <span className="mt-6">Assigned to</span>
                            <div className="mt-1 max-h-40 overflow-y-auto rounded-md border">
                                {members.map((member) => (
                                    <label
                                        key={member.id}
                                        className="hover:bg-primary-tertiary/60 flex items-center gap-2 px-3 py-2"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={assigneeIds.includes(member.id)}
                                            onChange={() => toggleAssignee(member.id)}
                                            className="accent-accent-main"
                                        />
                                        <PersonAvatar person={member} className="h-6 w-6 text-[10px]" />
                                        <span className="truncate">{member.name}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>

                        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error.message}</p>}

                        {canManage ? (
                            <div className="mt-6 flex justify-end gap-2">
                                {task && (
                                    <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() =>
                                            isConfirmingDelete
                                                ? deleteMutation.mutate({ taskId: task.id })
                                                : setIsConfirmingDelete(true)
                                        }
                                        className="mr-auto h-10 rounded-lg border border-red-700 px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
                                    >
                                        {isConfirmingDelete ? "Confirm delete" : "Delete"}
                                    </button>
                                )}
                                <button type="button" className={`${secondaryButton} rounded-lg`} onClick={onClose}>
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isPending}
                                    className={`${primaryButton} rounded-lg`}
                                >
                                    {task ? "Save" : "Add task"}
                                </button>
                            </div>
                        ) : (
                            <p className="text-text-muted mt-4 text-sm">
                                Only the task&apos;s creator or a group admin can change it.
                            </p>
                        )}
                    </form>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default GanttTaskPopUp;
