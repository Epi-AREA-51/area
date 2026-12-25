import { Controller, Get, Header, HttpStatus, Inject, Res } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import type { ServerResponse } from "node:http";
import { Contract } from "../shared/contract/index.ts";
import { CheckHealth } from "./check-health.ts";
import { Health, Liveness } from "./health.schemas.ts";

@Controller("health")
export class HealthController {
  readonly #checkHealth: CheckHealth;

  constructor(@Inject(CheckHealth) checkHealth: CheckHealth) {
    this.#checkHealth = checkHealth;
  }

  @Get()
  @Header("Cache-Control", "no-store")
  @Contract({
    summary: "Health of each dependency",
    description: "Answers within one second, with a 503 when a required dependency is down.",
    status: 200,
    response: Health,
    public: true,
  })
  // Not in the errors of the contract: this 503 has the Health body, not an ErrorResponse.
  @ApiResponse({ status: 503, description: "A required dependency is down", standardSchema: Health })
  async check(@Res({ passthrough: true }) response: ServerResponse): Promise<Health> {
    const health = await this.#checkHealth.execute();
    if (health.status === "error") {
      response.statusCode = HttpStatus.SERVICE_UNAVAILABLE;
    }
    return health;
  }

  @Get("live")
  @Header("Cache-Control", "no-store")
  @Contract({
    summary: "Liveness probe: the process answers, whatever the state of its dependencies",
    status: 200,
    response: Liveness,
    public: true,
  })
  live(): Liveness {
    return { status: "ok" };
  }
}
