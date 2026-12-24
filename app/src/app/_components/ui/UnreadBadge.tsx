type UnreadBadgeProps = {
    count: number;
};

const UnreadBadge = ({ count }: UnreadBadgeProps) => {
    if (count === 0) return null;

    return (
        <span className="bg-signal text-ink inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-bold">
            {count > 99 ? "99+" : count}
            <span className="sr-only"> unread</span>
        </span>
    );
};

export default UnreadBadge;
