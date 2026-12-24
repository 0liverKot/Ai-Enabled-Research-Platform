"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import UnreadBadge from "../../ui/UnreadBadge";

type ChatBarOptionProps = {
    label: string;
    // what sits before the label: "#" for channels, an avatar for DMs
    leading?: ReactNode;
    href?: string;
    unread?: number;
};

const ChatBarOption = ({ label, leading, href, unread = 0 }: ChatBarOptionProps) => {
    const pathname = usePathname();
    const active = href !== undefined && pathname === href;

    // the open chat marks its own messages as read
    const shownUnread = active ? 0 : unread;

    const content = (
        <>
            {leading && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                    {leading}
                </span>
            )}
            <span className={`mr-auto truncate ${shownUnread > 0 ? "text-text-inverted font-bold" : ""}`}>{label}</span>
            <UnreadBadge count={shownUnread} />
        </>
    );

    const base = "flex min-h-9 w-full items-center gap-2 py-1 pr-5 pl-4 text-left";

    if (!href) {
        return (
            <div className={`${base} text-plate-muted cursor-default`} data-tooltip="Coming soon">
                {content}
            </div>
        );
    }

    return (
        <Link
            href={href}
            aria-current={active ? "page" : undefined}
            className={`${base} outline-offset-[-3px] focus-visible:outline-2 ${
                active
                    ? "bg-signal text-ink focus-visible:outline-ink font-semibold [clip-path:polygon(0_0,calc(100%-12px)_0,100%_50%,calc(100%-12px)_100%,0_100%)]"
                    : "text-plate-muted hover:bg-plate-elapsed hover:text-text-inverted focus-visible:outline-signal"
            }`}
        >
            {content}
        </Link>
    );
};

export default ChatBarOption;
