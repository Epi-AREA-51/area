import type { Catalog } from './schemas.js';

/**
 * Simulation du catalogue servi par GET /services.
 * Données en dur, à la place des connecteurs réels (gmail, drive, discord).
 * `params` est le JSON Schema des paramètres que l'utilisateur saisit.
 */
export const catalog: Catalog = {
  version: 1,
  services: [
    {
      id: "gmail",
      name: {
        fr: "Gmail",
        en: "Gmail"
      },
      actions: [
        {
          id: "gmail.email_received",
          name: {
            fr: "Email reçu",
            en: "Email received"
          },
          description: {
            fr: "Se déclenche quand un email correspondant au filtre arrive.",
            en: "Fires when an email matching the filter arrives."
          },
          params: {
            $schema: "https://json-schema.org/draft/2020-12/schema",
            type: "object",
            properties: {
              query: {
                type: "string",
                minLength: 1,
                maxLength: 200,
                description: "Filtre Gmail, ex. \"subject:facture\""
              }
            },
            required: [
              "query"
            ],
            additionalProperties: false
          },
          outputs: [
            {
              key: "subject",
              type: "string",
              label: {
                fr: "Objet",
                en: "Subject"
              }
            },
            {
              key: "from",
              type: "string",
              label: {
                fr: "Expéditeur",
                en: "Sender"
              }
            },
            {
              key: "hasAttachment",
              type: "boolean",
              label: {
                fr: "A une pièce jointe",
                en: "Has attachment"
              }
            },
            {
              key: "attachmentId",
              type: "string",
              label: {
                fr: "Pièce jointe",
                en: "Attachment"
              }
            }
          ]
        }
      ],
      reactions: []
    },
    {
      id: "drive",
      name: {
        fr: "Google Drive",
        en: "Google Drive"
      },
      actions: [],
      reactions: [
        {
          id: "drive.save_attachment",
          name: {
            fr: "Sauvegarder une pièce jointe",
            en: "Save an attachment"
          },
          description: {
            fr: "Copie une pièce jointe Gmail dans un dossier Drive.",
            en: "Copies a Gmail attachment into a Drive folder."
          },
          params: {
            $schema: "https://json-schema.org/draft/2020-12/schema",
            type: "object",
            properties: {
              attachmentId: {
                type: "string",
                minLength: 1
              },
              folder: {
                type: "string",
                minLength: 1,
                maxLength: 200
              }
            },
            required: [
              "attachmentId",
              "folder"
            ],
            additionalProperties: false
          },
          outputs: [
            {
              key: "fileUrl",
              type: "string",
              label: {
                fr: "Lien du fichier",
                en: "File link"
              }
            }
          ]
        }
      ]
    },
    {
      id: "discord",
      name: {
        fr: "Discord",
        en: "Discord"
      },
      actions: [],
      reactions: [
        {
          id: "discord.send_message",
          name: {
            fr: "Envoyer un message",
            en: "Send a message"
          },
          description: {
            fr: "Publie un message dans un salon via un webhook.",
            en: "Posts a message to a channel through a webhook."
          },
          params: {
            $schema: "https://json-schema.org/draft/2020-12/schema",
            type: "object",
            properties: {
              webhookUrl: {
                type: "string",
                format: "uri"
              },
              content: {
                type: "string",
                minLength: 1,
                maxLength: 2000
              }
            },
            required: [
              "webhookUrl",
              "content"
            ],
            additionalProperties: false
          },
          outputs: [
            {
              key: "messageId",
              type: "string",
              label: {
                fr: "Message",
                en: "Message"
              }
            }
          ]
        }
      ]
    }
  ]
};
