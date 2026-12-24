import { discordPlugin } from "@area/plugin-discord";
import { githubPlugin } from "@area/plugin-github";
import { gmailPlugin } from "@area/plugin-gmail";
import { googleCalendarPlugin } from "@area/plugin-google-calendar";
import { logicPlugin } from "@area/plugin-logic";
import type { Plugin } from "@area/plugin-sdk";
import { weatherPlugin } from "@area/plugin-weather";

export function plugins(): Plugin[] {
    return [logicPlugin, githubPlugin, discordPlugin, gmailPlugin, googleCalendarPlugin, weatherPlugin];
}
