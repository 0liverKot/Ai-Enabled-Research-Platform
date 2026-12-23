import { useRouter } from "next/navigation"
import type { RouterOutputs } from "~/trpc/react"
import { api } from "~/trpc/react"
import { secondaryButton } from "./buttonStyles"
import InviteRow from "./InviteRow"

type SentInvite = RouterOutputs["group"]["mySentInvites"][number]

type SentInviteRowProps = {
    invite: SentInvite
}

const SentInviteRow = ({invite}: SentInviteRowProps) => {

    const router = useRouter()
    const utils = api.useUtils()
    
    const cancel = api.group.cancel.useMutation({
        onSuccess: async () => {
            await utils.group.mySentInvites.invalidate()
            router.refresh()
        }
    })

    return (
        <InviteRow
            groupName={invite.group.name}
            person={`To ${invite.invitee.name}`}
            message={invite.message}
            createdAt={invite.createdAt}
            error={cancel.error?.message}
        >
            <button
                type="button"
                className={secondaryButton}
                disabled={cancel.isPending}
                onClick={() => cancel.mutate({ inviteId: invite.id })}
            >
                {cancel.isPending ? "Cancelling" : "Cancel"}
            </button>
        </InviteRow>
    )
}

export default SentInviteRow
