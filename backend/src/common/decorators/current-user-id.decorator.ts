import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): bigint => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return BigInt(user?.userId ?? user?.id ?? user?.sub ?? '0');
  },
);