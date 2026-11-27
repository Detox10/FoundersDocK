import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { ConnectionFilterQuery, CreateConnectionInput } from '@innovanta/validators';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export function canonicalizePair(userIdA: string, userIdB: string): [string, string] {
  return userIdA < userIdB ? [userIdA, userIdB] : [userIdB, userIdA];
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class ConnectionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
  ) {}

  async listForUser(
    userId: string,
    query: ConnectionFilterQuery = { page: 1, limit: 20, direction: 'all' },
  ) {
    const skip = (query.page - 1) * query.limit;
    const directionFilter =
      query.direction === 'incoming'
        ? { recipientId: userId }
        : query.direction === 'outgoing'
          ? { requesterId: userId }
          : { OR: [{ requesterId: userId }, { recipientId: userId }] };

    const where = {
      ...directionFilter,
      ...(query.status ? { status: query.status } : {}),
    };

    const records = await this.prisma.connectionRequest.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip,
      take: query.limit,
      include: {
        requester: {
          select: {
            id: true,
            profile: { select: { username: true, displayName: true, headline: true, skills: true } },
          },
        },
        recipient: {
          select: {
            id: true,
            profile: { select: { username: true, displayName: true, headline: true, skills: true } },
          },
        },
      },
    });

    return {
      accepted: records.filter((r) => r.status === 'ACCEPTED'),
      incoming: records.filter((r) => r.status === 'PENDING' && r.recipientId === userId),
      outgoing: records.filter((r) => r.status === 'PENDING' && r.requesterId === userId),
      rejected: records.filter((r) => r.status === 'REJECTED' || r.status === 'DECLINED'),
      cancelled: records.filter((r) => r.status === 'CANCELLED'),
      page: query.page,
      limit: query.limit,
    };
  }

  async sendRequest(requesterId: string, input: CreateConnectionInput) {
    if (requesterId === input.recipientId) {
      throw new BadRequestException({
        code: 'INVALID_CONNECTION_TARGET',
        message: 'You cannot send a connection request to yourself.',
      });
    }

    const recipient = await this.prisma.user.findUnique({
      where: { id: input.recipientId },
      select: { id: true, isActive: true },
    });
    if (!recipient || !recipient.isActive) {
      throw new NotFoundException({
        code: 'RECIPIENT_NOT_FOUND',
        message: 'Target user not found.',
      });
    }

    const [pairUserA, pairUserB] = canonicalizePair(requesterId, input.recipientId);

    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.connectionRequest.findUnique({
          where: { pairUserA_pairUserB: { pairUserA, pairUserB } },
          select: { id: true, status: true },
        });

        if (existing && (existing.status === 'PENDING' || existing.status === 'ACCEPTED')) {
          throw new ConflictException({
            code: 'CONNECTION_ALREADY_EXISTS',
            message: 'A connection or pending request already exists between these users.',
          });
        }
        if (existing && existing.status === 'BLOCKED') {
          throw new ForbiddenException({
            code: 'CONNECTION_BLOCKED',
            message: 'Cannot connect with this user.',
          });
        }

        if (existing) {
          return tx.connectionRequest.update({
            where: { id: existing.id },
            data: {
              requesterId,
              recipientId: input.recipientId,
              status: 'PENDING',
              message: input.message ?? null,
            },
          });
        }

        return tx.connectionRequest.create({
          data: {
            requesterId,
            recipientId: input.recipientId,
            pairUserA,
            pairUserB,
            status: 'PENDING',
            message: input.message,
          },
        });
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ConflictException({
          code: 'CONNECTION_ALREADY_EXISTS',
          message: 'A connection or pending request already exists between these users.',
        });
      }
      throw err;
    }

    await this.notifications?.createNotification(
      input.recipientId,
      'CONNECTION_REQUEST',
      'New connection request',
      input.message ?? 'A member invited you to connect.',
    );

    return result;
  }

  async respond(requestId: string, actorId: string, action: 'accept' | 'reject') {
    const nextStatus = action === 'accept' ? 'ACCEPTED' : 'REJECTED';

    const updated = await this.prisma.$transaction(async (tx) => {
      const request = await tx.connectionRequest.findUnique({
        where: { id: requestId },
      });
      if (!request) {
        throw new NotFoundException({
          code: 'CONNECTION_NOT_FOUND',
          message: 'Connection request not found.',
        });
      }
      AuthorizationPolicy.assertOwner(
        request.recipientId,
        actorId,
        'Only the recipient can respond to this connection request.',
      );
      if (request.status !== 'PENDING') {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: 'Only pending connection requests can be accepted or rejected.',
        });
      }

      const atomic = await tx.connectionRequest.updateMany({
        where: {
          id: requestId,
          recipientId: actorId,
          status: 'PENDING',
        },
        data: { status: nextStatus },
      });

      if (atomic.count === 0) {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: 'Connection request was already processed.',
        });
      }

      return tx.connectionRequest.findUniqueOrThrow({ where: { id: requestId } });
    });

    if (action === 'accept') {
      await Promise.all([
        this.notifications?.createNotification(
          updated.requesterId,
          'CONNECTION_ACCEPTED',
          'Connection accepted',
          'Your connection request was accepted.',
        ),
        this.notifications?.createNotification(
          updated.recipientId,
          'CONNECTION_ACCEPTED',
          'Connection confirmed',
          'You are now connected.',
        ),
      ]);
    }

    return updated;
  }

  async cancelRequest(requestId: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.connectionRequest.findUnique({
        where: { id: requestId },
        select: { id: true, requesterId: true, status: true },
      });
      if (!request) {
        throw new NotFoundException({
          code: 'CONNECTION_NOT_FOUND',
          message: 'Connection request not found.',
        });
      }
      AuthorizationPolicy.assertOwner(
        request.requesterId,
        actorId,
        'Only the requester can cancel a pending connection request.',
      );
      if (request.status !== 'PENDING') {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: 'Only pending connection requests can be cancelled.',
        });
      }

      const updated = await tx.connectionRequest.updateMany({
        where: { id: requestId, requesterId: actorId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      if (updated.count === 0) {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: 'Connection request state changed concurrently.',
        });
      }

      return tx.connectionRequest.findUniqueOrThrow({ where: { id: requestId } });
    });
  }

  async removeOrCancel(requestId: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.connectionRequest.findUnique({
        where: { id: requestId },
        select: { id: true, requesterId: true, recipientId: true, status: true },
      });
      if (!request) {
        throw new NotFoundException({
          code: 'CONNECTION_NOT_FOUND',
          message: 'Connection request not found.',
        });
      }

      if (request.status === 'PENDING') {
        AuthorizationPolicy.assertOwner(
          request.requesterId,
          actorId,
          'Only the requester can cancel a pending connection request.',
        );
      } else {
        AuthorizationPolicy.assertParticipant(
          [request.requesterId, request.recipientId],
          actorId,
          'You are not a participant in this connection.',
        );
      }

      const deleted = await tx.connectionRequest.deleteMany({
        where: { id: requestId, status: request.status },
      });
      if (deleted.count === 0) {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: 'Connection state changed concurrently; please retry.',
        });
      }

      return { deleted: true, id: requestId };
    });
  }
}
