import { useRouter } from "next/navigation"
import type { RouterOutputs } from "~/trpc/react"
import { api } from "~/trpc/react"
import { primaryButton, secondaryButton } from "./buttonStyles"
import InviteRow from "./InviteRow"

type ReceivedInvite = RouterOutputs["group"]["myReceivedInvites"][number]

type ReceivedInviteRowProps = {
    invite: ReceivedInvite
}

const ReceivedInviteRow = ({invite}: ReceivedInviteRowProps) => {

    const router = useRouter()
    const utils = api.useUtils()
    
    const accept = api.group.accept.useMutation({
        onSuccess: async () => {
            await utils.group.myReceivedInvites.invalidate()
            await utils.group.mine.invalidate()
            await utils.folder.masters.invalidate()
            router.refresh()
        }
    })

    const decline = api.group.reject.useMutation({
        onSuccess: async () => {
            await utils.group.myReceivedInvites.invalidate()
            router.refresh()
        }
    })

    const isBusy = accept.isPending || decline.isPending
    const memberCount = invite.group._count.members

    return (
        <InviteRow
            person={invite.inviter}
            lead="invited you to join"
            groupName={invite.group.name}
            details={`${memberCount} ${memberCount === 1 ? "member" : "members"}`}
            message={invite.message}
            createdAt={invite.createdAt}
            error={(accept.error ?? decline.error)?.message}
        >
            <button
                type="button"
                className={`${primaryButton} rounded-lg`}
                disabled={isBusy}
                onClick={() => accept.mutate({ inviteId: invite.id })}
            >
                {accept.isPending ? "Joining..." : "Accept"}
            </button>
            <button
                type="button"
                className={`${secondaryButton} rounded-lg`}
                disabled={isBusy}
                onClick={() => decline.mutate({ inviteId: invite.id })}
            >
                {decline.isPending ? "Declining..." : "Decline"}
            </button>
        </InviteRow>
    )
}

export default ReceivedInviteRow
