import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import type {
  ChangePasswordInput,
  ConfirmPasswordResetInput,
  DeleteAccountInput,
  LoginInput,
  RegisterInput,
  RequestPasswordResetInput,
} from '@innovanta/validators';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  PASSWORD_RESET_TTL_MS,
  SESSION_IDLE_TTL_MS,
  SESSION_TOUCH_INTERVAL_MS,
  SESSION_TTL_MS,
  type AuthenticatedUser,
} from './auth.constants';
import { PasswordResetMailer } from './password-reset-mailer';

const DELETED_EMAIL_SUFFIX = '@deleted.foundersdock.invalid';

@Injectable()
export class AuthService {
  private readonly memoryLoginFailures = new Map<string, { count: number; expiresAt: number }>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(PasswordResetMailer) private readonly mailer?: PasswordResetMailer,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  async verifyPassword(
    password: string,
    storedHash: string | null | undefined,
  ): Promise<boolean> {
    if (!storedHash || !storedHash.startsWith('$argon2')) {
      return false;
    }
    try {
      return await argon2.verify(storedHash, password);
    } catch {
      return false;
    }
  }

  private async findActiveUserByEmail(normalizedEmail: string) {
    if (typeof this.prisma.user.findFirst === 'function') {
      return this.prisma.user.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: 'insensitive' },
          deletedAt: null,
        },
        include: {
          profile: {
            select: { username: true, displayName: true },
          },
        },
      });
    }

    return this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        profile: {
          select: { username: true, displayName: true },
        },
      },
    });
  }

  private isEmailUniqueViolation(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 'P2002'
    );
  }

  async register(input: RegisterInput, userAgent?: string) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.findActiveUserByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email already exists. Please sign in or reset your password.',
      });
    }

    const cleanRef = input.ref?.replace(/^@/, '').trim().toLowerCase();
    let referredByUserId: string | null = null;
    if (cleanRef && cleanRef.length >= 3 && cleanRef.length <= 40 && /^[a-z0-9_-]+$/i.test(cleanRef)) {
      const referrerProfile = await this.prisma.profile?.findFirst?.({
        where: {
          username: { equals: cleanRef, mode: 'insensitive' },
          user: {
            is: {
              isActive: true,
              deletedAt: null,
              NOT: { email: { endsWith: DELETED_EMAIL_SUFFIX } },
            },
          },
        },
        select: { userId: true },
      });
      if (referrerProfile?.userId) {
        referredByUserId = referrerProfile.userId;
      }
    }

    const passwordHash = await this.hashPassword(input.password);
    let user;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        return tx.user.create({
          data: {
            email: normalizedEmail,
            passwordHash,
            role: 'MEMBER', // Never accept client-supplied roles on registration.
            ...(referredByUserId ? { referredByUserId } : {}),
            profile: {
              create: {
                displayName: input.displayName,
              },
            },
          },
          select: {
            id: true,
            email: true,
            role: true,
            profile: true,
          },
        });
      });
    } catch (err) {
      if (this.isEmailUniqueViolation(err)) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message:
            'An account with this email already exists. Please sign in or reset your password.',
        });
      }
      throw err;
    }

    const token = await this.issueSession(user.id, userAgent);
    return { user, hasProfile: Boolean(user.profile), token };
  }

  async login(input: LoginInput, userAgent?: string) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const failKey = this.loginFailureKey(normalizedEmail);
    await this.assertLoginNotLocked(failKey);

    const user = await this.findActiveUserByEmail(normalizedEmail);

    if (!user || !user.isActive || user.deletedAt !== null || user.email.endsWith(DELETED_EMAIL_SUFFIX)) {
      await this.recordFailedLogin(failKey);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException({
        code: 'OAUTH_ONLY_ACCOUNT',
        message:
          'This account uses Google or GitHub sign-in. Continue with Google/GitHub or use Reset password to set a password.',
      });
    }

    if (!(await this.verifyPassword(input.password, user.passwordHash))) {
      await this.recordFailedLogin(failKey);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    await this.clearFailedLogins(failKey);

    // Upgrade heavier legacy Argon2id params asynchronously without delaying sign-in.
    if (
      !user.passwordHash.includes('m=19456,t=2,p=1') &&
      typeof this.prisma.user.update === 'function'
    ) {
      void this.hashPassword(input.password)
        .then((upgradedHash) =>
          this.prisma.user.update({
            where: { id: user.id },
            data: { passwordHash: upgradedHash },
          }),
        )
        .catch(() => undefined);
    }

    const token = await this.issueSession(user.id, userAgent);
    const { passwordHash: _omitted, deletedAt: _del, ...safeUser } = user;
    return {
      user: safeUser,
      hasProfile: Boolean(user.profile),
      token,
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const tokenHash = this.hashToken(rawToken);
    await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async authenticateToken(rawToken: string | undefined): Promise<AuthenticatedUser | null> {
    if (!rawToken || rawToken.length < 16) return null;

    const tokenHash = this.hashToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        revokedAt: true,
        expiresAt: true,
        lastSeenAt: true,
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            deletedAt: true,
          },
        },
      },
    });

    const now = new Date();
    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      return null;
    }
    if (now.getTime() - session.lastSeenAt.getTime() > SESSION_IDLE_TTL_MS) {
      await this.prisma.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
      return null;
    }
    if (!session.user.isActive || session.user.deletedAt !== null) {
      return null;
    }

    if (now.getTime() - session.lastSeenAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
      if (typeof this.prisma.session.update === 'function') {
        await this.prisma.session.update({
          where: { id: session.id },
          data: {
            lastSeenAt: now,
            expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
          },
        });
      }
    }

    return {
      id: session.user.id,
      email: session.user.email,
      role: session.user.role,
      sessionId: session.id,
    };
  }

  async authenticateSessionById(
    sessionId: string,
    expectedUserId?: string,
  ): Promise<AuthenticatedUser | null> {
    if (!sessionId) return null;

    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        expiresAt: true,
        lastSeenAt: true,
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            deletedAt: true,
          },
        },
      },
    });

    const now = new Date();
    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      return null;
    }
    if (expectedUserId && session.userId !== expectedUserId) {
      return null;
    }
    if (now.getTime() - session.lastSeenAt.getTime() > SESSION_IDLE_TTL_MS) {
      await this.prisma.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
      return null;
    }
    if (!session.user.isActive || session.user.deletedAt !== null) {
      return null;
    }

    return {
      id: session.user.id,
      email: session.user.email,
      role: session.user.role,
      sessionId: session.id,
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        deletedAt: true,
        createdAt: true,
        profile: true,
      },
    });

    if (!user || user.isActive === false || user.deletedAt !== null) {
      throw new UnauthorizedException({
        code: 'SESSION_INVALID',
        message: 'Authenticated user no longer exists.',
      });
    }
    const { isActive: _active, deletedAt: _deleted, ...safeUser } = user;
    return safeUser;
  }

  async listSessions(userId: string, currentSessionId?: string) {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastSeenAt: 'desc' },
      take: 50,
      select: {
        id: true,
        userAgent: true,
        lastSeenAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    return sessions.map((session) => ({
      id: session.id,
      deviceLabel: this.formatDeviceLabel(session.userAgent),
      userAgent: session.userAgent ? session.userAgent.slice(0, 120) : null,
      lastSeenAt: session.lastSeenAt,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
      isCurrent: Boolean(currentSessionId && session.id === currentSessionId),
    }));
  }

  async revokeOtherSessions(userId: string, currentSessionId?: string) {
    if (!currentSessionId) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Active session is required.',
      });
    }

    const result = await this.prisma.session.deleteMany({
      where: {
        userId,
        id: { not: currentSessionId },
      },
    });

    if (typeof this.prisma.auditLog?.create === 'function') {
      await this.prisma.auditLog.create({
        data: {
          actorId: userId,
          action: 'SESSIONS_REVOKED',
          targetType: 'USER',
          targetId: userId,
          metadata: { revokedCount: result.count },
        },
      });
    }

    return { ok: true, revokedCount: result.count };
  }

  async revokeSession(sessionId: string, actorId: string, currentSessionId?: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { id: true, userId: true },
    });
    if (!session || session.userId !== actorId) {
      throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'Session not found.' });
    }
    if (currentSessionId && session.id === currentSessionId) {
      throw new BadRequestException({
        code: 'CANNOT_REVOKE_CURRENT_SESSION',
        message: 'Use Sign out to end your current active session.',
      });
    }

    await this.prisma.session.deleteMany({
      where: { id: sessionId, userId: actorId },
    });
    return { ok: true, revoked: true, id: sessionId };
  }

  private formatDeviceLabel(userAgent: string | null): string {
    if (!userAgent) return 'Unknown device';
    const ua = userAgent.toLowerCase();
    const browser = ua.includes('edg/')
      ? 'Edge'
      : ua.includes('chrome/') || ua.includes('crios/')
        ? 'Chrome'
        : ua.includes('firefox/') || ua.includes('fxios/')
          ? 'Firefox'
          : ua.includes('safari/') && !ua.includes('chrome')
            ? 'Safari'
            : ua.includes('curl') || ua.includes('node') || ua.includes('playwright')
              ? 'Automated Client'
              : 'Browser';
    const os = ua.includes('windows')
      ? 'Windows'
      : ua.includes('iphone') || ua.includes('ipad')
        ? 'iOS'
        : ua.includes('mac os') || ua.includes('macintosh')
          ? 'macOS'
          : ua.includes('android')
            ? 'Android'
            : ua.includes('linux')
              ? 'Linux'
              : 'Desktop';
    return `${browser} on ${os}`;
  }

  async changePassword(userId: string, input: ChangePasswordInput, userAgent?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true, isActive: true, deletedAt: true },
    });
    if (!user || !user.isActive || user.deletedAt != null) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Account unavailable.' });
    }
    if (!(await this.verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Current password is incorrect.',
      });
    }
    if (input.newPassword === input.currentPassword) {
      throw new BadRequestException({
        code: 'PASSWORD_UNCHANGED',
        message: 'New password must be different from your current password.',
      });
    }

    const newHash = await this.hashPassword(input.newPassword);
    const now = new Date();
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.session.create({
        data: {
          userId,
          tokenHash,
          userAgent: userAgent?.slice(0, 256),
          lastSeenAt: now,
          expiresAt,
        },
      });
      if (typeof tx.auditLog?.create === 'function') {
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'PASSWORD_CHANGED',
            targetType: 'USER',
            targetId: userId,
            metadata: { sessionsRevoked: true },
          },
        });
      }
    });

    return {
      ok: true,
      changed: true,
      token: rawToken,
      message: 'Password updated. All previous sessions were signed out.',
    };
  }

  async requestPasswordReset(input: RequestPasswordResetInput) {
    if (this.mailer) {
      this.mailer.assertConfiguredForReset();
    } else if (process.env.NODE_ENV === 'production' && !process.env.RESEND_API_KEY?.trim()) {
      throw new ServiceUnavailableException(
        'Password reset email delivery is not configured yet. Please contact support or sign in to change your password.',
      );
    }

    const genericResponse = {
      ok: true,
      accepted: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
    };
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, isActive: true, deletedAt: true },
    });
    if (
      !user ||
      !user.isActive ||
      user.deletedAt !== null ||
      user.email.endsWith(DELETED_EMAIL_SUFFIX)
    ) {
      return genericResponse;
    }

    const rawResetToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawResetToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const primaryOrigin =
      process.env.WEB_ORIGIN?.split(',')[0]?.trim().replace(/\/$/, '') || 'http://localhost:3000';
    const resetUrl = `${primaryOrigin}/auth?mode=reset&token=${encodeURIComponent(rawResetToken)}`;
    if (this.mailer) {
      await this.mailer.sendPasswordReset(user.email, resetUrl);
    }

    return genericResponse;
  }

  async confirmPasswordReset(input: ConfirmPasswordResetInput) {
    const tokenHash = this.hashToken(input.token);
    const now = new Date();
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        usedAt: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            email: true,
            isActive: true,
            deletedAt: true,
          },
        },
      },
    });

    if (
      !record ||
      record.usedAt !== null ||
      record.expiresAt <= now ||
      (record.user &&
        (!record.user.isActive ||
          record.user.deletedAt !== null ||
          record.user.email.endsWith(DELETED_EMAIL_SUFFIX)))
    ) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'Reset link is invalid or expired.',
      });
    }

    const newHash = await this.hashPassword(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      const marked = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (marked.count === 0) {
        throw new BadRequestException({
          code: 'INVALID_RESET_TOKEN',
          message: 'Reset link is invalid or expired.',
        });
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash },
      });
      await tx.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    return {
      ok: true,
      reset: true,
      message: 'Password updated. Please sign in with your new password.',
    };
  }

  async deleteAccount(userId: string, input: DeleteAccountInput) {
    if (input.confirmation !== 'DELETE') {
      throw new BadRequestException({
        code: 'INVALID_CONFIRMATION',
        message: 'Type DELETE to permanently delete your account.',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        isActive: true,
        deletedAt: true,
        profile: { select: { username: true } },
      },
    });
    if (!user || !user.isActive || user.deletedAt !== null) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Account unavailable.' });
    }
    if (user.passwordHash !== null) {
      if (!input.currentPassword || !(await this.verifyPassword(input.currentPassword, user.passwordHash))) {
        throw new UnauthorizedException({
          code: 'INVALID_CREDENTIALS',
          message: 'Current password is incorrect.',
        });
      }
    } else {
      const normalizedConfirmEmail = input.confirmEmail?.trim().toLowerCase();
      if (!normalizedConfirmEmail || normalizedConfirmEmail !== user.email.trim().toLowerCase()) {
        throw new UnauthorizedException({
          code: 'INVALID_EMAIL_CONFIRMATION',
          message: 'Enter your registered account email to confirm deletion.',
        });
      }
    }

    const now = new Date();
    const deletedEmail = `deleted_${user.id}${DELETED_EMAIL_SUFFIX}`;
    const revokedPasswordHash = `DELETED_ACCOUNT_${randomBytes(24).toString('hex')}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { userId } });
      await tx.oAuthAccount?.deleteMany?.({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.connectionRequest.deleteMany({
        where: {
          status: 'PENDING',
          OR: [{ requesterId: userId }, { recipientId: userId }],
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          email: deletedEmail,
          passwordHash: revokedPasswordHash,
          isActive: false,
          deletedAt: now,
          referredByUserId: null,
        },
      });
      await tx.profile.updateMany({
        where: { userId },
        data: {
          displayName: 'Deleted User',
          username: null,
          headline: null,
          bio: null,
          location: null,
          skills: [],
          interests: [],
          websiteUrl: null,
          avatarUrl: null,
          portfolioUrl: null,
          visibility: 'PRIVATE',
        },
      });
      if (typeof tx.auditLog?.create === 'function') {
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'ACCOUNT_DELETED',
            targetType: 'USER',
            targetId: userId,
            metadata: {},
          },
        });
      }
    });

    await Promise.all([
      this.cache?.del('profile', userId.toLowerCase()),
      user.profile?.username
        ? this.cache?.del('profile', user.profile.username.toLowerCase())
        : Promise.resolve(),
      this.cache?.invalidatePrefix('profile-list', ''),
    ]);

    return {
      ok: true,
      message: 'Your account and personal data have been permanently deleted.',
    };
  }

  async issueSession(userId: string, userAgent?: string): Promise<string> {
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash,
        userAgent: userAgent?.slice(0, 256),
        lastSeenAt: now,
        expiresAt,
      },
    });

    return rawToken;
  }

  async exportAccountData(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        creditBalance: true,
        emailDigestOptIn: true,
        createdAt: true,
        isActive: true,
        deletedAt: true,
      },
    });
    if (!user || !user.isActive || user.deletedAt !== null) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Account unavailable.' });
    }

    const [
      profile,
      linkedProviders,
      projects,
      validationCampaigns,
      testSubmissions,
      ownedCohorts,
      enrolledCohorts,
      creditLedger,
    ] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { userId },
        select: {
          username: true,
          displayName: true,
          headline: true,
          bio: true,
          skills: true,
          interests: true,
          location: true,
          websiteUrl: true,
          avatarUrl: true,
          portfolioUrl: true,
          visibility: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.oAuthAccount.findMany({
        where: { userId },
        select: { provider: true, providerUsername: true, createdAt: true },
      }),
      this.prisma.projectMember.findMany({
        where: { userId },
        select: {
          role: true,
          joinedAt: true,
          project: {
            select: {
              id: true,
              slug: true,
              name: true,
              description: true,
              stage: true,
              status: true,
              isPrivate: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.testCampaign.findMany({
        where: { creatorId: userId },
        select: {
          id: true,
          projectId: true,
          title: true,
          summary: true,
          status: true,
          targetUrl: true,
          publishedAt: true,
          closedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.testSubmission.findMany({
        where: { testerId: userId },
        select: {
          id: true,
          campaignId: true,
          missionId: true,
          findings: true,
          severity: true,
          evidenceUrl: true,
          status: true,
          reviewNote: true,
          createdAt: true,
        },
      }),
      this.prisma.cohort.findMany({
        where: { ownerId: userId },
        select: { id: true, slug: true, name: true, organization: true, createdAt: true },
      }),
      this.prisma.cohortProject.findMany({
        where: { project: { members: { some: { userId } } } },
        select: {
          joinedAt: true,
          projectId: true,
          cohort: { select: { id: true, slug: true, name: true, organization: true } },
        },
      }),
      this.prisma.creditLedger.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          delta: true,
          reason: true,
          referenceType: true,
          referenceId: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        creditBalance: user.creditBalance,
        emailDigestOptIn: user.emailDigestOptIn,
        createdAt: user.createdAt,
      },
      profile,
      linkedProviders,
      projects,
      validationCampaigns,
      testSubmissions,
      cohortMemberships: {
        owned: ownedCohorts,
        enrolled: enrolledCohorts,
      },
      creditLedger,
    };
  }

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private loginFailureKey(normalizedEmail: string): string {
    return `auth:fail:${createHash('sha256').update(normalizedEmail).digest('hex')}`;
  }

  private async assertLoginNotLocked(failKey: string): Promise<void> {
    const client = typeof this.cache?.getClient === 'function' ? this.cache.getClient() : null;
    if (client) {
      try {
        const raw = await client.get(failKey);
        const count = raw ? Number(raw) : 0;
        if (Number.isFinite(count) && count >= 10) {
          throw new HttpException(
            {
              code: 'TOO_MANY_LOGIN_ATTEMPTS',
              message: 'Too many failed sign-in attempts. Please wait 15 minutes before trying again.',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        return;
      } catch (err) {
        if (err instanceof HttpException) throw err;
      }
    }

    const existing = this.memoryLoginFailures.get(failKey);
    if (existing) {
      if (existing.expiresAt <= Date.now()) {
        this.memoryLoginFailures.delete(failKey);
      } else if (existing.count >= 10) {
        throw new HttpException(
          {
            code: 'TOO_MANY_LOGIN_ATTEMPTS',
            message: 'Too many failed sign-in attempts. Please wait 15 minutes before trying again.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  private async recordFailedLogin(failKey: string): Promise<void> {
    const ttlSeconds = 15 * 60;
    const ttlMs = ttlSeconds * 1000;
    const client = typeof this.cache?.getClient === 'function' ? this.cache.getClient() : null;
    if (client) {
      try {
        const count = await client.incr(failKey);
        if (count === 1 || (await client.pttl(failKey)) < 0) {
          await client.pexpire(failKey, ttlMs);
        }
        return;
      } catch {
        // Fall through to bounded in-memory tracking
      }
    }

    const now = Date.now();
    if (this.memoryLoginFailures.size >= 10_000) {
      for (const [k, v] of this.memoryLoginFailures.entries()) {
        if (v.expiresAt <= now) this.memoryLoginFailures.delete(k);
      }
      if (this.memoryLoginFailures.size >= 10_000) {
        const oldestKey = this.memoryLoginFailures.keys().next().value;
        if (oldestKey) this.memoryLoginFailures.delete(oldestKey);
      }
    }

    const existing = this.memoryLoginFailures.get(failKey);
    if (!existing || existing.expiresAt <= now) {
      this.memoryLoginFailures.set(failKey, { count: 1, expiresAt: now + ttlMs });
    } else {
      existing.count += 1;
    }
  }

  private async clearFailedLogins(failKey: string): Promise<void> {
    this.memoryLoginFailures.delete(failKey);
    const client = typeof this.cache?.getClient === 'function' ? this.cache.getClient() : null;
    if (client) {
      try {
        await client.del(failKey);
      } catch {
        // Best-effort clear
      }
    }
  }
}
