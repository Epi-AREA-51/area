import type { Plugin, PluginDefinition } from "./types.ts";
import { SDK_VERSION } from "./version.ts";

export function definePlugin(definition: PluginDefinition): Plugin {
    return {
        sdkVersion: SDK_VERSION,
        service: definition.service,
        nodeTypes: [...definition.nodeTypes],
    };
}
