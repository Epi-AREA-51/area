# Connecting the services

How to set up GitHub, Gmail, Google Calendar and Discord on a local installation, then run a first workflow from
the web client. Settings: [README](../README.md#run). Catalogue of steps: [catalogue.md](catalogue.md).

| Service | Connection | Set up once per installation | Each user, on the Services page |
| --- | --- | --- | --- |
| GitHub | OAuth | A GitHub OAuth app, [below](#github) | "Connect", then authorize on GitHub |
| Gmail | OAuth | A Google Cloud OAuth client, [below](#gmail-and-google-calendar-google-cloud) | "Connect", then authorize on Google |
| Google Calendar | OAuth | The same Google Cloud OAuth client as Gmail | "Connect", then authorize on Google |
| Discord | Channel webhook | Nothing | Paste a channel webhook URL, [below](#discord) |

The OAuth clients belong to the installation, not to a user: one person creates them and puts their
keys in the `.env` file at the root of the repository. Users never see these keys.

## 1. The `.env` file

The `.env` file does not exist until you create it, and git ignores it: never commit it, never
paste its values in a chat or an issue. From the root of the repository:

```sh
printf 'BETTER_AUTH_SECRET=%s\n' "$(openssl rand -base64 32)" > .env
cat >> .env <<'EOF'
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
EOF
chmod 600 .env
```

Then fill in the values after each `=`, without quotes or spaces. `BETTER_AUTH_SECRET` is
required in practice: without it, every restart signs everyone out and the saved connections can
no longer be decrypted. To replace it later, follow the
[key rotation](security/SEC-CRYPTO.md#key-rotation) instead of editing it.

`pnpm dev` does not read this file: it reads `server/.env` (copy `server/.env.example`).

## 2. The callback URLs

GitHub and Google send the user back to `<AUTH_PUBLIC_URL>/api/auth/callback/<provider>`:

| Run with | GitHub | Google |
| --- | --- | --- |
| `pnpm stack` (port 8081) | `http://localhost:8081/api/auth/callback/github` | `http://localhost:8081/api/auth/callback/google` |
| `pnpm dev` (port 5173) | `http://localhost:5173/api/auth/callback/github` | `http://localhost:5173/api/auth/callback/google` |

Register both lines in each provider: then one client works for both ways of running. If you
change `WEB_PORT`, set `AUTH_PUBLIC_URL` to match and register that address too.

## GitHub

On github.com, with your own account: **Settings > Developer settings > OAuth Apps > New OAuth
App**.

| Field | Value |
| --- | --- |
| Application name | `AREA (dev)`, or any name |
| Homepage URL | `http://localhost:8081` |
| Redirect URIs | The two GitHub URLs [above](#2-the-callback-urls): "Add redirect URI" for the second one |
| Allow wildcard matching | Off |
| Enable Device Flow | Off |
| Expire user access tokens | On or off: the server refreshes the token by itself |

Older versions of this form call the field "Authorization callback URL" and accept only one URL:
then create a second app for `pnpm dev`.

Click **Register application**, copy the **Client ID**, then **Generate a new client secret** and
copy it at once: GitHub never shows it again. Put them in `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET`.

The connection asks for the `repo` scope, to read the pull requests of private repositories too.

**Repositories of an organization** (such as the Epitech one): the organization may block OAuth
apps until an owner approves them. The poll then fails with a 403 or 404 in the logs. Test with a
repository of your own account.

## Gmail and Google Calendar (Google Cloud)

On [console.cloud.google.com](https://console.cloud.google.com), signed in with a Google account.
The console exists in several languages: the French labels are in brackets. If a menu has moved,
type its name in the search bar at the top.

1. **Project.** Project picker at the top left > **New project** (*Nouveau projet*). Name it
   `AREA dev`, leave the parent resource on "No organization" (*Aucune organisation*), **Create**.
   Check that the new project is selected at the top of the page.
2. **APIs.** Search for "Gmail API", open it, **Enable** (*Activer*). Do the same with "Google Calendar
   API".
3. **Consent screen.** **APIs & Services > OAuth consent screen** (*API et services > Écran de
   consentement OAuth*), which may open **Google Auth Platform**. **Get started** (*Commencer*):
   - app name `AREA (dev)`, your address as user support email;
   - audience **External** (*Externe*);
   - your address as contact;
   - accept the policy, **Create** (*Créer*).
4. **Scopes.** **Data Access** (*Accès aux données*) > **Add or remove scopes** (*Ajouter ou supprimer
   des champs d'application*). Under "Manually add scopes", paste
   `https://www.googleapis.com/auth/gmail.send` and
   `https://www.googleapis.com/auth/calendar.events.owned`, **Add to table**, **Update**, then **Save** at
   the bottom of the page. No review is needed while the app is in testing.
5. **Test users.** **Audience**: the publishing status must be **Testing** (*Test*). Under **Test
   users** (*Utilisateurs test*), add the address of every person who will connect Gmail or Google
   Calendar. Only they can.
6. **Client.** **Clients** > **Create client** (*Créer un client*):
   - application type **Web application** (*Application Web*);
   - authorized JavaScript origins: none;
   - authorized redirect URIs: the two Google URLs [above](#2-the-callback-urls).
7. **Create**, then copy the **Client ID** and the **Client secret** (*ID client*, *Code secret du
   client*) into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Copy the secret at once: depending on
   the console version, Google does not show it again.

**A client made before Google Calendar was added** only needs steps 2 and 4 for the calendar: its keys
and redirect URIs stay the same.

When a user connects Gmail or Google Calendar, Google warns that it has not verified the app: **Continue**. While the
app is in testing, Google asks for the connection again after **7 days**: connect them again on
the Services page the day before a demo.

The two services are connected and disconnected separately, with the same Google account or with two.
Google remembers what a user granted: connecting one again with the same account may bring back the
other one, disconnected earlier. To take the access back for good, the user removes AREA on
[myaccount.google.com/connections](https://myaccount.google.com/connections).

## Discord

Nothing to set up on the server. Each user creates a webhook for the channel that will receive the
messages:

1. In a Discord server where you can manage channels: channel settings (the gear next to its name)
   > **Integrations** > **Webhooks** > **New Webhook**.
2. Optionally rename it and pick its channel, then **Copy Webhook URL**.
3. On the Services page of AREA, **Connect** Discord and paste the URL. Only
   `https://discord.com/api/webhooks/...` is accepted.

The URL is a secret: anyone who has it can post in the channel. The server stores it encrypted.

## 3. Run a first workflow

1. Start the stack from the root: `pnpm stack` (or `corepack pnpm stack` when `pnpm` is not on the
   path, or `docker compose up --build db api web`). It is ready when the `api` logs
   `Polling the triggers of the enabled workflows every 60 s`; `http://localhost:8080/health`
   answers.
2. Open `http://localhost:8081`, create an account.
3. **Services**: connect GitHub, Discord and Gmail.
4. **Workflows > New**, the MVP workflow (#57): a trigger, a condition and two reactions.
   - Trigger "Pull request opened", with `owner/repository` (a repository of your own).
   - A "Condition" step: Value `{{trigger.base}}`, Operator "equals", Compare with `main`.
   - In its "If yes" branch, a "Send a message" step (Discord), then a "Send an email" step (Gmail)
     with your address as Recipient.

   The `{}` button next to a field inserts a value of the trigger, such as `{{trigger.title}}` or
   `{{trigger.url}}`. **Save**. A shorter workflow works too: the trigger and one of the two steps,
   with only GitHub and that service connected.
5. **Turn the workflow on** with its switch in the list. A saved workflow starts off.
6. Open a pull request towards `main` on that repository **after** turning the workflow on:
   earlier ones are ignored. The server checks every 60 s (`TRIGGER_POLL_SECONDS`), so the Discord
   message, then the email, arrive within about a minute. A pull request towards another branch
   sends nothing: the condition answers no, and its "Otherwise" branch is empty.

To follow what the server does: `docker compose logs -f api` (or `podman compose logs -f api`).
Runs are not shown in the web client yet.

## When it does not work

| What you see | Why | What to do |
| --- | --- | --- |
| "The connection to GitHub did not succeed" (or Gmail) | Wrong callback URL, or a client ID or secret that does not match | Compare the redirect URIs with [the table](#2-the-callback-urls), check `.env`, restart the stack |
| GitHub or Gmail shows "Unavailable" | Its keys are missing from `.env` | Fill them in, restart the stack |
| Google: "Access blocked" or error 403 `access_denied` | Your address is not a test user | Add it in Audience > Test users |
| Nothing arrives, and the `api` logs nothing | The workflow is off, or the pull request is older than its activation | Turn it on, open a new pull request |
| `Workflow ... was not polled: ... 403` or `404` | The repository is wrong, private without access, or in an organization that blocks the app | Check `owner/repository`, test with your own repository |
| `Connect <service> on the Services page first` | The owner of the workflow has not connected that service | Connect it |
| `The <service> connection could not be read` | `BETTER_AUTH_SECRET` changed since the connection was made, or the stored value was altered | Put the old secret back if you changed it ([key rotation](security/SEC-CRYPTO.md#key-rotation)), or connect the service again |
| Every page fails with 502 or 504 after restarting the `api` | The web container keeps the old address of the `api` | Restart the web container too, or `pnpm stack:down` then `pnpm stack` |
| `Google Calendar answered 403` | The Google Calendar API is not enabled in the Google project, or there were too many requests | Enable it ([step 2](#gmail-and-google-calendar-google-cloud)) |
| Gmail or Google Calendar stops after a week | Google expires connections of apps in testing after 7 days | Connect it again |
