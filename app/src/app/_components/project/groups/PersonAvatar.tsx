type PersonAvatarProps = {
    // sets the size, and the text size of the initials
    className: string;
    person: { name: string; image: string | null };
};

const getInitials = (name: string) => {
    const words = name.trim().split(/\s+/);
    const last = words.length > 1 ? words.at(-1)! : "";
    return `${words[0]?.charAt(0) ?? ""}${last.charAt(0)}`.toUpperCase();
};

const PersonAvatar = ({ className, person }: PersonAvatarProps) => {
    if (person.image) {
        return <img src={person.image} alt="" className={`${className} shrink-0 rounded-full object-cover`} />;
    }
    return (
        <span
            aria-hidden="true"
            className={`${className} bg-primary-tertiary text-text-accent flex shrink-0 items-center justify-center rounded-full font-semibold`}
        >
            {getInitials(person.name)}
        </span>
    );
};

export default PersonAvatar;
