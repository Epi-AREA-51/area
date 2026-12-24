// GitHub plugin: github.pr_opened, the trigger "a pull request was opened".
// The owner's OAuth access token (scope repo) is their credential, given by the server in
// ctx.credential. The hooks poll: GitHub's own webhooks would need a public address.

import { definePlugin, type EventData, type Outputs, type Params, type PluginContext, type PolledEvent, type Value } from "@area/plugin-sdk";

const API = "https://api.github.com";
const TIMEOUT_MS = 10_000;
const PER_PAGE = 100;
// owner/name: GitHub's own rules for both parts, and never "." or ".." as a name.
const REPOSITORY = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/;
const PUBLISHED = ["title", "url", "author", "base", "number"] as const;

export const githubPlugin = definePlugin({
    service: "github",
    nodeTypes: [
        {
            key: "github.pr_opened",
            kind: "trigger",
            params: ["repository"],
            credential: true,
            publishes: [...PUBLISHED],
            description: {
                fr: "Une pull request est ouverte sur un dépôt GitHub",
                en: "A pull request is opened on a GitHub repository",
            },
            validate: (params) => (isRepository(params["repository"]) ? [] : ["repository"]),
            async poll(ctx, params, since) {
                const token = credentialOf(ctx);
                const repository = repositoryOf(params);
                const pulls = await listPulls(ctx, token, repository);
                return pulls.filter((pull) => pull.createdAt >= since).map(toEvent);
            },
            async execute(ctx) {
                return { outputs: outputsOf(ctx.event) };
            },
        },
    ],
});

type Pull = {
    readonly id: number;
    readonly number: number;
    readonly title: string;
    readonly url: string;
    readonly author: string;
    readonly base: string;
    readonly createdAt: Date;
};

/** The repository's most recent pull requests, open or not: one opened then closed still counts. */
async function listPulls(ctx: PluginContext, token: string, repository: string): Promise<Pull[]> {
    const url = `${API}/repos/${repository}/pulls?state=all&sort=created&direction=desc&per_page=${PER_PAGE}`;
    let response: Response;
    try {
        response = await ctx.http(url, {
            headers: {
                accept: "application/vnd.github+json",
                authorization: `Bearer ${token}`,
                "user-agent": "AREA",
                "x-github-api-version": "2022-11-28",
            },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch {
        throw new Error("github.pr_opened: could not reach GitHub");
    }
    if (!response.ok) {
        throw new Error(refusal(response, repository));
    }
    const answer: unknown = await response.json();
    if (!Array.isArray(answer)) {
        throw new Error("github.pr_opened: GitHub answered without a list of pull requests");
    }
    const items: unknown[] = answer;
    return items.map(toPull);
}

function refusal(response: Response, repository: string): string {
    if (response.status === 401) {
        return "github.pr_opened: GitHub refused the token: connect GitHub again on the Services page";
    }
    if (response.status === 404) {
        return `github.pr_opened: the repository ${repository} does not exist, or your GitHub account cannot see it`;
    }
    if (response.status === 429 || (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0")) {
        return "github.pr_opened: too many requests to GitHub, the next poll will try again";
    }
    return `github.pr_opened: GitHub answered ${response.status}`;
}

function toPull(item: unknown): Pull {
    if (
        !isObject(item) ||
        typeof item.id !== "number" ||
        typeof item.number !== "number" ||
        typeof item.title !== "string" ||
        typeof item.html_url !== "string" ||
        typeof item.created_at !== "string" ||
        !isObject(item.user) ||
        typeof item.user.login !== "string" ||
        !isObject(item.base) ||
        typeof item.base.ref !== "string"
    ) {
        throw new Error("github.pr_opened: GitHub answered a pull request in an unexpected form");
    }
    const createdAt = new Date(item.created_at);
    if (Number.isNaN(createdAt.getTime())) {
        throw new Error("github.pr_opened: GitHub answered a pull request without a valid date");
    }
    return {
        id: item.id,
        number: item.number,
        title: item.title,
        url: item.html_url,
        author: item.user.login,
        base: item.base.ref,
        createdAt,
    };
}

function toEvent(pull: Pull): PolledEvent {
    return {
        eventId: String(pull.id),
        data: { title: pull.title, url: pull.url, author: pull.author, base: pull.base, number: pull.number },
    };
}

function outputsOf(event: EventData): Outputs {
    const outputs: Record<string, Value> = {};
    for (const key of PUBLISHED) {
        const value = event[key];
        if (value === undefined) {
            throw new Error(`github.pr_opened: the event has no ${key}`);
        }
        outputs[key] = value;
    }
    return outputs;
}

function credentialOf(ctx: PluginContext): string {
    if (ctx.credential === undefined || ctx.credential === "") {
        throw new Error("github.pr_opened: GitHub is not connected");
    }
    return ctx.credential;
}

function isRepository(value = ""): boolean {
    return REPOSITORY.test(value.trim());
}

function repositoryOf(params: Params): string {
    const repository = params["repository"]?.trim() ?? "";
    if (!isRepository(repository)) {
        throw new Error("github.pr_opened: the repository parameter must be written owner/name");
    }
    return repository;
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === "object" && value !== null;
}
