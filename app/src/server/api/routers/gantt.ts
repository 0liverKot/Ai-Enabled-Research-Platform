import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { requireManageableTask, requireValidAssignees, requireValidDates } from "../ganttHelpers";
import { requireMember } from "../groupHelpers";

// a plain YYYY-MM-DD string, so the day can't shift with the client's timezone
const day = z.string().date().transform((value) => new Date(value));

const taskFields = z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(1000).nullable(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    startDate: day,
    endDate: day,
    assigneeIds: z.array(z.string()).max(100),
});

const taskSelect = {
    id: true,
    name: true,
    description: true,
    color: true,
    startDate: true,
    endDate: true,
    groupId: true,
    createdById: true,
    assignees: { select: { id: true, name: true, image: true }, orderBy: { name: "asc" } },
} as const;

const chartWhere = (groupId: string | null, userId: string) =>
    groupId !== null ? { groupId } : { groupId: null, createdById: userId };

const toIds = (ids: string[]) => ids.map((id) => ({ id }));

export const ganttRouter = createTRPCRouter({
    // a null groupId means the user's personal chart, from and to limit it to tasks overlapping those days
    list: protectedProcedure
        .input(z.object({ groupId: z.string().nullable(), from: day.optional(), to: day.optional() }))
        .query(async ({ ctx, input }) => {
            const userId = ctx.session.user.id;
            if (input.groupId !== null) await requireMember(ctx.db, input.groupId, userId);

            return ctx.db.ganttTask.findMany({
                where: {
                    ...chartWhere(input.groupId, userId),
                    startDate: { lte: input.to },
                    endDate: { gte: input.from },
                },
                select: taskSelect,
                orderBy: [{ startDate: "asc" }, { endDate: "asc" }, { id: "asc" }],
            });
        }),

    // first and last day used by any task, or null when there are none
    bounds: protectedProcedure
        .input(z.object({ groupId: z.string().nullable() }))
        .query(async ({ ctx, input }) => {
            const userId = ctx.session.user.id;
            if (input.groupId !== null) await requireMember(ctx.db, input.groupId, userId);

            const { _min, _max } = await ctx.db.ganttTask.aggregate({
                where: chartWhere(input.groupId, userId),
                _min: { startDate: true },
                _max: { endDate: true },
            });
            return _min.startDate && _max.endDate ? { startDate: _min.startDate, endDate: _max.endDate } : null;
        }),

    create: protectedProcedure
        .input(taskFields.partial({ description: true, assigneeIds: true }).extend({ groupId: z.string().nullable() }))
        .mutation(async ({ ctx, input }) => {
            const userId = ctx.session.user.id;
            const { assigneeIds, ...data } = input;
            const assignees = assigneeIds ?? (data.groupId === null ? [userId] : []);

            if (data.groupId !== null) await requireMember(ctx.db, data.groupId, userId);
            requireValidDates(data.startDate, data.endDate);
            await requireValidAssignees(ctx.db, data.groupId, userId, assignees);

            return ctx.db.ganttTask.create({
                data: { ...data, createdById: userId, assignees: { connect: toIds(assignees) } },
                select: taskSelect,
            });
        }),

    update: protectedProcedure
        .input(taskFields.partial().extend({ taskId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const userId = ctx.session.user.id;
            const { taskId, assigneeIds, ...data } = input;
            const task = await requireManageableTask(ctx.db, taskId, userId);

            requireValidDates(data.startDate ?? task.startDate, data.endDate ?? task.endDate);
            if (assigneeIds) await requireValidAssignees(ctx.db, task.groupId, userId, assigneeIds);

            return ctx.db.ganttTask.update({
                where: { id: task.id },
                data: { ...data, assignees: assigneeIds && { set: toIds(assigneeIds) } },
                select: taskSelect,
            });
        }),

    delete: protectedProcedure
        .input(z.object({ taskId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const task = await requireManageableTask(ctx.db, input.taskId, ctx.session.user.id);
            await ctx.db.ganttTask.deleteMany({ where: { id: task.id } });
        }),
});
