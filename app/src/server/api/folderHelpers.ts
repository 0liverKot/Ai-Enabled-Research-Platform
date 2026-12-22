import { TRPCError } from "@trpc/server";
import type { Folder, Prisma, PrismaClient } from "generated/prisma";
import { getMembership } from "./groupHelpers";

type Db = PrismaClient | Prisma.TransactionClient

const groupMasterKey = (groupId: string) => `group:${groupId}`;
const userMasterKey = (userId: string) => `user:${userId}`;

const ensureMasterFolder = async (db: Db, data: Prisma.FolderCreateManyInput & { masterKey: string }) => {
    const where = { masterKey: data.masterKey };
    const existing = await db.folder.findUnique({ where });
    if (existing) return existing;

    // not an upsert, since Prisma's can fail when two requests create the same row
    await db.folder.createMany({ data, skipDuplicates: true });
    return db.folder.findUniqueOrThrow({ where });
};

export const ensureGroupMasterFolder = (db: Db, group: { id: string; name: string }) =>
    ensureMasterFolder(db, { masterKey: groupMasterKey(group.id), name: group.name, groupId: group.id });

export const ensureUserMasterFolder = (db: Db, userId: string) =>
    ensureMasterFolder(db, { masterKey: userMasterKey(userId), name: "Personal", ownerId: userId, createdById: userId });

export const requireFolderAccess = async (db: PrismaClient, folderId: string, userId: string) => {
    const folder = await db.folder.findUnique({ where: { id: folderId } });
    const notFound = new TRPCError({ code: "NOT_FOUND", message: "Folder not found" });
    if (!folder) throw notFound;

    if (folder.groupId === null) {
        if (folder.ownerId !== userId) throw notFound;
        return { folder, canManage: true, isAdmin: false };
    }

    const membership = await getMembership(db, folder.groupId, userId);
    if (!membership) throw notFound;

    const isAdmin = membership.role === "ADMIN";
    return { folder, canManage: isAdmin || folder.createdById === userId, isAdmin };
};

export const requireManageableFolder = async (db: PrismaClient, folderId: string, userId: string) => {
    const { folder, canManage, isAdmin } = await requireFolderAccess(db, folderId, userId);

    if (folder.masterKey !== null) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Master folders can't be changed" });
    }
    if (!canManage) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the folder's creator or a group admin can do this" });
    }
    return { folder, isAdmin };
};

export const isSameSpace = (a: Folder, b: Folder) => a.groupId === b.groupId && a.ownerId === b.ownerId;

const getSpaceFolders = (db: Db, { groupId, ownerId }: Folder) =>
    db.folder.findMany({ where: { groupId, ownerId }, select: { id: true, name: true, parentId: true } });

// from the master folder down to the folder itself
export const getFolderPath = async (db: Db, folder: Folder) => {
    const byId = new Map((await getSpaceFolders(db, folder)).map((f) => [f.id, f]));
    const path: { id: string; name: string }[] = [];

    let current = byId.get(folder.id);
    while (current) {
        path.unshift({ id: current.id, name: current.name });
        current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return path;
};

// includes the folder itself
export const getSubtreeIds = async (db: Db, folder: Folder) => {
    const childIds = new Map<string, string[]>();
    for (const { id, parentId } of await getSpaceFolders(db, folder)) {
        if (parentId) childIds.set(parentId, [...(childIds.get(parentId) ?? []), id]);
    }

    const ids = [folder.id];
    for (const id of ids) ids.push(...(childIds.get(id) ?? []));
    return ids;
};

// two simultaneous moves could otherwise place folders inside each other
export const lockSpace = async (tx: Prisma.TransactionClient, folder: Folder) => {
    const masterKey = folder.groupId !== null ? groupMasterKey(folder.groupId) : userMasterKey(folder.ownerId!);
    await tx.$queryRaw`SELECT "id" FROM "Folder" WHERE "masterKey" = ${masterKey} FOR UPDATE`;
};
