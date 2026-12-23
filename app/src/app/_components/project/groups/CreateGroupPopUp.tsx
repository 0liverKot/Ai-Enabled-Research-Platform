import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import PopUpCloseButton from "../../ui/PopUpCloseButton";
import TextField from "../../ui/TextField";
import { api } from "~/trpc/react";
import GroupImagePicker from "./GroupImagePicker";
import { useDismiss } from "./useDismiss";
import { useGroupImageUpload } from "./useGroupImageUpload";

type CreateGroupPopUpProps = {
    onClose: () => void;
};

const CreateGroupPopUp = ({ onClose }: CreateGroupPopUpProps) => {
    
    const ref = useRef<HTMLDivElement>(null)
    
    const utils = api.useUtils()
    const uploadImage = useGroupImageUpload()
    const [image, setImage] = useState<Blob | null>(null)
    const [hasImageFailed, setHasImageFailed] = useState(false)

    const createMutation = api.group.create.useMutation({
        onSuccess: async ({ id }) => {
            const isImageSaved = image === null || (await uploadImage(id, image).then(() => true, () => false))
            await utils.group.mine.invalidate()
            await utils.folder.masters.invalidate()
            if (isImageSaved) onClose()
            else setHasImageFailed(true)
        },
    })

    const [groupName, setGroupName] = useState("")
    const [groupDescription, setGroupDescription] = useState("")

    const createGroup = () => {
        if (!groupName.trim()) return

        const trimmedName = groupName.trim()
        const trimmedDescription = groupDescription.trim()
        createMutation.mutate({
            name: trimmedName,
            description: trimmedDescription === "" ? undefined : trimmedDescription
        })
    }

    useDismiss(ref, onClose)

    // rendered in body, outside the home page's own font
    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div ref={ref} className="relative flex h-1/2 w-1/2 flex-col overflow-hidden rounded-xl bg-primary-main p-10 pt-12 shadow-xl">
                <div aria-hidden="true" className="bg-accent-main absolute inset-x-0 top-0 h-4" />
                <div className="flex items-center justify-between">
                    <h2 className="text-xl underline">Create a group</h2>
                    <PopUpCloseButton onClick={onClose} />
                </div>

                <div className="flex min-h-0 flex-1 flex-row w-full gap-4 mt-4">
                    <div className="flex flex-col bg-primary-secondary h-full w-1/2 p-2 rounded-md">
                        <TextField
                            id="group-name"
                            label="Group Name:"
                            className="mt-2 text-text-muted"
                            value={groupName}
                            onChange={(e) => setGroupName(e.target.value)}
                        />

                        <label className="text-text-muted">
                            Group Description
                            <label className="text-sm">{" (optional)"}</label>
                            :
                        </label>
                        <TextField
                            id="group-description"
                            label=""
                            className="min-h-0 flex-1"
                            multiline
                            value={groupDescription}
                            onChange={(e) => setGroupDescription(e.target.value)}
                        />
                    </div>

                    <div className="flex min-h-0 flex-col w-1/2 gap-2">
                        <GroupImagePicker
                            className="bg-primary-secondary h-1/2 min-h-0"
                            image={image}
                            disabled={createMutation.isPending || hasImageFailed}
                            onChange={setImage}
                        />
                        
                        <div className="text-text-muted bg-primary-secondary h-1/4">
                            Invite Users
                        </div>

                        {createMutation.error && (
                            <span role="alert" className="text-sm text-red-500">{createMutation.error.message}</span>
                        )}

                        {hasImageFailed && (
                            <span role="alert" className="text-sm text-red-500">
                                {"Your group was created, but the image couldn't be saved. You can add it from the group's chat."}
                            </span>
                        )}

                        <button 
                        type="button"
                        disabled={createMutation.isPending}
                        className="bg-accent-main rounded-md w-1/2 h-10 shrink-0 text-text-accent-secondary m-auto hover:scale-105 disabled:opacity-60"
                        onClick={hasImageFailed ? onClose : createGroup}
                        >
                            {hasImageFailed ? "Close" : createMutation.isPending ? "Creating..." : "Create Group"}
                        </button>
                    </div>
                </div>


            </div>

        </div>,
        document.body,
    );
};

export default CreateGroupPopUp;
