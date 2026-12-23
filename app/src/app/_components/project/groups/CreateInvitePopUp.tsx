import { useState } from "react";
import ImageSelect from "../../ui/ImageSelect";
import type { OverviewGroup } from "../home/GroupOverviewElement";
import { api } from "~/trpc/react";
import TextField from "../../ui/TextField";
import { primaryButton, secondaryButton } from "./buttonStyles";

const MAX_MESSAGE_LENGTH = 150;

type CreateInvitePopUpProps = {
    groups: OverviewGroup[];
    onClose: () => void;
    onSent: () => void;
}

const CreateInvitePopUp = ({ groups, onClose, onSent }: CreateInvitePopUpProps) => {
    const utils = api.useUtils()
    const inviteMutation = api.group.invite.useMutation({
        onSuccess: async () => {
            await utils.user.notInGroup.invalidate()
            await utils.group.mySentInvites.invalidate()
            onSent()
        },
    })

    const [selectedGroupOption, setSelectedGroupOption] = useState<string | null>(null)
    const [selectedUserOption, setSelectedUserOption] = useState<string | null>(null)
    const [message, setMessage] = useState("")

    const groupOptions = groups.map((group) => ({
        value: group.id,
        label: group.name,
        image: group.image ?? "/images/group-chat.png"
    }))

    const { data: users, error: usersError } = api.user.notInGroup.useQuery(
        { groupId: selectedGroupOption! },
        { enabled: selectedGroupOption !== null, retry: false } // locks selected users till you select a group
    )

    const userOptions = (users ?? []).map((user) => ({
        value: user.id,
        label: user.name,
        image: user.image ?? "/images/user.png"
    }))

    const sendInvite = () => {
        if(!selectedGroupOption || !selectedUserOption) return

        const trimmedMessage = message.trim()
        inviteMutation.mutate({
            groupId: selectedGroupOption,
            inviteeId: selectedUserOption,
            message: trimmedMessage === "" ? undefined : trimmedMessage
        })

    }

    const error = usersError ?? inviteMutation.error

    return (
        <div className="flex min-h-full flex-col">
            <div className="grid grid-cols-2 gap-4">
                <div className="min-w-0">
                    <span className="mb-1 block">Group</span>
                    <ImageSelect
                        className="relative"
                        placeholder="Choose a group"
                        value={selectedGroupOption}
                        options={groupOptions}
                        onChange={(value) => {
                            setSelectedGroupOption(value)
                            setSelectedUserOption(null) // previous user may already be in the new group
                        }}
                    />
                </div>

                <div className="min-w-0">
                    <span className="mb-1 block">Person</span>
                    <ImageSelect
                        className="relative"
                        placeholder={selectedGroupOption === null ? "Choose a group first" : "Choose a person"}
                        value={selectedUserOption}
                        options={userOptions}
                        onChange={(value) => setSelectedUserOption(value)}
                        disabled={selectedGroupOption === null || !!usersError}
                    />
                </div>
            </div>

            <TextField
                id="message"
                label="Message (optional)"
                className="mt-5"
                multiline
                rows={4}
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
            />
            <span className="text-text-muted self-end text-sm tabular-nums">
                {message.length}/{MAX_MESSAGE_LENGTH}
            </span>

            {error && <p role="alert" className="mt-2 text-sm text-red-700">{error.message}</p>}

            <div className="mt-auto flex justify-end gap-2 pt-4">
                <button type="button" className={`${secondaryButton} rounded-lg`} onClick={onClose}>
                    Back
                </button>
                <button
                    type="button"
                    className={`${primaryButton} rounded-lg`}
                    disabled={!selectedGroupOption || !selectedUserOption || inviteMutation.isPending}
                    onClick={sendInvite}
                >
                    {inviteMutation.isPending ? "Sending..." : "Send invite"}
                </button>
            </div>
        </div>
    )
}

export default CreateInvitePopUp
