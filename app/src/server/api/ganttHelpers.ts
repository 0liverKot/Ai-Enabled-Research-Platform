import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "generated/prisma";
import { getMembership } from "./groupHelpers";

export const requireManageableTask = async (db: PrismaClient, taskId: string, userId: string) => {
    const task = await db.ganttTask.findUnique({ where: { id: taskId } });
    const notFound = new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
    if (!task) throw notFound;

    if (task.groupId === null) {
        if (task.createdById !== userId) throw notFound;
        return task;
    }

    const membership = await getMembership(db, task.groupId, userId);
    if (!membership) throw notFound;

    if (membership.role !== "ADMIN" && task.createdById !== userId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the task's creator or a group admin can do this" });
    }
    return task;
};

export const requireValidAssignees = async (
    db: PrismaClient,
    groupId: string | null,
    userId: string,
    assigneeIds: string[],
) => {
    const ids = [...new Set(assigneeIds)];

    if (groupId === null) {
        if (ids.some((id) => id !== userId)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Personal tasks can only be assigned to you" });
        }
        return;
    }

    const count = await db.groupMember.count({ where: { groupId, userId: { in: ids } } });
    if (count !== ids.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Everyone assigned must be a member of the group" });
    }
};

export const requireValidDates = (startDate: Date, endDate: Date) => {
    if (endDate < startDate) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "The end date can't be before the start date" });
    }
};
