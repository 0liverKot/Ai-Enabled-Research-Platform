"use client";

import { api, type RouterOutputs } from "~/trpc/react";
import PersonAvatar from "../../ui/PersonAvatar";
import { GanttIcon, MessagesIcon } from "../Icons";
import ChatBarOption from "./ChatBarOption";
import ChatGroupImage from "./ChatGroupImage";
import ExpandableList from "./ExpandableList";
import { useMessageActivity } from "./useMessageActivity";

type SideBarGroup = NonNullable<RouterOutputs["group"]["get"]>;
type SideBarChannel = RouterOutputs["channel"]["list"][number];
type SideBarDM = RouterOutputs["channel"]["dms"][number];

type ChatSideBarProps = {
    group: SideBarGroup;
    channels: SideBarChannel[];
    dms: SideBarDM[];
};

// placeholders until agents exist
const PLACEHOLDER_AGENTS = ["Research Assistant", "Literature Reviewer"];

const ChatSideBar = ({ group, channels, dms }: ChatSideBarProps) => {
    const { data: unreadCounts } = api.channel.unreadCounts.useQuery({ groupId: group.id });
    useMessageActivity();

    return (
        <aside className="bg-plate font-gauge text-text-inverted flex h-full w-64 shrink-0 flex-col">
            <header className="border-plate-line border-b p-4">
                <ChatGroupImage group={group} />
                <h2 className="mt-3 line-clamp-2 text-2xl leading-7 font-extrabold tracking-tight break-words font-stretch-115%">{group.name}</h2>
                {group.description && (
                    <p className="text-plate-muted mt-1 line-clamp-2 text-sm">{group.description}</p>
                )}
            </header>

            <nav className="scrollbar-none flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto py-3">
                <ChatBarOption
                    label="Gantt Chart"
                    href={`/project/chat/${group.id}/gantt`}
                    leading={<GanttIcon />}
                />

                <ExpandableList label="Channels">
                    {channels.map((channel) => (
                        <ChatBarOption
                            key={channel.id}
                            label={channel.name}
                            leading="#"
                            href={`/project/chat/${group.id}/${channel.id}`}
                            unread={unreadCounts?.[channel.id]}
                        />
                    ))}
                </ExpandableList>

                <ExpandableList label="Direct Messages">
                    {dms.length > 0 ? (
                        dms.map((dm) => (
                            <ChatBarOption
                                key={dm.id}
                                label={dm.otherUser.name}
                                href={`/project/chat/${group.id}/${dm.id}`}
                                unread={unreadCounts?.[dm.id]}
                                leading={
                                    <PersonAvatar person={dm.otherUser} className="h-6 w-6 text-[10px]" />
                                }
                            />
                        ))
                    ) : (
                        <span className="text-plate-muted block px-4 py-2 text-sm">No one else is here yet</span>
                    )}
                </ExpandableList>

                <ExpandableList label="Agents">
                    {PLACEHOLDER_AGENTS.map((agent) => (
                        <ChatBarOption
                            key={agent}
                            label={agent}
                            leading={<MessagesIcon />}
                        />
                    ))}
                </ExpandableList>
            </nav>
        </aside>
    );
};

export default ChatSideBar;
