import { Controller, Get } from "@nestjs/common";
import { z } from "zod";
import { Contract } from "./shared/contract/index.ts";

export const Health = z.object({ status: z.literal("ok") }).meta({ id: "Health" });
export type Health = z.output<typeof Health>;

@Controller("health")
export class HealthController {
  @Get()
  @Contract({ summary: "Liveness probe", status: 200, response: Health, public: true })
  check(): Health {
    return { status: "ok" };
  }
}
