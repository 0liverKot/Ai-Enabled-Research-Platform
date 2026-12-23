"use client";

import { PlusIcon } from "../Icons";
import { primaryButton } from "./buttonStyles";

type CreateGroupButtonProps = {
    onClick?: () => void;
};

const CreateGroupButton = ({ onClick }: CreateGroupButtonProps) => {
    return (
        <button type="button" className={primaryButton} onClick={onClick}>
            <PlusIcon className="h-4 w-4" />
            New group
        </button>
    );
};

export default CreateGroupButton;
