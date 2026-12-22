import { TRPCError } from "@trpc/server";
import { Prisma } from "generated/prisma";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import {
    ensureGroupMasterFolder,
    ensureUserMasterFolder,
    getFolderPath,
    getSubtreeIds,
    isSameSpace,
    lockSpace,
    requireFolderAccess,
    requireManageableFolder,
} from "../folderHelpers";
import { deleteObjects } from "~/server/garage/storage";

const folderName = z.string().trim().min(1).max(100);

const folderSelect = {
    id: true,
    name: true,
    parentId: true,
    groupId: true,
    createdAt: true,
    createdBy: { select: { id: true, name: true, image: true } },
} as const;

const rethrowDuplicateName = (e: unknown): never => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new TRPCError({ code: "CONFLICT", message: "A folder with this name already exists here" });
    }
    throw e;
};

export const folderRouter = createTRPCRouter({
    masters: protectedProcedure.query(async ({ ctx }) => {
        const userId = ctx.session.user.id
        const groups = await ctx.db.group.findMany({
            where: { members: { some: { userId } } },
            select: { id: true, name: true },
            orderBy: [{ name: "asc" }, { id: "asc" }],
        })

        // covers accounts and groups created before master folders existed
        const folders = await Promise.all([
            ensureUserMasterFolder(ctx.db, userId),
            ...groups.map((group) => ensureGroupMasterFolder(ctx.db, group)),
        ])

        return folders.map(({ id, name, groupId }) => ({ id, name, groupId }))
    }),

    get: protectedProcedure
        .input(z.object({ folderId: z.string() }))
        .query(async ({ ctx, input }) => {
            const { folder, canManage } = await requireFolderAccess(ctx.db, input.folderId, ctx.session.user.id)

            const [path, folders] = await Promise.all([
                getFolderPath(ctx.db, folder),
                ctx.db.folder.findMany({
                    where: { parentId: folder.id },
                    select: folderSelect,
                    orderBy: { name: "asc" },
                }),
            ])

            return {
                id: folder.id,
                name: folder.name,
                groupId: folder.groupId,
                isMaster: folder.masterKey !== null,
                canManage: canManage && folder.masterKey === null,
                path,
                folders,
            }
        }),

    create: protectedProcedure
        .input(z.object({ parentId: z.string(), name: folderName }))
        .mutation(async ({ ctx, input }) => {
            const { folder: parent } = await requireFolderAccess(ctx.db, input.parentId, ctx.session.user.id)

            return ctx.db.folder.create({
                data: {
                    name: input.name,
                    parentId: parent.id,
                    groupId: parent.groupId,
                    ownerId: parent.ownerId,
                    createdById: ctx.session.user.id,
                },
                select: folderSelect,
            }).catch(rethrowDuplicateName)
        }),

    rename: protectedProcedure
        .input(z.object({ folderId: z.string(), name: folderName }))
        .mutation(async ({ ctx, input }) => {
            const { folder } = await requireManageableFolder(ctx.db, input.folderId, ctx.session.user.id)

            return ctx.db.folder.update({
                where: { id: folder.id },
                data: { name: input.name },
                select: folderSelect,
            }).catch(rethrowDuplicateName)
        }),

    move: protectedProcedure
        .input(z.object({ folderId: z.string(), parentId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const { folder } = await requireManageableFolder(ctx.db, input.folderId, ctx.session.user.id)
            const { folder: parent } = await requireFolderAccess(ctx.db, input.parentId, ctx.session.user.id)

            if (!isSameSpace(folder, parent)) {
                throw new TRPCError({ code: "BAD_REQUEST", message: "Folders can't be moved between groups" })
            }

            return ctx.db.$transaction(async (tx) => {
                await lockSpace(tx, folder)

                if ((await getSubtreeIds(tx, folder)).includes(parent.id)) {
                    throw new TRPCError({ code: "BAD_REQUEST", message: "A folder can't be moved inside itself" })
                }

                return tx.folder.update({
                    where: { id: folder.id },
                    data: { parentId: parent.id },
                    select: folderSelect,
                })
            }).catch(rethrowDuplicateName)
        }),

    delete: protectedProcedure
        .input(z.object({ folderId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const userId = ctx.session.user.id
            const { folder, isAdmin } = await requireManageableFolder(ctx.db, input.folderId, userId)

            const files = await ctx.db.file.findMany({
                where: { folderId: { in: await getSubtreeIds(ctx.db, folder) } },
                select: { storageKey: true, uploaderId: true },
            })

            if (!isAdmin && files.some((file) => file.uploaderId !== userId)) {
                throw new TRPCError({
                    code: "FORBIDDEN",
                    message: "Only a group admin can delete a folder containing other people's files",
                })
            }

            await deleteObjects(files.map((file) => file.storageKey))

            await ctx.db.folder.deleteMany({ where: { id: folder.id } })
        }),
})
