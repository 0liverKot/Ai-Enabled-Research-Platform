type SeenMessage = { id: string; createdAt: Date; author: { id: string } };
type Reader = { user: { id: string; name: string }; lastReadAt: Date };

/** The user's newest message that someone else has seen, and who has seen it. */
export const getLastSeen = (messages: SeenMessage[], readers: Reader[], userId: string) => {
    const others = readers.filter((reader) => reader.user.id !== userId);

    for (const message of [...messages].reverse()) {
        if (message.author.id !== userId) continue;
        const names = others.filter((reader) => reader.lastReadAt >= message.createdAt).map(({ user }) => user.name);
        if (names.length > 0) return { messageId: message.id, names };
    }
    return null;
};

const MAX_NAMES = 3;

export const formatSeenBy = (names: string[]) => {
    const shown = names.slice(0, MAX_NAMES).join(", ");
    return names.length > MAX_NAMES ? `Seen by ${shown} and ${names.length - MAX_NAMES} more` : `Seen by ${shown}`;
};
