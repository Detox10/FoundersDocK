import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { CreateMentorshipRequestInput, DiscoveryQuery } from '@innovanta/validators';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MentorshipService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
  ) {}

  async listMentors(query: DiscoveryQuery) {
    const skip = (query.page - 1) * query.limit;
    const where = {
      isActive: true,
      role: 'MENTOR' as const,
      profile: {
        is: {
          visibility: 'PUBLIC' as const,
          ...(query.q
            ? {
                OR: [
                  { displayName: { contains: query.q, mode: 'insensitive' as const } },
                  { headline: { contains: query.q, mode: 'insensitive' as const } },
                ],
              }
            : {}),
        },
      },
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: query.limit,
        select: {
          id: true,
          role: true,
          profile: {
            select: { displayName: true, headline: true, skills: true, location: true },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, page: query.page, limit: query.limit, total };
  }

  async listMySessions(userId: string) {
    return this.prisma.mentorshipSession.findMany({
      where: { OR: [{ mentorId: userId }, { menteeId: userId }] },
      orderBy: { createdAt: 'desc' },
      include: {
        mentor: { select: { id: true, profile: { select: { displayName: true } } } },
        mentee: { select: { id: true, profile: { select: { displayName: true } } } },
      },
    });
  }

  async requestSession(menteeId: string, input: CreateMentorshipRequestInput) {
    if (menteeId === input.mentorId) {
      throw new BadRequestException({
        code: 'INVALID_MENTOR',
        message: 'You cannot request mentorship from yourself.',
      });
    }

    const mentor = await this.prisma.user.findUnique({
      where: { id: input.mentorId },
      select: { id: true, isActive: true },
    });
    if (!mentor || !mentor.isActive) {
      throw new NotFoundException({ code: 'MENTOR_NOT_FOUND', message: 'Mentor not found.' });
    }

    const session = await this.prisma.mentorshipSession.create({
      data: {
        mentorId: input.mentorId,
        menteeId,
        topic: input.topic,
        notes: input.notes,
      },
    });

    await this.notifications?.createNotification(
      input.mentorId,
      'MENTORSHIP_REQUEST',
      'New mentorship request',
      input.topic,
    );

    return session;
  }

  async respond(sessionId: string, actorId: string, action: 'accept' | 'decline') {
    const session = await this.prisma.mentorshipSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) {
      throw new NotFoundException({
        code: 'MENTORSHIP_NOT_FOUND',
        message: 'Mentorship session not found.',
      });
    }
    AuthorizationPolicy.assertOwner(
      session.mentorId,
      actorId,
      'Only the assigned mentor can respond to this request.',
    );
    if (session.status !== 'REQUESTED') {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: 'Only requested mentorship sessions can be accepted or declined.',
      });
    }

    const updated = await this.prisma.mentorshipSession.update({
      where: { id: sessionId },
      data: { status: action === 'accept' ? 'ACCEPTED' : 'DECLINED' },
    });

    await this.notifications?.createNotification(
      session.menteeId,
      'MENTORSHIP_UPDATED',
      `Mentorship request ${action === 'accept' ? 'accepted' : 'declined'}`,
      session.topic,
    );

    return updated;
  }
}
