// The in-memory adapter against the EventStore contract.
import { eventStoreContract } from "../../outbound/event-store.contract.ts";
import { InMemoryEventStore } from "./in-memory-event-store.ts";

eventStoreContract("InMemoryEventStore", () => new InMemoryEventStore());
