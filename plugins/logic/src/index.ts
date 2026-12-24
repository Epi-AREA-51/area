import { definePlugin } from "@area/plugin-sdk";

const OPERATORS = ["equals", "not_equals", "contains"] as const;
type Operator = (typeof OPERATORS)[number];

export const logicPlugin = definePlugin({
    service: "logic",
    nodeTypes: [
        {
            key: "logic.condition",
            kind: "condition",
            params: ["value", "operator", "compare"],
            publishes: ["result"],
            description: {
                fr: "Compare deux textes et choisit la branche vraie ou fausse",
                en: "Compares two texts and picks the true or the false branch",
            },
            validate: (params) => (isOperator(params.operator) ? [] : ["operator"]),
            async execute(_ctx, params) {
                const value = params.value ?? "";
                const compare = params.compare ?? "";
                const operator = operatorOf(params.operator);
                const result = compareTexts(value, operator, compare);
                return { outputs: { result }, branch: result ? "true" : "false" };
            },
        },
    ],
});

function isOperator(value: string | undefined): value is Operator {
    return OPERATORS.some((operator) => operator === value);
}

function operatorOf(raw: string | undefined): Operator {
    if (!isOperator(raw)) {
        throw new Error(`The parameter operator must be one of ${OPERATORS.join(", ")}`);
    }
    return raw;
}

function compareTexts(value: string, operator: Operator, compare: string): boolean {
    switch (operator) {
        case "equals":
            return value === compare;
        case "not_equals":
            return value !== compare;
        case "contains":
            return value.includes(compare);
    }
}
