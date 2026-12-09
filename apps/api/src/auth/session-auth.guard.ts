import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  extractSessionCookie,
  parseCookieHeader,
  type AuthenticatedRequest,
} from './auth.constants';
import { AuthService } from './auth.service';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(@Optional() @Inject(AuthService) private readonly authService?: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookies = parseCookieHeader(request.headers?.cookie);
    const user = this.authService
      ? await this.authService.authenticateToken(extractSessionCookie(cookies))
      : null;
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      });
    }
    request.user = user;
    return true;
  }
}

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookies = parseCookieHeader(request.headers?.cookie);
    const token = extractSessionCookie(cookies);
    if (token) {
      const user = await this.authService.authenticateToken(token);
      if (user) {
        request.user = user;
      }
    }
    return true;
  }
}

@Injectable()
export class AdminRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || request.user.role !== 'ADMIN') {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Administrator access is required.',
      });
    }
    return true;
  }
}

@Injectable()
export class ModeratorOrAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (
      !request.user ||
      (request.user.role !== 'MODERATOR' && request.user.role !== 'ADMIN')
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Moderator or administrator privileges are required.',
      });
    }
    return true;
  }
}
