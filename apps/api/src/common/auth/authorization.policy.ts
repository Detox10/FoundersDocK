import { ForbiddenException } from '@nestjs/common';

export type AppRole = 'MEMBER' | 'MENTOR' | 'INVESTOR' | 'MODERATOR' | 'ADMIN';

/**
 * Centralized RBAC and resource-ownership policy helpers.
 */
export class AuthorizationPolicy {
  static assertRole(actorRole: string, allowedRoles: readonly AppRole[], message?: string): void {
    if (!allowedRoles.includes(actorRole as AppRole)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: message ?? 'Insufficient role privileges for this action.',
      });
    }
  }

  static assertOwner(
    ownerId: string | null | undefined,
    actorId: string,
    message = 'Only the resource owner can perform this action.',
  ): void {
    if (!ownerId || ownerId !== actorId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message });
    }
  }

  static assertParticipant(
    participantIds: readonly string[],
    actorId: string,
    message = 'You are not an authorized participant for this resource.',
  ): void {
    if (!participantIds.includes(actorId)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message });
    }
  }
}
