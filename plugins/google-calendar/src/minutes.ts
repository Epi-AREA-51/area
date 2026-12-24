import { type NodeLabel, type Params, requireParam } from "@area/plugin-sdk";

const MINUTES = /^\d{1,4}$/;
const DAY = 24 * 60;

/** From 1 minute to a day. */
export function isMinutes(value = ""): boolean {
    const text = value.trim();
    return MINUTES.test(text) && Number(text) >= 1 && Number(text) <= DAY;
}

export function minutesOf(node: NodeLabel, params: Params, name: string): number {
    const value = requireParam(node, params, name);
    if (!isMinutes(value)) {
        throw new Error(`${node.key}: the ${name} parameter must be a number of minutes from 1 to ${DAY}`);
    }
    return Number(value);
}
