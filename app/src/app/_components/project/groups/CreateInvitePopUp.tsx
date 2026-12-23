import { useState } from "react";
import ImageSelect from "../../ui/ImageSelect";
import type { OverviewGroup } from "../home/GroupOverviewElement";
import { api } from "~/trpc/react";
import TextField from "../../ui/TextField";
import { primaryButton, secondaryButton } from "./buttonStyles";

type CreateInvitePopUpProps = {
    className?: string;
    groups: OverviewGroup[];
    onClose: () => void;
    onSent: () => void;
}

const CreateInvitePopUp = ({ className, groups, onClose, onSent }: CreateInvitePopUpProps) => {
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
        image: group.image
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
        <div className={className}>
            <div className="grid gap-4 sm:grid-cols-2">
                <div>
                    <span className="mb-1 block font-medium">Group</span>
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

                <div>
                    <span className="mb-1 block font-medium">Person</span>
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
                className="mt-4 font-medium"
                multiline
                rows={3}
                maxLength={150}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
            />

            {error && <p role="alert" className="text-sm text-red-700">{error.message}</p>}

            <div className="mt-4 flex justify-end gap-2">
                <button type="button" className={secondaryButton} onClick={onClose}>
                    Back
                </button>
                <button
                    type="button"
                    className={primaryButton}
                    disabled={!selectedGroupOption || !selectedUserOption || inviteMutation.isPending}
                    onClick={sendInvite}
                >
                    {inviteMutation.isPending ? "Sending" : "Send invitation"}
                </button>
            </div>
        </div>
    )
}

export default CreateInvitePopUp
