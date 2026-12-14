// Gmail "send an email" REAction, key gmail.send_email (docs/catalogue.md).
// Sends through the Gmail API with the user's OAuth access token (scope gmail.send).
import type { PublishedValue } from "../../engine/domain/types.ts";
import type { NodeType, NodeTypeContext } from "../../engine/outbound/node-type.ts";

const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const LINE_BREAK = /[\r\n]/;

export class GmailSendEmail implements NodeType {
  readonly key = "gmail.send_email";
  readonly publishes = ["message_id"];

  async execute(
    params: Readonly<Record<string, string>>,
    context: NodeTypeContext,
  ): Promise<Readonly<Record<string, PublishedValue>>> {
    const to = required(params, "to");
    const subject = required(params, "subject");
    const body = required(params, "body");
    refuseLineBreak(to, "to");
    refuseLineBreak(subject, "subject");

    const email = [
      `To: ${to}`,
      `Subject: ${encodedWord(subject)}`,
      "Content-Type: text/plain; charset=UTF-8",
      "",
      body,
    ].join("\r\n");

    let response: Response;
    try {
      response = await context.fetch(SEND_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${context.credential}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ raw: Buffer.from(email, "utf8").toString("base64url") }),
      });
    } catch {
      throw new Error("gmail.send_email: could not reach Gmail");
    }
    if (!response.ok) {
      throw new Error(`gmail.send_email: Gmail answered ${response.status}`);
    }
    const sent: unknown = await response.json();
    if (typeof sent !== "object" || sent === null || !("id" in sent) || typeof sent.id !== "string") {
      throw new Error("gmail.send_email: Gmail answered without an email id");
    }
    return { message_id: sent.id };
  }
}

function required(params: Readonly<Record<string, string>>, name: string): string {
  const value = params[name];
  if (value === undefined) {
    throw new Error(`gmail.send_email: the ${name} parameter is missing`);
  }
  return value;
}

function refuseLineBreak(value: string, name: string): void {
  if (LINE_BREAK.test(value)) {
    throw new Error(`gmail.send_email: line break in ${name}`);
  }
}

function encodedWord(text: string): string {
  return `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`;
}
