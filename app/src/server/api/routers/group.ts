import { TRPCError } from "@trpc/server";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import { getMembersIds, requireAdmin, requireMember } from "../groupHelpers";
import { createChannel, createDM } from "../channelHelpers";
import { markGroupRead } from "../readHelpers";
import { ensureGroupMasterFolder } from "../folderHelpers";
import { createUploadUrl, deleteObject, deleteObjects, deletePrefix, statObject } from "~/server/garage/storage";
import { GROUP_IMAGE_TYPES, isGroupImageType, MAX_GROUP_IMAGE_BYTES } from "~/app/lib/groupImage";
import { MAX_GROUP_DESCRIPTION_LENGTH, MAX_GROUP_NAME_LENGTH, MAX_INVITE_MESSAGE_LENGTH, MAX_INVITES_AT_ONCE } from "~/app/lib/groupLimits";
import { randomUUID } from "crypto";

const groupImagePrefix = (groupId: string) => `groups/${groupId}/images/`;

export const groupRouter = createTRPCRouter({
    create: protectedProcedure
        .input(z.object({
            name: z.string().trim().min(1).max(MAX_GROUP_NAME_LENGTH),
            description: z.string().trim().min(1).max(MAX_GROUP_DESCRIPTION_LENGTH).optional(),
            inviteeIds: z.array(z.string()).max(MAX_INVITES_AT_ONCE).default([]),
        }))
        .mutation(({ ctx, input }) => 
            ctx.db.$transaction(async (tx) => {
                const group = await tx.group.create({
                    data: {
                        name: input.name,
                        description: input.description,
                        members: { create: { userId: ctx.session.user.id, role: "ADMIN"}}
                    }
                })
                await createChannel(tx, group.id, "general", true)
                await ensureGroupMasterFolder(tx, group)

                // skips accounts deleted since they were picked
                const invitees = await tx.user.findMany({
                    where: { id: { in: input.inviteeIds, not: ctx.session.user.id } },
                    select: { id: true },
                })
                await tx.groupInvitation.createMany({
                    data: invitees.map(({ id }) => ({ groupId: group.id, inviterId: ctx.session.user.id, inviteeId: id })),
                })
                return { id: group.id }
            }) 
        ),
    
    mine: protectedProcedure.query(({ ctx }) =>
        ctx.db.group.findMany({ where: { members: { some: { userId: ctx.session.user.id } } },
        }),
    ),

    get: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            const { role } = await requireMember(ctx.db, input.groupId, ctx.session.user.id)
            const group = await ctx.db.group.findUnique({
                where: { id: input.groupId },
                select: { id: true, name: true, description: true, imageKey: true },
            })
            return group && { ...group, isAdmin: role === "ADMIN" }
        }),

    requestImageUpload: protectedProcedure
        .input(z.object({
            groupId: z.string(),
            contentType: z.enum(GROUP_IMAGE_TYPES),
            size: z.number().int().positive().max(MAX_GROUP_IMAGE_BYTES),
        }))
        .mutation(async ({ ctx, input }) => {
            await requireAdmin(ctx.db, input.groupId, ctx.session.user.id)

            const imageId = randomUUID()
            const uploadUrl = await createUploadUrl({
                key: groupImagePrefix(input.groupId) + imageId,
                contentType: input.contentType,
                size: input.size,
            })
            return { imageId, uploadUrl }
        }),

    confirmImageUpload: protectedProcedure
        .input(z.object({ groupId: z.string(), imageId: z.string().uuid() }))
        .mutation(async ({ ctx, input }) => {
            await requireAdmin(ctx.db, input.groupId, ctx.session.user.id)

            const imageKey = groupImagePrefix(input.groupId) + input.imageId
            const stored = await statObject(imageKey)
            if (!isGroupImageType(stored?.contentType)) {
                throw new TRPCError({ code: "BAD_REQUEST", message: "The image hasn't been uploaded" })
            }

            const previous = await ctx.db.group.findUniqueOrThrow({
                where: { id: input.groupId },
                select: { imageKey: true },
            })
            await ctx.db.group.update({ where: { id: input.groupId }, data: { imageKey } })

            if (previous.imageKey && previous.imageKey !== imageKey) {
                // the new image is already saved, and leftovers are removed with the group
                await deleteObject(previous.imageKey).catch((error) => console.error("Couldn't delete old group image", error))
            }
            return { imageKey }
        }),

    delete: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            await requireAdmin(ctx.db, input.groupId, ctx.session.user.id)

            // the cascade only removes file rows, so stored objects must be deleted first
            const files = await ctx.db.file.findMany({
                where: { groupId: input.groupId },
                select: { storageKey: true }
            })
            await deleteObjects(files.map((file) => file.storageKey))
            await deletePrefix(groupImagePrefix(input.groupId))

            await ctx.db.group.deleteMany({ where: { id: input.groupId } })
        }),

    members: protectedProcedure
        .input(z.object({ groupId: z.string() }))
        .query(async ({ ctx, input }) => {
            await requireMember(ctx.db, input.groupId, ctx.session.user.id)
            return ctx.db.groupMember.findMany({
                where: { groupId: input.groupId },
                select: {
                    role: true,
                    user: { select: { id: true, name: true, image: true } }
                },
                orderBy: [{ role: "asc" }, { user: { name: "asc" } }]
            })
        }),

    invite: protectedProcedure
        .input(z.object({
            groupId: z.string(),
            inviteeIds: z.array(z.string()).min(1).max(MAX_INVITES_AT_ONCE),
            message: z.string().trim().min(1).max(MAX_INVITE_MESSAGE_LENGTH).optional(),
        }))
        .mutation(async ({ ctx, input }) => {
            const { groupId, inviteeIds, message } = input
            const inviterId = ctx.session.user.id
            await requireAdmin(ctx.db, groupId, inviterId)

            // skips anyone who joined or was invited since they were picked
            const invitees = await ctx.db.user.findMany({
                where: { id: { in: inviteeIds }, memberships: { none: { groupId } } },
                select: { id: true },
            })
            const { count } = await ctx.db.groupInvitation.createMany({
                data: invitees.map(({ id }) => ({ groupId, inviterId, inviteeId: id, message })),
                skipDuplicates: true,
            })
            if (count === 0) {
                throw new TRPCError({ code: "CONFLICT", message: "Everyone you picked is already in the group or invited" })
            }
            return { count }
        }),

    accept: protectedProcedure
        .input(z.object({ inviteId: z.string() }))
        .mutation(({ ctx, input }) => 
            ctx.db.$transaction(async (tx) => {
                const invite = await tx.groupInvitation.findFirst({
                    where: { id: input.inviteId, inviteeId: ctx.session.user.id }
                })
                
                if (!invite) {
                    throw new TRPCError({ code: "NOT_FOUND", message: "Invitation not found" });
                    }
                
                await tx.groupMember.upsert({
                    where: { groupId_userId: { groupId: invite.groupId, userId: ctx.session.user.id } },
                    create: { groupId: invite.groupId, userId: ctx.session.user.id },
                    update: {},
                })
                await tx.groupInvitation.deleteMany({ where: { id: invite.id } })

                const members = await getMembersIds(tx, invite.groupId, ctx.session.user.id)

                for (const member of members) {
                    await createDM(tx, invite.groupId, ctx.session.user.id, member)
                }
                await markGroupRead(tx, invite.groupId, ctx.session.user.id)

                return { groupId: invite.groupId}
            })),

    reject: protectedProcedure
        .input(z.object({ inviteId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const { count } = await ctx.db.groupInvitation.deleteMany({
                where: { id: input.inviteId, inviteeId: ctx.session.user.id }
            })

            if (count === 0) {
                throw new TRPCError({ code: "NOT_FOUND", message: "Invitation not found"})
            }    
    }),

    cancel: protectedProcedure
        .input(z.object({ inviteId: z.string() }))
        .mutation(async ({ ctx, input }) => {
            const invite = await ctx.db.groupInvitation.findFirst({
                where: { id: input.inviteId, inviterId: ctx.session.user.id }
            })

            if (!invite) {
                throw new TRPCError({ code: "NOT_FOUND", message: "Invitation not found" })
            }

            await ctx.db.groupInvitation.delete({
                where: { id: input.inviteId, inviterId: ctx.session.user.id }
            })
        }),

    myReceivedInvites: protectedProcedure.query(({ ctx }) => 
        ctx.db.groupInvitation.findMany({
            where: {inviteeId: ctx.session.user.id},
            select: {
                id: true,
                message: true,
                createdAt: true,
                group: { select: { id: true, name: true, imageKey: true, _count: { select: {members: true } } } },
                inviter: { select: { id: true, name: true, image: true}}
            },
            orderBy: { createdAt: "desc"}
        })
    ),

    mySentInvites: protectedProcedure.query(({ ctx}) => 
        ctx.db.groupInvitation.findMany({
            where: {inviterId: ctx.session.user.id},
            select: {
                id: true,
                message: true, 
                createdAt: true,
                group: { select: { id: true, name: true, imageKey: true } },
                invitee: { select: { id: true, name: true, image: true } }
            },
            orderBy: { createdAt: "desc" }
        })
    ),

})
