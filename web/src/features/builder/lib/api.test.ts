import { describe, expect, it } from "vitest";

import { issueNode, issueParam } from "./api";
import { EXAMPLE_WORKFLOW } from "./model";

function issue(path: string) {
  return { path, code: "MISSING_PARAM", message: "" };
}

describe("issues of the server", () => {
  it("finds the node of a node or link path", () => {
    expect(issueNode(issue("nodes[2]"), EXAMPLE_WORKFLOW)).toBe("send_email");
    expect(issueNode(issue("nodes[3].params.content"), EXAMPLE_WORKFLOW)).toBe("send_message");
    expect(issueNode(issue("links[1].to"), EXAMPLE_WORKFLOW)).toBe("is_bot");
    expect(issueNode(issue("name"), EXAMPLE_WORKFLOW)).toBeUndefined();
  });

  it("finds the parameter of a params path", () => {
    expect(issueParam(issue("nodes[3].params.content"))).toBe("content");
    expect(issueParam(issue("nodes[3]"))).toBeUndefined();
    expect(issueParam(issue("nodes[3].name"))).toBeUndefined();
  });
});
