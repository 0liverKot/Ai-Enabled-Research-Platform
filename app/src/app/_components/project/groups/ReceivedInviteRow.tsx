import { useRouter } from "next/navigation"
import { timeAgo } from "~/app/lib/time"
import type { RouterOutputs } from "~/trpc/react"
import { api } from "~/trpc/react"

type ReceivedInvite = RouterOutputs["group"]["myReceivedInvites"][number]

type InviteRowProps = {
    invite: ReceivedInvite
}

const ReceivedInviteRow = ({invite}: InviteRowProps) => {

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

    return (
        <div className="flex bg-primary-secondary border rounded-xl gap-8 items-center mb-4">
            <div className="flex border-r pr-2 p-4 flex-col gap-1 justify-center items-center">
                <span>{invite.inviter.name}</span>
                <img 
                    src={invite.inviter.image ?? "/images/user.png"}
                    className="h-10 w-10 shrink-0 rounded-full object-cover"    
                />
            </div>

            <div className="flex flex-col pt-1 gap-2 items-left">
                <div className="flex gap-2 items-center">
                    <span className="text-xl">{invite.group.name}</span>
                    <span className="text-xs text-text-muted">{timeAgo(invite.createdAt)}</span>
                </div>
                <span className="text-xs text-text-muted">{invite.message ?? "We would like you to join our group!"}</span>
            </div>

            <button 
            className="bg-accent-main text-text-accent-secondary rounded-xl border h-10 w-1/5 hover:scale-105 hover:bg-accent-secondary"
            disabled={accept.isPending || decline.isPending}
            onClick={() => accept.mutate({ inviteId: invite.id })}>
                {accept.isPending ? "Joining...": "Accept"}
            </button>

            {accept.error && (
                <span className="text-xs text-red-500">{accept.error.message}</span>
            )}
            
            <button 
            className="bg-red-400 rounded-xl border h-10 w-1/5 hover:scale-105 hover:bg-red-500"
            disabled={accept.isPending || decline.isPending}
            onClick={() => decline.mutate({ inviteId: invite.id })}>
                {decline.isPending ? "Declining...": "Decline"}
            </button>
        
            {decline.error && (
                <span className="text-xs text-red-500">{decline.error.message}</span>
            )}
        </div>
    )
}

export default ReceivedInviteRow
