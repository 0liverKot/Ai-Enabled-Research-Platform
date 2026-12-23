"use client";

import { usePathname } from "next/navigation";
import { useMyGroups } from "./groups/useMyGroups";
import { CalendarIcon, FolderIcon, GroupsIcon, HomeIcon, MessagesIcon } from "./Icons";
import MainSideBarElement from "./MainSideBarElement";

const PAGES = [
    { label: "Home", href: "/project/home", Icon: HomeIcon },
    { label: "Group chats", href: "/project/chat", Icon: GroupsIcon },
    { label: "Messages", href: "/project/messages", Icon: MessagesIcon },
    { label: "Calendar", href: "/project/calendar", Icon: CalendarIcon },
    { label: "Files", href: "/project/files", Icon: FolderIcon },
];

// fixed heights let the marker position be computed without measuring the DOM
const PADDING_TOP = 12;
const PAGE_HEIGHT = 60;
const GROUP_HEIGHT = 48;
const GROUPS_HEADING_HEIGHT = 48;
const GROUPS_TOP = PADDING_TOP + PAGES.length * PAGE_HEIGHT + GROUPS_HEADING_HEIGHT;

const isWithin = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

const MainSideBarNav = () => {
    const pathname = usePathname();
    const { groups } = useMyGroups();

    const groupIndex = groups.findIndex((group) => isWithin(pathname, `/project/chat/${group.id}`));
    // an open group is marked on its own entry instead of on "Group chats"
    const pageIndex = groupIndex === -1 ? PAGES.findIndex((page) => isWithin(pathname, page.href)) : -1;

    const getMarker = () => {
        if (groupIndex !== -1) return { top: GROUPS_TOP + groupIndex * GROUP_HEIGHT, height: GROUP_HEIGHT };
        if (pageIndex !== -1) return { top: PADDING_TOP + pageIndex * PAGE_HEIGHT, height: PAGE_HEIGHT };
        return null;
    };
    const marker = getMarker();

    return (
        <nav aria-label="Main" className="scrollbar-none min-h-0 flex-1 overflow-y-auto">
            <div className="relative min-h-full pb-3" style={{ paddingTop: PADDING_TOP }}>
                <span
                    aria-hidden="true"
                    className="ruler-y text-plate-line absolute right-0 bottom-0 w-1.5 [--ruler-step:12px]"
                    style={{ top: PADDING_TOP }}
                />
                <span
                    aria-hidden="true"
                    className="ruler-y text-plate-muted absolute right-0 w-3 [--ruler-step:60px]"
                    style={{ top: PADDING_TOP, height: PAGES.length * PAGE_HEIGHT + 1 }}
                />

                {marker && (
                    <span
                        aria-hidden="true"
                        className="bg-signal absolute inset-x-0 [clip-path:polygon(0_0,calc(100%-14px)_0,100%_50%,calc(100%-14px)_100%,0_100%)] motion-safe:transition-[top,height] motion-safe:duration-300 motion-safe:ease-out"
                        style={marker}
                    />
                )}

                <ul>
                    {PAGES.map(({ label, href, Icon }, index) => (
                        <li key={href} style={{ height: PAGE_HEIGHT }}>
                            <MainSideBarElement href={href} active={index === pageIndex}>
                                <Icon className="h-5.5 w-5.5" />
                                <span className="text-xs font-medium font-stretch-90%">{label}</span>
                            </MainSideBarElement>
                        </li>
                    ))}
                </ul>

                {groups.length > 0 && (
                    <>
                        <h2
                            className="text-plate-muted flex items-end pb-2 pl-3 text-xs"
                            style={{ height: GROUPS_HEADING_HEIGHT }}
                        >
                            Your groups
                        </h2>
                        <ul>
                            {groups.map((group, index) => (
                                <li key={group.id} style={{ height: GROUP_HEIGHT }}>
                                    <MainSideBarElement
                                        href={`/project/chat/${group.id}`}
                                        active={index === groupIndex}
                                        align="start"
                                    >
                                        <span
                                            title={group.name}
                                            className="line-clamp-2 text-[13px] leading-4 font-semibold break-words font-stretch-75%"
                                        >
                                            {group.name}
                                        </span>
                                    </MainSideBarElement>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </nav>
    );
};

export default MainSideBarNav;
