# Services, Actions and REActions (#7)

**Status:** M2 selection decided at the meeting of 2026-12-08. Data model:
[data-model.md](data-model.md). Architecture: [ADR-0004](adr/0004-area-server-architecture.md).

## What the subject asks

With 4 members (subject p.10):

| Rule | Target | M2 selection |
| --- | --- | --- |
| Services: S ≥ 1 + M | 5 | 3 |
| At least half of them use OAuth2 | 3 | 3 |
| Actions + REActions: A + R ≥ 2M + 2 | 10 | 3 |
| Each service offers at least two components | 2 per service | 1 per service |

Counts are taken on the less complete client: a component counts only once both the web and the
Android client offer it. A component without a real use case is not valued, so each one below
says who it helps.

## M2 selection

Three services, enough for the MVP workflow (#57): a trigger, a condition and two reactions.

| Service | Component | Kind | Key | Parameters | Published keys |
| --- | --- | --- | --- | --- | --- |
| GitHub | Pull request opened | Action | `github.pr_opened` | `repository` | `title`, `url`, `author`, `base`, `number` |
| Logic | Condition | Condition | `logic.condition` | `value`, `operator` (`equals`, `not_equals`, `contains`), `compare` | `result` |
| Discord | Send a message | REAction | `discord.send_message` | `content` | `message_id` |
| Gmail | Send an email | REAction | `gmail.send_email` | `to`, `subject`, `body` | `message_id` |

Each key is a node type of a plugin in `plugins/<service>`, on `@area/plugin-sdk`:
`logic.condition` in `plugins/logic` (#155), `discord.send_message` and `gmail.send_email` in
`plugins/discord` and `plugins/gmail` (#159). `github.pr_opened` has no plugin yet. A node that
needs the user's token or webhook declares `credential: true`: the user connects the service once
on the Services page (#14), and the runner gives the credential to the node (#173). It is never a
parameter of the workflow. Calls to a service give up after 10 s.

Keys are frozen once published: renaming one breaks saved workflows
([backend benchmark](tech-selection/backend.md)).

### MVP workflow

GitHub "pull request opened" → condition "base is `main`" → Discord message to the team channel,
then an email to the reviewer.

**Use case:** a pull request towards `main` needs a review before merging. The team hears about it
in its channel and the reviewer gets a mail with the link, without watching GitHub. A pull request
towards another branch notifies nobody: the condition has only its `"true"` branch.

### GitHub

- **Why:** the team's code, issues and reviews live on GitHub, so this is the service we test most.
- **Access:** OAuth2 (GitHub OAuth App). Reading pull requests of private repositories needs the
  `repo` scope.
- **Detection:** polled by the hooks (#27): GitHub's webhooks would need a public URL. Each
  event's key is the pull request id, so an event already seen never starts a workflow again.
- **`github.pr_opened`** (trigger, `plugins/github`): a pull request is opened on `repository`,
  written `owner/name`. It uses the owner's GitHub connection (`credential`). Each poll reads the
  repository's 100 latest pull requests, open or closed, and keeps those created since the
  workflow was turned on. Publishes `title`, `url`, `author`, `base` (the target branch, for the
  condition "base is `main`") and `number`. `author` is the login of whoever opened the pull
  request; when that account was deleted, GitHub gives no user and `author` is `ghost`, the name
  GitHub itself shows for deleted accounts (#200), so that pull request still starts the workflow.

### Discord

- **Why:** one message in a team channel reaches everyone at once, instantly.
- **Access:** OAuth2. The user picks a server and a channel on Discord's consent screen.
- **Credential (#146, #173):** the channel's incoming webhook. The user pastes it once on the
  Services page (`PUT /connections/discord`, #14): Auth checks it is a Discord webhook and stores it
  encrypted (SEC-CRYPTO), and the node gets it in `ctx.credential`. Later, the `webhook.incoming`
  scope can provide it through OAuth: Discord returns a webhook for the chosen channel, which
  belongs to the user and needs no bot. Rejected: the `bot` scope, where the bot joins the
  user's server and posts with the application's single bot token, which would then be a server
  secret (SYS-SECRETS).
- **Consequences:** the webhook already names the channel, so `discord.send_message` takes no
  `channel` parameter. It publishes `message_id`: the webhook answer has no server id, and
  building a message URL would need a second request. Mentions are disabled
  (`allowed_mentions`), so a pull request title containing `@everyone` notifies nobody.

### Gmail

- **Why:** the reviewer gets a personal, searchable trace outside the team channel.
- **Access:** OAuth2 with Google, scope `https://www.googleapis.com/auth/gmail.send` (sensitive:
  send only, no reading of the mailbox).
- **Credential (#148, #173):** the user's access token, sent as `Authorization: Bearer`. The user
  connects Gmail once on the Services page (OAuth with Google, #14); Auth stores the tokens
  encrypted and refreshes the access token when it expires, and the node gets it in `ctx.credential`.
- **Sending:** the Gmail API `users.messages.send`, with the email built as RFC 2822 plain text
  (UTF-8, subject encoded per RFC 2047) and sent base64url-encoded in `raw`. There is no `From`:
  Gmail uses the account that owns the token. `message_id` is the id Gmail returns.
- **Header injection:** `to` and `subject` may carry third-party data, such as a pull request
  title. A line break in either is refused before calling Gmail, so it cannot add a header such as
  `Bcc:`. The body may contain line breaks.
- **Constraint:** while the Google project is in "Testing" status, only its listed test users can
  connect, and their refresh tokens expire after 7 days. Hooks then stop until the user connects
  again. Publishing the app, or reconnecting before the demo, must be planned.

## Weather (M3)

| Service | Component | Kind | Key | Parameters | Published keys |
| --- | --- | --- | --- | --- | --- |
| Weather | Rain expected tomorrow | Action | `weather.rain_tomorrow` | `city`, `time` | See below |
| Weather | Get the forecast | REAction | `weather.get_forecast` | `city`, `day` (`today`, `tomorrow`) | See below |

Both publish `city` (with its country), `date`, `summary_fr`, `summary_en`, `temp_min`, `temp_max`
(°C) and `rain_chance` (%).

- **Use cases:** in the evening, a message says to take an umbrella tomorrow; a daily message
  includes the weather of the day.
- **Access:** [Open-Meteo](https://open-meteo.com), with no account and no key, so nothing to connect
  on the Services page. It does not count towards the services using OAuth2. The free API is for
  [non-commercial use](https://open-meteo.com/en/terms), under 10,000 calls a day. Its data is under
  CC BY 4.0: the descriptions of both steps credit it.
- **`weather.rain_tomorrow`** (trigger, `plugins/weather`): from `time`, on the clocks of the city, it
  starts the workflow once if the next day has at least a 50 % chance of precipitation and some rain
  (snow alone does not count). If the forecast turns to rain later in the evening, it starts then. A
  workflow turned on after `time` starts looking the next day.
- **`weather.get_forecast`** (step, `plugins/weather`): gives the forecast to the next steps, which
  use it as `{{ node.summary_en }}`.
- **Calls:** the hooks poll every minute, so the plugin keeps each city, and each forecast for 30
  minutes. The city is the first one Open-Meteo finds under that name.

## Google Calendar (M3)

| Service | Component | Kind | Key | Parameters | Published keys |
| --- | --- | --- | --- | --- | --- |
| Google Calendar | Event about to start | Action | `google_calendar.event_starting` | `minutes` (1 to 1440) | `title`, `date`, `time`, `location`, `url` |
| Google Calendar | Add an event | REAction | `google_calendar.create_event` | `title`, `date`, `start_time`, `duration` (minutes, 1 to 1440) | `event_id`, `url` |

- **Use cases:** a Discord message tells the team that the stand-up starts in 10 minutes, with its
  link; when rain is expected tomorrow, "Take an umbrella" is added to the calendar on
  `{{ trigger.date }}`.
- **Access:** OAuth2 with Google, scope `https://www.googleapis.com/auth/calendar.events.owned`: the
  events of the calendars the user owns, not those shared with them. Both components use the user's
  main calendar. It has the same OAuth client as Gmail, and the same 7-day limit while the Google
  project is in testing.
- **`google_calendar.event_starting`** (trigger, `plugins/google-calendar`): starts the workflow once
  per event, `minutes` before it. Each occurrence of a repeated event counts, and an event moved to
  another time is announced again. All-day events are ignored: they have no start time. An event that
  started less than 5 minutes ago still counts, so a late poll does not miss it. `date` and `time` are on
  the clocks of the calendar, and `location` may be empty.
- **`google_calendar.create_event`** (step, `plugins/google-calendar`): `date` is `today`, `tomorrow` or
  written `2026-12-31`, and `start_time` is written `18:00`, both on the clocks of the calendar. The step
  makes two calls: the first reads the calendar's time zone, the second adds the event.

## Still to choose for M3 (#16, #17, #82)

- A fifth service, to be defined.
- One more component for each of GitHub, Discord and Gmail, so every service has two.
- At least 7 more Actions + REActions in total, each with a use case written in this file.
- The demo workflow with at least four reaction nodes (subject p.5).

The catalogue can still be revised at M2, the last milestone where it may change (#84).

## Adding a component

Each component is a plugin registered at startup, and the discovery endpoint `GET /about.json`
(#41) serves the list from the same registry: nothing is listed by hand in the clients. Triggers
are under `actions`, the other node types under `reactions` and `conditions`, each with its
parameters (secret or not), its published keys and whether it uses the owner's connection. The procedure goes in
`HOWTOCONTRIBUTE.md` with ENG-EXT ([features](features.md)).
