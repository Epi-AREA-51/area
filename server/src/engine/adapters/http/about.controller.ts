// GET /about.json (#41): what this server can do, for the clients to build their forms from.
// Public: the catalogue holds no user data.
import { Controller, Get, Inject, Req } from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import { Contract } from "../../../shared/contract/index.ts";
import { NODE_TYPE_CATALOG } from "../../engine.tokens.ts";
import type { NodeTypeCatalog } from "../../outbound/node-type-catalog.ts";
import { About, toAbout } from "./about.schemas.ts";

@Controller("about.json")
export class AboutController {
  private readonly catalog: NodeTypeCatalog;

  constructor(@Inject(NODE_TYPE_CATALOG) catalog: NodeTypeCatalog) {
    this.catalog = catalog;
  }

  @Get()
  @Contract({
    summary: "Services, actions, reactions and conditions this server knows",
    status: 200,
    response: About,
    public: true,
  })
  async about(@Req() request: IncomingMessage): Promise<About> {
    return toAbout(request.socket.remoteAddress ?? "", new Date(), await this.catalog.describeAll());
  }
}
