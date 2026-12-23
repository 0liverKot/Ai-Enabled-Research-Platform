import { useState, type FormEvent } from "react";
import TextField from "../../ui/TextField";
import { api } from "~/trpc/react";
import { primaryButton, secondaryButton } from "./buttonStyles";
import GroupDialog from "./GroupDialog";

type CreateGroupPopUpProps = {
    onClose: () => void;
};

const CreateGroupPopUp = ({ onClose }: CreateGroupPopUpProps) => {
    const utils = api.useUtils()
    const createMutation = api.group.create.useMutation({
        onSuccess: async () => {
            await utils.group.mine.invalidate()
            await utils.folder.masters.invalidate()
            onClose()
        },
    })

    const [groupName, setGroupName] = useState("")
    const [groupDescription, setGroupDescription] = useState("")
    const [nameError, setNameError] = useState<string | null>(null)

    const createGroup = (e: FormEvent) => {
        e.preventDefault()

        const trimmedName = groupName.trim()
        const trimmedDescription = groupDescription.trim()
        if (!trimmedName) {
            setNameError("Give the group a name")
            return
        }

        createMutation.mutate({
            name: trimmedName,
            description: trimmedDescription === "" ? undefined : trimmedDescription
        })
    }

    return (
        <GroupDialog title="Create a group" onClose={onClose}>
            <form noValidate onSubmit={createGroup} className="flex flex-col gap-1">
                <TextField
                    id="group-name"
                    label="Name"
                    className="font-medium"
                    maxLength={50}
                    autoFocus
                    error={nameError}
                    value={groupName}
                    onChange={(e) => {
                        setGroupName(e.target.value)
                        setNameError(null)
                    }}
                />
                <TextField
                    id="group-description"
                    label="Description (optional)"
                    className="font-medium"
                    multiline
                    maxLength={250}
                    value={groupDescription}
                    onChange={(e) => setGroupDescription(e.target.value)}
                />

                <p className="text-text-muted text-sm">
                    You can invite people from Invitations once the group exists. Group images are coming soon.
                </p>

                {createMutation.error && (
                    <p role="alert" className="mt-2 text-sm text-red-700">{createMutation.error.message}</p>
                )}

                <div className="mt-5 flex justify-end gap-2">
                    <button type="button" className={secondaryButton} onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className={primaryButton} disabled={createMutation.isPending}>
                        {createMutation.isPending ? "Creating" : "Create group"}
                    </button>
                </div>
            </form>
        </GroupDialog>
    );
};

export default CreateGroupPopUp;
