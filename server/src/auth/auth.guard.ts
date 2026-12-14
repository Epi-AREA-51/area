// Guard of the routes that need a signed-in user: answers 401 without a valid session, and gives
// the handler the user's id through @CurrentUser().

import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import { Auth } from "./auth.ts";

const users = new WeakMap<object, string>();

@Injectable()
export class SessionGuard implements CanActivate {
  readonly #auth: Auth;

  constructor(@Inject(Auth) auth: Auth) {
    this.#auth = auth;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    const userId = await this.#auth.userIdOf(request.headers);
    if (userId === undefined) {
      throw new UnauthorizedException("Sign in first");
    }
    users.set(request, userId);
    return true;
  }
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const userId = users.get(context.switchToHttp().getRequest<object>());
  if (userId === undefined) {
    throw new Error("@CurrentUser() needs the SessionGuard on the route");
  }
  return userId;
});
