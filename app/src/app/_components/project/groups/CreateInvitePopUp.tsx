import { useState } from "react";
import { MAX_INVITE_MESSAGE_LENGTH } from "~/app/lib/groupLimits";
import ImageSelect from "../../ui/ImageSelect";
import type { OverviewGroup } from "../home/GroupOverviewElement";
import { api } from "~/trpc/react";
import TextField from "../../ui/TextField";
import { primaryButton, secondaryButton } from "./buttonStyles";
import InvitePeoplePicker, { type InvitePerson } from "./InvitePeoplePicker";

type CreateInvitePopUpProps = {
    groups: OverviewGroup[];
    onClose: () => void;
    onSent: () => void;
}

const CreateInvitePopUp = ({ groups, onClose, onSent }: CreateInvitePopUpProps) => {
    const [groupId, setGroupId] = useState<string | null>(null)
    const [invitees, setInvitees] = useState<InvitePerson[]>([])
    const [message, setMessage] = useState("")

    const utils = api.useUtils()
    const inviteMutation = api.group.invite.useMutation({
        onSuccess: async () => {
            await utils.group.mySentInvites.invalidate()
            onSent()
        },
    })
    const { data: group, isError } = api.group.get.useQuery({ groupId: groupId! }, { enabled: groupId !== null })

    const groupOptions = groups.map((option) => ({ value: option.id, label: option.name, image: option.image }))

    const getHint = () => {
        if (groupId === null) return "Choose a group first."
        if (isError) return "Couldn't load this group."
        if (group && !group.isAdmin) return "Only admins of this group can invite people."
        return "Search for someone to invite."
    }

    const sendInvites = () => {
        if (groupId === null || invitees.length === 0) return
        inviteMutation.mutate({
            groupId,
            inviteeIds: invitees.map(({ id }) => id),
            message: message.trim() || undefined,
        })
    }

    return (
        <div className="flex min-h-full flex-col">
            <div className="grid grid-cols-2 gap-6">
                <div className="flex min-w-0 flex-col">
                    <span className="mb-1 block">Group</span>
                    <ImageSelect
                        className="relative"
                        placeholder="Choose a group"
                        value={groupId}
                        options={groupOptions}
                        onChange={(value) => {
                            if (value === groupId) return
                            setGroupId(value)
                            setInvitees([]) // they may already be in the new group
                            inviteMutation.reset()
                        }}
                    />

                    <TextField
                        id="message"
                        label="Message (optional)"
                        className="mt-3 min-h-0 flex-1"
                        multiline
                        rows={3}
                        maxLength={MAX_INVITE_MESSAGE_LENGTH}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                    />
                    <span className="text-text-muted self-end text-sm tabular-nums">
                        {message.length}/{MAX_INVITE_MESSAGE_LENGTH}
                    </span>
                </div>

                <div className="min-w-0">
                    <InvitePeoplePicker
                        key={groupId}
                        label="People"
                        hint={getHint()}
                        groupId={groupId ?? undefined}
                        disabled={!group?.isAdmin}
                        selected={invitees}
                        onChange={(people) => {
                            setInvitees(people)
                            inviteMutation.reset()
                        }}
                    />
                </div>
            </div>

            <div className="mt-auto flex items-center justify-end gap-2 pt-4">
                {inviteMutation.error && (
                    <p role="alert" className="mr-auto min-w-0 pr-4 text-sm text-red-700">{inviteMutation.error.message}</p>
                )}
                <button type="button" className={`${secondaryButton} rounded-lg`} onClick={onClose}>
                    Back
                </button>
                <button
                    type="button"
                    className={`${primaryButton} rounded-lg`}
                    disabled={invitees.length === 0 || inviteMutation.isPending}
                    onClick={sendInvites}
                >
                    {inviteMutation.isPending ? "Sending..." : invitees.length > 1 ? `Send ${invitees.length} invites` : "Send invite"}
                </button>
            </div>
        </div>
    )
}

export default CreateInvitePopUp
