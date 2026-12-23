import Link from "next/link";

export type Conversation = {
    id: string;
    name: string;
    lastMessage: string;
    time: string;
    unread: number;
    href?: string;
};

type MessagesOverviewProps = {
    className?: string;
    conversations: Conversation[];
    isPreview?: boolean;
};

const MessagesOverview = ({ className, conversations, isPreview = false }: MessagesOverviewProps) => {
    return (
        <section aria-labelledby="messages-heading" className={className}>
            <div className="flex h-10 items-center gap-3">
                <h2 id="messages-heading" className="text-xl font-bold font-stretch-125%">
                    Messages
                </h2>
                {isPreview && conversations.length > 0 && (
                    <span className="text-text-muted border px-1.5 text-xs" title="Sample conversations">
                        Preview
                    </span>
                )}
            </div>

            {conversations.length > 0 ? (
                <ul className="mt-3 border-t">
                    {conversations.map((conversation) => (
                        <li key={conversation.id} className="border-b">
                            {conversation.href ? (
                                <Link
                                    href={conversation.href}
                                    className="hover:bg-primary-tertiary/50 focus-visible:outline-accent-main block focus-visible:outline-2"
                                >
                                    <ConversationRow conversation={conversation} />
                                </Link>
                            ) : (
                                <ConversationRow conversation={conversation} />
                            )}
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="mt-3 border-t pt-4">
                    <p className="font-semibold">No conversations yet</p>
                    <p className="text-text-muted mt-1 max-w-[40ch] text-sm">
                        Direct messages with the people in your groups will show up here.
                    </p>
                </div>
            )}
        </section>
    );
};

const ConversationRow = ({ conversation: { name, lastMessage, time, unread } }: { conversation: Conversation }) => {
    return (
        <div className="grid min-h-16 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5">
            {unread > 0 ? (
                <span className="bg-signal text-ink flex h-7 items-center justify-center text-sm font-bold">
                    {unread}
                    <span className="sr-only"> unread</span>
                </span>
            ) : (
                <span aria-hidden="true" className="bg-primary-tertiary mx-auto h-px w-3" />
            )}
            <div className="min-w-0">
                <h3 className={`truncate ${unread > 0 ? "font-bold" : "font-medium"}`}>{name}</h3>
                <p className={`truncate text-sm ${unread > 0 ? "" : "text-text-muted"}`} title={lastMessage}>
                    {lastMessage}
                </p>
            </div>
            <span className="text-text-muted self-start pt-1 text-xs whitespace-nowrap">{time}</span>
        </div>
    );
};

export default MessagesOverview;
