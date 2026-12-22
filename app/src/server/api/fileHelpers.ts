import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "generated/prisma";
import { deleteObjects } from "~/server/garage/storage";
import { getMembership } from "./groupHelpers";

// far longer than an upload link lasts, so an upload still in progress is never removed
export const PENDING_UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const deleteAbandonedUploads = async (db: PrismaClient) => {
    const abandoned = await db.file.findMany({
        where: { status: "PENDING", createdAt: { lt: new Date(Date.now() - PENDING_UPLOAD_MAX_AGE_MS) } },
        select: { id: true, storageKey: true },
    });

    // the bytes may have arrived without ever being confirmed
    await deleteObjects(abandoned.map((file) => file.storageKey));
    const { count } = await db.file.deleteMany({ where: { id: { in: abandoned.map((file) => file.id) } } });
    return count;
};

// NOT_FOUND rather than FORBIDDEN, so outsiders can't find out which file ids exist
export const requireFileAccess = async (db: PrismaClient, fileId: string, userId: string) => {
    const file = await db.file.findUnique({ where: { id: fileId } });
    const notFound = new TRPCError({ code: "NOT_FOUND", message: "File not found" });
    if (!file) throw notFound;

    if (file.groupId === null) {
        if (file.uploaderId !== userId) throw notFound;
        return { file, canDelete: true };
    }

    // still checked for the uploader, so someone who leaves the group loses access to its files too
    const membership = await getMembership(db, file.groupId, userId);
    if (!membership) throw notFound;

    return { file, canDelete: file.uploaderId === userId || membership.role === "ADMIN" };
};
