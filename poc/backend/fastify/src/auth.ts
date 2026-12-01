import { DatabaseSync } from 'node:sqlite';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { openAPI } from 'better-auth/plugins';


export const auth = betterAuth({
  database: new DatabaseSync(process.env.AUTH_DB ?? 'auth.db'),
  secret: process.env.BETTER_AUTH_SECRET ?? 'k3Jx9vQ2mT7wZp4LrB8nYc5HdF1sGa6E-spike-local',
  emailAndPassword: { enabled: true },
  plugins: [openAPI({ disableDefaultReference: true })],
});

await (await getMigrations(auth.options)).runMigrations();
