import { logicPlugin } from "@area/plugin-logic";
import type { Plugin } from "@area/plugin-sdk";

export function plugins(): Plugin[] {
    return [logicPlugin];
}
