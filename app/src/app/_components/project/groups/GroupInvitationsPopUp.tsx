"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import ReceivedInviteRow from "./ReceivedInviteRow";
import CreateInviteButton from "./CreateInviteButton";
import CreateInvitePopUp from "./CreateInvitePopUp";
import type { OverviewGroup } from "../home/GroupOverviewElement";
import GroupDialog from "./GroupDialog";
import SentInviteRow from "./SentInviteRow";

type GroupInvitationsPopUpProps = {
    groups: OverviewGroup[],
    onClose: () => void;
};

type InvitationsTab = "received" | "sent";

const tabs: { id: InvitationsTab; label: string }[] = [
    { id: "received", label: "Received" },
    { id: "sent", label: "Sent" },
];

const GroupInvitationsPopUp = ({ groups, onClose }: GroupInvitationsPopUpProps) => {
    const [activeTab, setActiveTab] = useState<InvitationsTab>("received");
    const [isCreateInviteOpen, setIsCreateInviteOpen] = useState(false)

    const received = api.group.myReceivedInvites.useQuery()
    const sent = api.group.mySentInvites.useQuery()
    const active = activeTab === "received" ? received : sent

    if (isCreateInviteOpen) {
        return (
            <GroupDialog key="create" title="Invite someone" onClose={onClose}>
                <CreateInvitePopUp
                    groups={groups}
                    onClose={() => setIsCreateInviteOpen(false)}
                    onSent={() => {
                        setActiveTab("sent")
                        setIsCreateInviteOpen(false)
                    }}
                />
            </GroupDialog>
        )
    }

    return (
        <GroupDialog key="list" title="Invitations" onClose={onClose}>
            <div className="flex items-end justify-between border-b">
                <div role="tablist" aria-label="Invitations" className="flex gap-6">
                    {tabs.map((tab) => {
                        const isActive = tab.id === activeTab;
                        const count = (tab.id === "received" ? received : sent).data?.length ?? 0;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                id={`invitations-tab-${tab.id}`}
                                aria-selected={isActive}
                                aria-controls="invitations-panel"
                                onClick={() => setActiveTab(tab.id)}
                                className={`focus-visible:outline-accent-main -mb-px border-b-4 pb-2 font-semibold focus-visible:outline-2 ${
                                    isActive ? "border-accent-main" : "text-text-muted hover:text-text-main border-transparent"
                                }`}
                            >
                                {tab.label} {count > 0 && count}
                            </button>
                        );
                    })}
                </div>
                {groups.length > 0 && (
                    <div className="pb-2">
                        <CreateInviteButton onClick={() => setIsCreateInviteOpen(true)} />
                    </div>
                )}
            </div>

            <div
                role="tabpanel"
                id="invitations-panel"
                aria-labelledby={`invitations-tab-${activeTab}`}
                className="max-h-[50vh] min-h-48 overflow-y-auto"
            >
                {active.isPending && <p className="text-text-muted py-6">Loading invitations</p>}
                {active.error && <p className="py-6">{"Couldn't load invitations."}</p>}
                {active.data?.length === 0 && (
                    <p className="text-text-muted py-6">
                        {activeTab === "received" ? "No invitations waiting for you." : "No pending invitations sent."}
                    </p>
                )}
                <ul>
                    {activeTab === "received"
                        ? received.data?.map((invite) => <ReceivedInviteRow key={invite.id} invite={invite} />)
                        : sent.data?.map((invite) => <SentInviteRow key={invite.id} invite={invite} />)}
                </ul>
            </div>
        </GroupDialog>
    );
};

export default GroupInvitationsPopUp;
