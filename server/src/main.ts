import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.ts";
import { configureApp } from "./configure-app.ts";

const app = configureApp(await NestFactory.create(AppModule));
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 8080), "0.0.0.0");
