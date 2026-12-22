import { randomUUID } from "crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { requireFileAccess, requireManageableFile } from "../fileHelpers";
import { requireFolderAccess } from "../folderHelpers";
import {
    buildFileKey,
    createDownloadUrl,
    createUploadUrl,
    deleteObject,
    MAX_UPLOAD_BYTES,
    statObject,
} from "~/server/garage/storage";

const fileSelect = {
    id: true,
    name: true,
    mimeType: true,
    size: true,
    groupId: true,
    folderId: true,
    createdAt: true,
    uploader: { select: { id: true, name: true, image: true } },
} as const;

const fileName = z.string().trim().min(1).max(255);

export const fileRouter = createTRPCRouter({
    requestUpload: protectedProcedure
        .input(z.object({
            folderId: z.string(),
            fileName,
            contentType: z.string().min(1),
            size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
        }))
        .mutation(async ({ ctx, input }) => {
            const userId = ctx.session.user.id
            const { folder } = await requireFolderAccess(ctx.db, input.folderId, userId)

            const fileId = randomUUID()
            const owner = folder.groupId !== null ? { groupId: folder.groupId } : { userId }
            const storageKey = buildFileKey({ ...owner, fileId, filename: input.fileName })

            await ctx.db.file.create({
                data: {
                    id: fileId,
                    name: input.fileName,
                    mimeType: input.contentType,
                    groupId: folder.groupId,
                    folderId: folder.id,
                    size: input.size,
                    uploaderId: userId,
                    storageKey,
                },
            })

            const uploadUrl = await createUploadUrl({ key: storageKey, contentType: input.contentType, size: input.size })

            return { fileId, uploadUrl }
        }),

    confirmUpload: protectedProcedure
        .input(z.object({ fileId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const { file } = await requireFileAccess(ctx.db, input.fileId, ctx.session.user.id)

            if (file.uploaderId !== ctx.session.user.id) {
                throw new TRPCError({ code: "NOT_FOUND", message: "File not found" })
            }

            const stored = await statObject(file.storageKey)
            if (stored?.size !== file.size) {
                throw new TRPCError({ code: "BAD_REQUEST", message: "The file hasn't been uploaded" })
            }

            return ctx.db.file.update({
                where: { id: file.id },
                data: { status: "READY" },
                select: fileSelect,
            })
        }),

    list: protectedProcedure
        .input(z.object({
            folderId: z.string(),
            limit: z.number().int().min(1).max(100).default(50),
            cursor: z.string().nullish(),
        }))
        .query(async ({ ctx, input }) => {
            await requireFolderAccess(ctx.db, input.folderId, ctx.session.user.id)

            const items = await ctx.db.file.findMany({
                where: { folderId: input.folderId, status: "READY" },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                take: input.limit + 1,
                cursor: input.cursor ? { id: input.cursor } : undefined,
                skip: input.cursor ? 1 : 0,
                select: fileSelect,
            })

            let nextCursor: string | null = null
            if (items.length > input.limit) {
                items.pop()
                nextCursor = items.at(-1)!.id
            }

            return { items, nextCursor }
        }),

    // mutation so the expiring link is never cached
    downloadUrl: protectedProcedure
        .input(z.object({ fileId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const { file } = await requireFileAccess(ctx.db, input.fileId, ctx.session.user.id)

            if (file.status !== "READY") {
                throw new TRPCError({ code: "NOT_FOUND", message: "File not found" })
            }

            return { url: await createDownloadUrl({ key: file.storageKey, filename: file.name }) }
        }),

    // storageKey keeps the original name, downloads use the name stored here
    rename: protectedProcedure
        .input(z.object({ fileId: z.string(), name: fileName }))
        .mutation(async ({ ctx, input }) => {
            const file = await requireManageableFile(ctx.db, input.fileId, ctx.session.user.id)

            return ctx.db.file.update({
                where: { id: file.id },
                data: { name: input.name },
                select: fileSelect,
            })
        }),

    move: protectedProcedure
        .input(z.object({ fileId: z.string(), folderId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const file = await requireManageableFile(ctx.db, input.fileId, ctx.session.user.id)
            const { folder } = await requireFolderAccess(ctx.db, input.folderId, ctx.session.user.id)

            if (file.groupId !== folder.groupId) {
                throw new TRPCError({ code: "BAD_REQUEST", message: "Files can't be moved between groups" })
            }

            return ctx.db.file.update({
                where: { id: file.id },
                data: { folderId: folder.id },
                select: fileSelect,
            })
        }),

    delete: protectedProcedure
        .input(z.object({ fileId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const file = await requireManageableFile(ctx.db, input.fileId, ctx.session.user.id)

            // object deleted before the row so a storage failure can be retried
            await deleteObject(file.storageKey)
            await ctx.db.file.deleteMany({ where: { id: file.id } })
        }),
})
