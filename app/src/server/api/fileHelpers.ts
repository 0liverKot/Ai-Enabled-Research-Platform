import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "generated/prisma";
import { deleteObjects } from "~/server/garage/storage";
import { getMembership } from "./groupHelpers";

// well beyond URL_TTL_SECONDS, to avoid removing uploads in progress
export const PENDING_UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const deleteAbandonedUploads = async (db: PrismaClient) => {
    const abandoned = await db.file.findMany({
        where: { status: "PENDING", createdAt: { lt: new Date(Date.now() - PENDING_UPLOAD_MAX_AGE_MS) } },
        select: { id: true, storageKey: true },
    });

    // unconfirmed uploads may still have a stored object
    await deleteObjects(abandoned.map((file) => file.storageKey));
    const { count } = await db.file.deleteMany({ where: { id: { in: abandoned.map((file) => file.id) } } });
    return count;
};

// NOT_FOUND rather than FORBIDDEN, to avoid revealing which file ids exist
export const requireFileAccess = async (db: PrismaClient, fileId: string, userId: string) => {
    const file = await db.file.findUnique({ where: { id: fileId } });
    const notFound = new TRPCError({ code: "NOT_FOUND", message: "File not found" });
    if (!file) throw notFound;

    if (file.groupId === null) {
        if (file.uploaderId !== userId) throw notFound;
        return { file, canManage: true };
    }

    // also applies to the uploader, since leaving the group revokes file access
    const membership = await getMembership(db, file.groupId, userId);
    if (!membership) throw notFound;

    return { file, canManage: file.uploaderId === userId || membership.role === "ADMIN" };
};

export const requireManageableFile = async (db: PrismaClient, fileId: string, userId: string) => {
    const { file, canManage } = await requireFileAccess(db, fileId, userId);
    if (!canManage) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the uploader or a group admin can do this" });
    }
    return file;
};
