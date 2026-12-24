import type { Prisma } from "generated/prisma";
import { EventEmitter } from "node:events";

export const messageSelect = {
    id: true,
    content: true,
    createdAt: true,
    channelId: true,
    author: { select: { id: true, name: true, image: true } }
} satisfies Prisma.MessageSelect

export type ChatMessage = Prisma.MessageGetPayload<{ select: typeof messageSelect }>

// who can see the message
export type MessageAudience = { groupId: string; isDM: boolean; userOneId: string | null; userTwoId: string | null }

export type ChannelReader = { user: { id: string; name: string }; lastReadAt: Date }

type Events = {
    message: [message: ChatMessage, audience: MessageAudience]
    read: [channelId: string, reader: ChannelReader]
}

export const bus = new EventEmitter<Events>();
bus.setMaxListeners(0)