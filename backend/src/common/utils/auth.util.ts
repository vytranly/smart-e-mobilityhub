import { UnauthorizedException } from '@nestjs/common';

export interface AuthUser {
  userId?: string;
  id?: string;
  sub?: string;
  role: string;
}

export function requireUserId(user?: AuthUser): bigint {
  const rawId = user?.userId ?? user?.id ?? user?.sub;
  if (!rawId || !/^\d+$/.test(String(rawId))) {
    throw new UnauthorizedException('Token không hợp lệ hoặc thiếu định danh người dùng.');
  }
  return BigInt(rawId);
}