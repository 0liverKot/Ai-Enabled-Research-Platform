import { PlusIcon } from "../Icons";
import { secondaryButton } from "./buttonStyles";

type CreateInviteButtonProps = {
    onClick?: () => void;
};

const CreateInviteButton = ({ onClick }: CreateInviteButtonProps) => {
    return (
        <button type="button" className={`${secondaryButton} rounded-lg`} onClick={onClick}>
            <PlusIcon className="h-4 w-4" />
            Invite someone
        </button>
    );
};

export default CreateInviteButton;
