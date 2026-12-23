import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import PopUpCloseButton from "../../ui/PopUpCloseButton";
import TextField from "../../ui/TextField";
import { api } from "~/trpc/react";
import { useDismiss } from "./useDismiss";

type CreateGroupPopUpProps = {
    onClose: () => void;
};

const CreateGroupPopUp = ({ onClose }: CreateGroupPopUpProps) => {
    
    const ref = useRef<HTMLDivElement>(null)
    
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

                <div className="flex flex-row h-full w-full gap-4 mt-4">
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

                    <div className="flex flex-col w-1/2 gap-2">
                        <div className="text-text-muted bg-primary-secondary h-1/2 rounded-md">
                            Add an Image
                        </div>
                        
                        <div className="text-text-muted bg-primary-secondary h-1/4">
                            Invite Users
                        </div>

                        {createMutation.error && (
                            <span role="alert" className="text-sm text-red-500">{createMutation.error.message}</span>
                        )}

                        <button 
                        type="button"
                        disabled={createMutation.isPending}
                        className="bg-accent-main rounded-md w-1/2 h-10 text-text-accent-secondary m-auto hover:scale-105"
                        onClick={createGroup}
                        >
                            Create Group
                        </button>
                    </div>
                </div>


            </div>

        </div>,
        document.body,
    );
};

export default CreateGroupPopUp;
