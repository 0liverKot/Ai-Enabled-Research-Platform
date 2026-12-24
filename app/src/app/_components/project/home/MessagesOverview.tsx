"use client";

import Link from "next/link";
import { timeAgo } from "~/app/lib/time";
import { api, type RouterOutputs } from "~/trpc/react";
import PersonAvatar from "../../ui/PersonAvatar";
import UnreadBadge from "../../ui/UnreadBadge";
import { useMessageActivity } from "../chat/useMessageActivity";

type Conversation = RouterOutputs["channel"]["recentDms"][number];

type MessagesOverviewProps = {
    className?: string;
};

const MessagesOverview = ({ className }: MessagesOverviewProps) => {
    const { data: conversations, isPending, isError } = api.channel.recentDms.useQuery();
    useMessageActivity();

    return (
        <section aria-labelledby="messages-heading" className={className}>
            <div className="flex h-10 items-center">
                <h2 id="messages-heading" className="text-xl font-bold font-stretch-125%">
                    Messages
                </h2>
            </div>

            {conversations && conversations.length > 0 ? (
                <ul className="mt-3 border-t">
                    {conversations.map((conversation) => (
                        <li key={conversation.id} className="border-b">
                            <ConversationRow conversation={conversation} />
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="mt-3 border-t pt-4">
                    {isPending && <p className="text-text-muted">Loading messages</p>}
                    {isError && <p>{"Couldn't load your messages. Reload the page to try again."}</p>}
                    {!isPending && !isError && (
                        <>
                            <p className="font-semibold">No conversations yet</p>
                            <p className="text-text-muted mt-1 max-w-[40ch] text-sm">
                                Direct messages with the people in your groups will show up here.
                            </p>
                        </>
                    )}
                </div>
            )}
        </section>
    );
};

const ConversationRow = ({ conversation }: { conversation: Conversation }) => {
    const { id, group, otherUser, lastMessage, unread } = conversation;
    const preview = `${lastMessage.isOwn ? "You: " : ""}${lastMessage.content}`;

    return (
        <Link
            href={`/project/chat/${group.id}/${id}`}
            className="hover:bg-primary-tertiary/50 focus-visible:outline-accent-main grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 focus-visible:outline-2"
        >
            <div className="relative">
                <PersonAvatar person={otherUser} className="h-10 w-10 text-sm" />
                {unread > 0 && (
                    <span className="ring-primary-main absolute -top-1.5 left-6 flex rounded-full ring-2">
                        <UnreadBadge count={unread} />
                    </span>
                )}
            </div>
            <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                    <h3 className="max-w-[70%] shrink-0 truncate font-bold" data-tooltip={otherUser.name}>
                        {otherUser.name}
                    </h3>
                    <span className="text-text-muted min-w-0 truncate text-xs" data-tooltip={group.name}>
                        {group.name}
                    </span>
                </div>
                <p className={`truncate text-sm ${unread > 0 ? "font-semibold" : "text-text-muted"}`} data-tooltip={preview}>
                    {preview}
                </p>
            </div>
            {/* the server's clock and locale can differ from the browser's */}
            <time
                dateTime={lastMessage.createdAt.toISOString()}
                suppressHydrationWarning
                className="text-text-muted self-start pt-1 text-xs whitespace-nowrap"
            >
                {timeAgo(lastMessage.createdAt)}
            </time>
        </Link>
    );
};

export default MessagesOverview;
