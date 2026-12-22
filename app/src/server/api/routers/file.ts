import { randomUUID } from "crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { requireFileAccess } from "../fileHelpers";
import { requireMember } from "../groupHelpers";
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
    createdAt: true,
    uploader: { select: { id: true, name: true, image: true } },
} as const;

export const fileRouter = createTRPCRouter({
    requestUpload: protectedProcedure
        .input(z.object({
            groupId: z.string().optional(),
            fileName: z.string().trim().min(1).max(255),
            contentType: z.string().min(1),
            size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
        }))
        .mutation(async ({ ctx, input }) => {
            const userId = ctx.session.user.id

            // only need to check membership if the file is being uploaded to a group's store
            if (input.groupId !== undefined) {
                await requireMember(ctx.db, input.groupId, userId)
            }

            const fileId = randomUUID()
            const owner = input.groupId !== undefined ? { groupId: input.groupId } : { userId }
            const storageKey = buildFileKey({ ...owner, fileId, filename: input.fileName })

            await ctx.db.file.create({
                data: {
                    id: fileId,
                    name: input.fileName,
                    mimeType: input.contentType,
                    groupId: input.groupId,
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
            groupId: z.string().optional(),
            limit: z.number().int().min(1).max(100).default(50),
            cursor: z.string().nullish(),
        }))
        .query(async ({ ctx, input }) => {
            const userId = ctx.session.user.id

            if (input.groupId !== undefined) {
                await requireMember(ctx.db, input.groupId, userId)
            }

            const items = await ctx.db.file.findMany({
                where: {
                    status: "READY",
                    ...(input.groupId !== undefined ? { groupId: input.groupId } : { groupId: null, uploaderId: userId }),
                },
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

    delete: protectedProcedure
        .input(z.object({ fileId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const { file, canDelete } = await requireFileAccess(ctx.db, input.fileId, ctx.session.user.id)

            if (!canDelete) {
                throw new TRPCError({ code: "FORBIDDEN", message: "Only the uploader or a group admin can delete this file" })
            }

            // object first, so a storage failure leaves the row and the delete can be retried
            await deleteObject(file.storageKey)
            await ctx.db.file.deleteMany({ where: { id: file.id } })
        }),
})
