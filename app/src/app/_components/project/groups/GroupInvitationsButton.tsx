"use client"

import { EnvelopeIcon } from "../Icons"
import { secondaryButton } from "./buttonStyles"

type GroupInvitationsButtonProps = {
    count: number
    onClick?: () => void
}

const GroupInvitationsButton = ({ count, onClick }: GroupInvitationsButtonProps) => {
    return (
        <button type="button" className={secondaryButton} onClick={onClick}>
            {count > 0 ? (
                <span className="bg-signal text-ink -ml-2 flex h-6 min-w-6 items-center justify-center px-1 font-bold">
                    {count}
                </span>
            ) : (
                <EnvelopeIcon className="h-4 w-4" />
            )}
            {count === 1 ? "Invitation" : "Invitations"}
        </button>
    )
}

export default GroupInvitationsButton
