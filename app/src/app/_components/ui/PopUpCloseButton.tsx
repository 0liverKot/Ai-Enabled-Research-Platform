import { CloseIcon } from "../project/Icons";

type PopUpCloseButtonProps = {
    onClick: () => void;
};

const PopUpCloseButton = ({ onClick }: PopUpCloseButtonProps) => {
    return (
        <button
            type="button"
            aria-label="Close"
            onClick={onClick}
            className="text-text-muted hover:bg-primary-tertiary/60 hover:text-text-main focus-visible:outline-accent-main flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2"
        >
            <CloseIcon />
        </button>
    );
};

export default PopUpCloseButton;
