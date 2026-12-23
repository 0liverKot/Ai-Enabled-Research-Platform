"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "~/trpc/react";
import { CloseIcon } from "../Icons";
import { useDismiss } from "./useDismiss";
import ReceivedInviteRow from "./ReceivedInviteRow";
import CreateInviteButton from "./CreateInviteButton";
import CreateInvitePopUp from "./CreateInvitePopUp";
import type { OverviewGroup } from "../home/GroupOverviewElement";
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

    const ref = useRef<HTMLDivElement>(null)

    const [activeTab, setActiveTab] = useState<InvitationsTab>("received");
    const [isCreateInviteOpen, setIsCreateInviteOpen] = useState(false)

    const received = api.group.myReceivedInvites.useQuery()
    const sent = api.group.mySentInvites.useQuery()
    const active = activeTab === "received" ? received : sent

    const closeCreateInvite = () => setIsCreateInviteOpen(false)

    useDismiss(ref, isCreateInviteOpen ? closeCreateInvite : onClose)

    // rendered in body, outside the home page's own font
    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div ref={ref} className="relative flex h-1/2 min-h-[32rem] w-1/2 flex-col overflow-hidden rounded-xl bg-primary-main p-10 pt-12 shadow-xl">
                <div aria-hidden="true" className="bg-accent-main absolute inset-x-0 top-0 h-4" />
                <div className="flex items-center justify-between gap-4 border-b">
                    {isCreateInviteOpen ? (
                        <h2 className="pb-3 text-xl font-semibold">Invite someone</h2>
                    ) : (
                        <div role="tablist" aria-label="Invitations" className="flex gap-6 self-end">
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
                                        className={`focus-visible:outline-accent-main -mb-px flex items-center gap-2 border-b-3 pb-3 text-xl font-semibold focus-visible:outline-2 ${
                                            isActive
                                                ? "border-accent-main"
                                                : "text-text-muted hover:text-text-main border-transparent"
                                        }`}
                                    >
                                        {tab.label}
                                        {count > 0 && (
                                            <span
                                                className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-sm tabular-nums ${
                                                    tab.id === "received" ? "bg-signal text-ink" : "bg-primary-tertiary text-text-main"
                                                }`}
                                            >
                                                {count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="flex items-center gap-2 pb-3">
                        {!isCreateInviteOpen && groups.length > 0 && (
                            <CreateInviteButton onClick={() => setIsCreateInviteOpen(true)} />
                        )}
                        <button
                            type="button"
                            aria-label="Close"
                            onClick={onClose}
                            className="text-text-muted hover:bg-primary-tertiary/60 hover:text-text-main focus-visible:outline-accent-main flex h-10 w-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-2"
                        >
                            <CloseIcon />
                        </button>
                    </div>
                </div>

                {isCreateInviteOpen ? (
                    <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
                        <CreateInvitePopUp
                            groups={groups}
                            onClose={closeCreateInvite}
                            onSent={() => {
                                setActiveTab("sent")
                                closeCreateInvite()
                            }}
                        />
                    </div>
                ) : (
                    <div
                        key={activeTab}
                        role="tabpanel"
                        id="invitations-panel"
                        aria-labelledby={`invitations-tab-${activeTab}`}
                        className="-mr-6 mt-5 min-h-0 flex-1 overflow-y-auto pr-6"
                    >
                        {active.isPending && <p className="text-text-muted">Loading invitations...</p>}
                        {active.error && <p role="alert" className="text-red-700">{"Couldn't load invitations."}</p>}
                        {active.data?.length === 0 && (
                            <p className="text-text-muted">
                                {activeTab === "received"
                                    ? "No invitations right now. When someone invites you to a group, it shows up here."
                                    : "No invites waiting for a reply."}
                            </p>
                        )}
                        <ul>
                            {activeTab === "received"
                                ? received.data?.map((invite) => <ReceivedInviteRow key={invite.id} invite={invite} />)
                                : sent.data?.map((invite) => <SentInviteRow key={invite.id} invite={invite} />)}
                        </ul>
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
};

export default GroupInvitationsPopUp;
