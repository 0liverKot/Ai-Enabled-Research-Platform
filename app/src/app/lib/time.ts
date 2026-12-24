const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })

export const timeAgo = (date: Date) => {
    
    const seconds = Math.round((date.getTime() - Date.now()) / 1000);
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
        ["year", 31536000], ["month", 2592000], ["week", 604800],
        ["day", 86400], ["hour", 3600], ["minute", 60],
    ];
    
    for (const [unit, size] of units) {
        if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
    }
    return "just now";
}

/** Only the time for today's messages, with the date (and year, if it isn't this year) for older ones. */
export const formatMessageTime = (date: Date) => {
    const now = new Date();
    const time: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
    if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString(undefined, time);

    return date.toLocaleString(undefined, {
        ...time,
        day: "numeric",
        month: "short",
        year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    });
};

export const formatFullTime = (date: Date) => date.toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });
