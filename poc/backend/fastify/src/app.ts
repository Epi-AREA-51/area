import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { fromNodeHeaders } from 'better-auth/node';
import { Catalog, catalog, Health } from './core/index.js';
import { auth } from './auth.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

export async function buildApp() {
  
  const app = Fastify({ logger: true }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('userId', '');

  app.get('/health', { schema: { response: { 200: Health } } }, async () => ({ status: 'ok' as const }));


  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    async handler(request, reply) {
      const response = await auth.handler(
        new Request(new URL(request.url, `http://${request.headers.host}`), {
          method: request.method,
          headers: fromNodeHeaders(request.headers),
          body: request.body ? JSON.stringify(request.body) : undefined,
        }),
      );
      reply.status(response.status);
      response.headers.forEach((value, key) => {
        if (key !== 'set-cookie') reply.header(key, value);
      });
      reply.header('set-cookie', response.headers.getSetCookie());
      return reply.send(await response.text());
    },
  });

  app.get('/services', { schema: { response: { 200: Catalog } } }, async () => catalog);

  return app;
}
