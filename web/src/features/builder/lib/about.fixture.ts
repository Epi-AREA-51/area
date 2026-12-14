import type { About } from "./catalog";

/**
 * An answer of GET /about.json, as the server gives it (services sorted by name) with the github, gmail, discord and logic
 * plugins. Used by the unit tests and mocked by the end-to-end tests.
 */
export const ABOUT_FIXTURE: About = {
  client: { host: "127.0.0.1" },
  server: {
    current_time: 1_797_000_000,
    services: [
      {
        name: "discord",
        actions: [],
        reactions: [
          {
            name: "discord.send_message",
            description: "Sends a message to a Discord channel, through its webhook",
            descriptions: {
              fr: "Envoie un message dans un salon Discord, par son webhook",
              en: "Sends a message to a Discord channel, through its webhook",
            },
            params: [{ name: "content", secret: false }],
            publishes: ["message_id"],
            credential: true,
          },
        ],
        conditions: [],
      },
      {
        name: "github",
        actions: [
          {
            name: "github.pr_opened",
            description: "Fires when a pull request is opened in a repository",
            descriptions: {
              fr: "Se déclenche quand une pull request est ouverte dans un dépôt",
              en: "Fires when a pull request is opened in a repository",
            },
            params: [{ name: "repository", secret: false }],
            publishes: ["title", "url", "author", "base", "number"],
            credential: true,
          },
        ],
        reactions: [],
        conditions: [],
      },
      {
        name: "gmail",
        actions: [],
        reactions: [
          {
            name: "gmail.send_email",
            description: "Sends an email from the user's Gmail account",
            descriptions: {
              fr: "Envoie un e-mail depuis le compte Gmail de l'utilisateur",
              en: "Sends an email from the user's Gmail account",
            },
            params: [
              { name: "to", secret: false },
              { name: "subject", secret: false },
              { name: "body", secret: false },
            ],
            publishes: ["message_id"],
            credential: true,
          },
        ],
        conditions: [],
      },
      {
        name: "logic",
        actions: [],
        reactions: [],
        conditions: [
          {
            name: "logic.condition",
            description: "Compares two texts and picks the true or the false branch",
            descriptions: {
              fr: "Compare deux textes et choisit la branche vraie ou fausse",
              en: "Compares two texts and picks the true or the false branch",
            },
            params: [
              { name: "value", secret: false },
              { name: "operator", secret: false },
              { name: "compare", secret: false },
            ],
            publishes: ["result"],
            credential: false,
          },
        ],
      },
    ],
  },
};
