type PersonAvatarProps = {
    // sets the size, and the text size of the initials
    className: string;
    person: { name: string; image?: string | null };
    // for avatars without the person's name next to them: adds a tooltip and a screen reader label
    showsName?: boolean;
};

const getInitials = (name: string) => {
    const words = name.trim().split(/\s+/);
    const last = words.length > 1 ? words.at(-1)! : "";
    return `${words[0]?.charAt(0) ?? ""}${last.charAt(0)}`.toUpperCase();
};

const PersonAvatar = ({ className, person, showsName = false }: PersonAvatarProps) => {
    const title = showsName ? person.name : undefined;
    const sharedClassName = `${className} bg-primary-tertiary shrink-0 rounded-full`;

    if (person.image) {
        return <img src={person.image} alt={title ?? ""} data-tooltip={title} className={`${sharedClassName} object-cover`} />;
    }
    return (
        <span
            role={showsName ? "img" : undefined}
            aria-label={title}
            aria-hidden={!showsName}
            data-tooltip={title}
            className={`${sharedClassName} text-text-accent flex items-center justify-center font-semibold`}
        >
            {getInitials(person.name)}
        </span>
    );
};

export default PersonAvatar;
