import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// The authenticated user's id, from the JWT that AuthGuard verified.
export const UserId = createParamDecorator((_: unknown, ctx: ExecutionContext): number => {
  return ctx.switchToHttp().getRequest().user.sub;
});
