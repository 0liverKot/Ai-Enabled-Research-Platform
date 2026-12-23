import type { Conversation } from "./MessagesOverview";

// stands in for a query returning the user's direct messages across all groups
export const mockConversations: Conversation[] = [
    {
        id: "mock-1",
        name: "Priya Raman",
        lastMessage: "The sensor at site 4 is back online, could you check the last two days of readings?",
        time: "10:42",
        unread: 2,
    },
    {
        id: "mock-2",
        name: "Tomás Oliveira",
        lastMessage: "I left comments on your methods draft",
        time: "09:15",
        unread: 1,
    },
    {
        id: "mock-3",
        name: "Hannah Weiss",
        lastMessage: "You: Thanks, that answers it",
        time: "Yesterday",
        unread: 0,
    },
    {
        id: "mock-4",
        name: "Kwame Mensah",
        lastMessage: "Can we move the review to Thursday afternoon?",
        time: "Mon",
        unread: 0,
    },
    {
        id: "mock-5",
        name: "Yuki Tanaka",
        lastMessage: "You: Consent forms are in the shared folder",
        time: "18 Dec",
        unread: 0,
    },
];
