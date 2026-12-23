import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { MAX_GROUP_DESCRIPTION_LENGTH, MAX_GROUP_NAME_LENGTH } from "~/app/lib/groupLimits";
import PopUpCloseButton from "../../ui/PopUpCloseButton";
import TextField from "../../ui/TextField";
import { api } from "~/trpc/react";
import { primaryButton, secondaryButton } from "./buttonStyles";
import GroupImagePicker from "./GroupImagePicker";
import InvitePeoplePicker, { type InvitePerson } from "./InvitePeoplePicker";
import { useDismiss } from "./useDismiss";
import { useGroupImageUpload } from "./useGroupImageUpload";

type CreateGroupPopUpProps = {
    onClose: () => void;
};

const CreateGroupPopUp = ({ onClose }: CreateGroupPopUpProps) => {
    const ref = useRef<HTMLDivElement>(null)

    const [name, setName] = useState("")
    const [description, setDescription] = useState("")
    const [image, setImage] = useState<Blob | null>(null)
    const [invitees, setInvitees] = useState<InvitePerson[]>([])
    const [hasImageFailed, setHasImageFailed] = useState(false)

    const utils = api.useUtils()
    const uploadImage = useGroupImageUpload()
    const createMutation = api.group.create.useMutation({
        onSuccess: async ({ id }) => {
            const isImageSaved = image === null || (await uploadImage(id, image).then(() => true, () => false))
            await Promise.all([
                utils.group.mine.invalidate(),
                // invalidating wouldn't refetch it while the invitations popup is closed
                utils.group.mySentInvites.prefetch(undefined, { staleTime: 0 }),
                utils.folder.masters.invalidate(),
            ])
            if (isImageSaved) onClose()
            else setHasImageFailed(true)
        },
    })

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        if (!name.trim() || createMutation.isPending || hasImageFailed) return

        createMutation.mutate({
            name: name.trim(),
            description: description.trim() || undefined,
            inviteeIds: invitees.map(({ id }) => id),
        })
    }

    useDismiss(ref, onClose)

    // rendered in body, outside the home page's own font
    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-labelledby="create-group-title"
                className="bg-primary-main flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl shadow-xl"
            >
                <div aria-hidden="true" className="bg-accent-main h-4 shrink-0" />

                <div className="mx-10 mt-6 flex shrink-0 items-center justify-between border-b pb-3">
                    <h2 id="create-group-title" className="text-xl font-semibold">Create a group</h2>
                    <PopUpCloseButton onClick={onClose} />
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
                    <div className="min-h-0 overflow-y-auto px-10 pt-5">
                        <fieldset
                            disabled={createMutation.isPending || hasImageFailed}
                            className="min-w-0"
                        >
                            <div className="flex gap-6">
                                <GroupImagePicker image={image} onChange={setImage} />

                                <div className="min-w-0 flex-1">
                                    <TextField
                                        id="group-name"
                                        label="Name"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        maxLength={MAX_GROUP_NAME_LENGTH}
                                        autoComplete="off"
                                        required
                                        autoFocus
                                    />
                                    <TextField
                                        id="group-description"
                                        label="Description (optional)"
                                        className="mt-2"
                                        multiline
                                        rows={3}
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        maxLength={MAX_GROUP_DESCRIPTION_LENGTH}
                                    />
                                </div>
                            </div>

                            <div className="mt-3">
                                <InvitePeoplePicker
                                    label="Invite people (optional)"
                                    hint="Search for someone to invite. They'll get an invitation once the group is created."
                                    selected={invitees}
                                    onChange={setInvitees}
                                />
                            </div>
                        </fieldset>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-2 px-10 pt-5 pb-8">
                        {(createMutation.error ?? hasImageFailed) && (
                            <p role="alert" className="mr-auto min-w-0 pr-4 text-sm text-red-700">
                                {hasImageFailed
                                    ? "Your group was created, but the image couldn't be saved. You can add it from the group's chat."
                                    : "Couldn't create the group. Try again."}
                            </p>
                        )}

                        {hasImageFailed ? (
                            <button type="button" className={`${primaryButton} rounded-lg`} onClick={onClose}>
                                Close
                            </button>
                        ) : (
                            <>
                                <button type="button" className={`${secondaryButton} rounded-lg`} onClick={onClose}>
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className={`${primaryButton} rounded-lg`}
                                    disabled={!name.trim() || createMutation.isPending}
                                >
                                    {createMutation.isPending ? "Creating..." : "Create group"}
                                </button>
                            </>
                        )}
                    </div>
                </form>
            </div>
        </div>,
        document.body,
    );
};

export default CreateGroupPopUp;
