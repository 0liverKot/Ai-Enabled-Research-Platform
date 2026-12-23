"use client"

import { useState } from "react"
import CreateGroupButton from "../groups/CreateGroupButton"
import CreateGroupPopUp from "../groups/CreateGroupPopUp"
import GroupInvitationsButton from "../groups/GroupInvitationsButton"
import GroupOverviewElement, { type OverviewGroup } from "./GroupOverviewElement"
import GroupInvitationsPopUp from "../groups/GroupInvitationsPopUp"
import { useMyGroups } from "../groups/useMyGroups"
import { api } from "~/trpc/react"
import { getGroupImageUrl } from "~/app/lib/groupImage"

type GroupOverviewProps = {
    className?: string
}

const GroupOverview = ({ className }: GroupOverviewProps) => {
    const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false)
    const [isGroupInvitationsOpen, setIsGroupInvitationsOpen] = useState(false)

    const { data: receivedInvites } = api.group.myReceivedInvites.useQuery()
    const { groups: myGroups, isPending, isError } = useMyGroups()
    const groups: OverviewGroup[] = myGroups.map((group) => ({
        ...group,
        image: getGroupImageUrl(group) ?? "/images/group-chat.png",
    }))

    return (
        <section aria-labelledby="groups-heading" className={className}>
            <div className="flex min-h-10 flex-wrap items-center gap-2">
                <h2 id="groups-heading" className="mr-auto text-xl font-bold font-stretch-125%">Groups</h2>
                <GroupInvitationsButton
                    count={receivedInvites?.length ?? 0}
                    onClick={() => setIsGroupInvitationsOpen(true)}
                />
                <CreateGroupButton onClick={() => setIsCreateGroupOpen(true)} />
            </div>

            <div className="mt-3 border-t">
                {groups.map((group) => (
                    <GroupOverviewElement key={group.id} group={group} />
                ))}

                {groups.length === 0 && (
                    <div className="py-6">
                        {isPending && <p className="text-text-muted">Loading groups</p>}
                        {isError && <p>{"Couldn't load your groups. Reload the page to try again."}</p>}
                        {!isPending && !isError && (
                            <>
                                <p className="text-text-accent text-3xl leading-9 font-extrabold tracking-tight font-stretch-115%">
                                    Start with a group
                                </p>
                                <p className="text-text-muted mt-2 max-w-[48ch]">
                                    A group gives your team a shared chat, files and gantt chart. Create one, or accept
                                    an invitation from someone else.
                                </p>
                            </>
                        )}
                    </div>
                )}
            </div>

            {isCreateGroupOpen && (
                <CreateGroupPopUp onClose={() => setIsCreateGroupOpen(false)} />
            )}

            {isGroupInvitationsOpen && (
                <GroupInvitationsPopUp groups={groups} onClose={() => setIsGroupInvitationsOpen(false)} />
            )}
        </section>
    )
}

export default GroupOverview
