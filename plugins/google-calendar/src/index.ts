// Google Calendar plugin: google_calendar.event_starting, the trigger "an event is about to start",
// and google_calendar.create_event, a step that adds an event.
// Both use the user's main calendar, with their OAuth access token (scope calendar.events.owned),
// given by the server in ctx.credential.

import { definePlugin } from "@area/plugin-sdk";
import { createEvent } from "./create-event.ts";
import { eventStarting } from "./event-starting.ts";

export const googleCalendarPlugin = definePlugin({
    service: "google_calendar",
    nodeTypes: [eventStarting, createEvent],
});
