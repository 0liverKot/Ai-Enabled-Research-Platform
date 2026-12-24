import { keepPreviousData } from "@tanstack/react-query";
import { useEffect, useState, type KeyboardEvent } from "react";
import { MAX_INVITES_AT_ONCE } from "~/app/lib/groupLimits";
import { api, type RouterOutputs } from "~/trpc/react";
import PersonAvatar from "../../ui/PersonAvatar";

const SEARCH_DELAY_MS = 200;

export type InvitePerson = RouterOutputs["user"]["search"][number];

type InvitePeoplePickerProps = {
    label: string;
    // shown until someone is searched for or picked
    hint: string;
    // leaves out people already in this group or invited to it
    groupId?: string;
    disabled?: boolean;
    selected: InvitePerson[];
    onChange: (selected: InvitePerson[]) => void;
};

const InvitePeoplePicker = ({ label, hint, groupId, disabled, selected, onChange }: InvitePeoplePickerProps) => {
    const [text, setText] = useState("");
    const [query, setQuery] = useState("");

    useEffect(() => {
        const timeout = setTimeout(() => setQuery(text.trim()), SEARCH_DELAY_MS);
        return () => clearTimeout(timeout);
    }, [text]);

    const search = api.user.search.useQuery(
        { query, groupId },
        // always refetched, since who can be invited changes as invitations are sent and cancelled
        { enabled: query !== "", placeholderData: keepPreviousData, staleTime: 0 },
    );

    const isSearching = text.trim() !== "";
    const isSettled = query === text.trim() && !search.isPlaceholderData;
    const isFull = selected.length >= MAX_INVITES_AT_ONCE;
    const isSelected = (person: InvitePerson) => selected.some(({ id }) => id === person.id);

    const add = (person: InvitePerson) => {
        if (!isFull && !isSelected(person)) onChange([...selected, person]);
        setText("");
    };
    const remove = (person: InvitePerson) => onChange(selected.filter(({ id }) => id !== person.id));

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== "Enter") return;
        e.preventDefault(); // would submit the form
        const firstMatch = search.data?.find((person) => !isSelected(person));
        if (isSearching && isSettled && firstMatch) add(firstMatch);
    };

    const people = isSearching ? (search.data ?? []) : selected;

    const getNote = () => {
        if (isFull && isSearching) return `You can invite up to ${MAX_INVITES_AT_ONCE} people at once.`;
        if (people.length > 0) return null;
        if (!isSearching) return hint;
        if (search.isError) return "Couldn't search for people.";
        return isSettled && search.isSuccess ? "No one found with that name." : "Searching...";
    };
    const note = getNote();

    return (
        <div>
            <div className="flex items-baseline justify-between gap-4">
                <label htmlFor="invite-search">{label}</label>
                <span className="text-text-muted text-sm" aria-live="polite">
                    {selected.length > 0 && `${selected.length} selected`}
                </span>
            </div>

            <div className="focus-within:border-accent-main mt-1 overflow-hidden rounded-md border">
                <input
                    id="invite-search"
                    type="text"
                    autoComplete="off"
                    placeholder="Search by name"
                    maxLength={50}
                    disabled={disabled}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="w-full border-b bg-transparent px-3 py-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                />

                {/* fixed height, so the popup doesn't jump while searching */}
                <div className="h-36 overflow-y-auto">
                    {note && <p className="text-text-muted px-3 py-3 text-sm">{note}</p>}
                    <ul>
                        {people.map((person) => {
                            const isAdded = isSelected(person);
                            return (
                                <li key={person.id} className="flex items-center gap-3 px-3 py-1.5">
                                    <PersonAvatar person={person} className="h-8 w-8 text-xs" />
                                    <span className="min-w-0 flex-1 truncate">{person.name}</span>
                                    <button
                                        type="button"
                                        aria-label={`${isAdded ? "Remove" : "Add"} ${person.name}`}
                                        disabled={!isAdded && isFull}
                                        onClick={() => (isAdded ? remove(person) : add(person))}
                                        className={`focus-visible:outline-accent-main h-8 rounded-md px-3 text-sm font-semibold transition-colors focus-visible:outline-2 disabled:opacity-50 ${
                                            isAdded
                                                ? "text-text-muted hover:bg-primary-tertiary/60 hover:text-text-main"
                                                : "text-text-accent hover:bg-accent-main hover:text-text-accent-secondary"
                                        }`}
                                    >
                                        {isAdded ? "Remove" : "Add"}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
        </div>
    );
};

export default InvitePeoplePicker;
