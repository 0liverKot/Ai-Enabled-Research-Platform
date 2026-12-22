import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "generated/prisma";
import { getMembership } from "./groupHelpers";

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
