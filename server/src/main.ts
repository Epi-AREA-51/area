import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { configureApp } from "./configure-app.ts";
import { SafeLogger } from "./shared/logging/safe-logger.ts";

const app = configureApp(await NestFactory.create(AppModule, { logger: new SafeLogger() }));
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 8080), "0.0.0.0");
