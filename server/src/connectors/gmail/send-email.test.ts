// The Gmail "send an email" REAction against the NodeType contract.
// A fake fetch stands for Google: no email is ever sent by the tests.
// Decided: publishes message_id, refuses a line break in to or subject (header injection).
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { nodeTypeContract } from "../../engine/outbound/node-type.contract.ts";
import { type Call, fakeFetch } from "../fake-fetch.testing.ts";
import { GmailSendEmail } from "./send-email.ts";

const TOKEN = "ya29.secret-access-token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const PARAMS = { to: "reviewer@example.com", subject: "New PR: Fix login", body: "Please review it." };

const GMAIL_ANSWER = { id: "18c1f2", threadId: "18c1f2", labelIds: ["SENT"] };

function fakeGoogle(status = 200, answer: unknown = GMAIL_ANSWER) {
  return fakeFetch(status, answer);
}

// The email as Google would read it: the "raw" field, decoded from base64url.
function sentEmail(call: Call | undefined): { headers: string[]; body: string } {
  const sent = call?.init?.body;
  assert.ok(typeof sent === "string", "the request body is not JSON text");
  const { raw } = JSON.parse(sent) as { raw: string };
  const email = Buffer.from(raw, "base64url").toString("utf8");
  const end = email.indexOf("\r\n\r\n");
  assert.ok(end !== -1, "no empty line between the headers and the body");
  return { headers: email.slice(0, end).split("\r\n"), body: email.slice(end + 4) };
}

function encodedWord(text: string): string {
  return `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`;
}

nodeTypeContract("GmailSendEmail", () => new GmailSendEmail(), () => ({
  params: PARAMS,
  context: { credential: TOKEN, fetch: fakeGoogle().fetch },
}));

describe("GmailSendEmail", () => {
  test("posts the email to the Gmail send endpoint with the token", async () => {
    const google = fakeGoogle();

    await new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: google.fetch });

    assert.equal(google.calls.length, 1);
    assert.equal(google.calls[0]?.url, SEND_URL);
    assert.equal(google.calls[0]?.init?.method, "POST");
    const headers = new Headers(google.calls[0]?.init?.headers);
    assert.equal(headers.get("authorization"), `Bearer ${TOKEN}`);
    assert.equal(headers.get("content-type"), "application/json");
  });

  test("the email has the recipient, the subject and the body", async () => {
    const google = fakeGoogle();

    await new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: google.fetch });

    const email = sentEmail(google.calls[0]);
    assert.ok(email.headers.includes("To: reviewer@example.com"));
    assert.ok(email.headers.includes(`Subject: ${encodedWord("New PR: Fix login")}`));
    assert.ok(email.headers.includes("Content-Type: text/plain; charset=UTF-8"));
    assert.equal(email.body, "Please review it.");
  });

  test("accents survive in the subject and the body", async () => {
    const google = fakeGoogle();

    await new GmailSendEmail().execute(
      { to: "reviewer@example.com", subject: "PR corrigée", body: "Relis-la, s'il te plaît : é à ç" },
      { credential: TOKEN, fetch: google.fetch },
    );

    const email = sentEmail(google.calls[0]);
    assert.ok(email.headers.includes(`Subject: ${encodedWord("PR corrigée")}`));
    assert.equal(email.body, "Relis-la, s'il te plaît : é à ç");
  });

  test("publishes the id of the email Gmail sent", async () => {
    const google = fakeGoogle(200, { id: "abc123", threadId: "abc123", labelIds: ["SENT"] });

    const published = await new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: google.fetch });

    assert.deepEqual(published, { message_id: "abc123" });
  });

  test("fails when Gmail answers with an error code, such as an expired token", async () => {
    const google = fakeGoogle(401, { error: { code: 401, message: "Invalid Credentials" } });

    await assert.rejects(
      new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: google.fetch }),
      /Gmail answered 401/,
    );
  });

  test("fails when Gmail answers without an email id", async () => {
    const google = fakeGoogle(200, {});

    await assert.rejects(
      new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: google.fetch }),
      /without an email id/,
    );
  });

  test("the error never contains the token, which is a secret", async () => {
    const google = fakeGoogle(500, { error: { message: `bad token ${TOKEN}` } });

    await assert.rejects(
      new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: google.fetch }),
      (error: unknown) => {
        assert.doesNotMatch(inspect(error), /secret-access-token/);
        return true;
      },
    );
  });

  test("fails without leaking the token when the network is down", async () => {
    const networkDown: typeof fetch = async (_input, init) => {
      throw new TypeError(`fetch failed with headers ${JSON.stringify(init?.headers)}`);
    };

    await assert.rejects(
      new GmailSendEmail().execute(PARAMS, { credential: TOKEN, fetch: networkDown }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /could not reach Gmail/);
        assert.doesNotMatch(inspect(error), /secret-access-token/);
        return true;
      },
    );
  });

  for (const missing of ["to", "subject", "body"]) {
    test(`fails without calling Gmail when ${missing} is missing`, async () => {
      const google = fakeGoogle();
      const params: Record<string, string> = { ...PARAMS };
      delete params[missing];

      await assert.rejects(
        new GmailSendEmail().execute(params, { credential: TOKEN, fetch: google.fetch }),
        new RegExp(missing),
      );
      assert.equal(google.calls.length, 0);
    });
  }

  for (const field of ["to", "subject"]) {
    for (const lineBreak of ["\n", "\r", "\r\n"]) {
      test(`refuses a line break ${JSON.stringify(lineBreak)} in ${field}: no hidden Bcc`, async () => {
        const google = fakeGoogle();
        const params = { ...PARAMS, [field]: `Fix login${lineBreak}Bcc: attacker@example.com` };

        await assert.rejects(
          new GmailSendEmail().execute(params, { credential: TOKEN, fetch: google.fetch }),
          new RegExp(`line break in ${field}`),
        );
        assert.equal(google.calls.length, 0);
      });
    }
  }
});
