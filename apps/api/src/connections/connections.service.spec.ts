import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ConnectionsService, canonicalizePair } from './connections.service';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';

describe('ConnectionsService (Canonical & Atomic)', () => {
  it('normalizes unordered pairs identically regardless of request direction', () => {
    expect(canonicalizePair(USER_A, USER_B)).toEqual([USER_A, USER_B]);
    expect(canonicalizePair(USER_B, USER_A)).toEqual([USER_A, USER_B]);
  });

  it('prevents self-connection, duplicate pending/accepted requests, and maps P2002 to 409', async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: USER_B, isActive: true }) },
      $transaction: vi
        .fn()
        .mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            connectionRequest: {
              findUnique: vi.fn().mockResolvedValue({ id: 'c1', status: 'PENDING' }),
            },
          }),
        )
        .mockRejectedValueOnce({ code: 'P2002' }),
    } as unknown as PrismaService;

    const service = new ConnectionsService(prisma);

    await expect(service.sendRequest(USER_A, { recipientId: USER_A })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.sendRequest(USER_A, { recipientId: USER_B })).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.sendRequest(USER_A, { recipientId: USER_B })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('enforces atomic PENDING->ACCEPTED transition and notifies BOTH users on accept', async () => {
    const createNotification = vi.fn().mockResolvedValue({ id: 'n1' });
    const notifications = { createNotification } as unknown as NotificationsService;

    const prisma = {
      $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          connectionRequest: {
            findUnique: vi.fn().mockResolvedValue({
              id: 'c1',
              requesterId: USER_A,
              recipientId: USER_B,
              status: 'PENDING',
            }),
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
            findUniqueOrThrow: vi.fn().mockResolvedValue({
              id: 'c1',
              requesterId: USER_A,
              recipientId: USER_B,
              status: 'ACCEPTED',
            }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ConnectionsService(prisma, notifications);
    const updated = await service.respond('c1', USER_B, 'accept');

    expect(updated.status).toBe('ACCEPTED');
    expect(createNotification).toHaveBeenCalledTimes(2);
    expect(createNotification).toHaveBeenCalledWith(
      USER_A,
      'CONNECTION_ACCEPTED',
      expect.any(String),
      expect.any(String),
    );
    expect(createNotification).toHaveBeenCalledWith(
      USER_B,
      'CONNECTION_ACCEPTED',
      expect.any(String),
      expect.any(String),
    );
  });

  it('rejects concurrent respond race when atomic updateMany count is 0', async () => {
    const prisma = {
      $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          connectionRequest: {
            findUnique: vi.fn().mockResolvedValue({
              id: 'c1',
              requesterId: USER_A,
              recipientId: USER_B,
              status: 'PENDING',
            }),
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ConnectionsService(prisma);
    await expect(service.respond('c1', USER_B, 'accept')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('allows requester-only cancel on PENDING and participant delete on ACCEPTED', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      $transaction: vi
        .fn()
        .mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            connectionRequest: {
              findUnique: vi.fn().mockResolvedValue({
                id: 'c1',
                requesterId: USER_A,
                recipientId: USER_B,
                status: 'PENDING',
              }),
            },
          }),
        )
        .mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            connectionRequest: {
              findUnique: vi.fn().mockResolvedValue({
                id: 'c1',
                requesterId: USER_A,
                recipientId: USER_B,
                status: 'ACCEPTED',
              }),
            },
          }),
        )
        .mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            connectionRequest: {
              findUnique: vi.fn().mockResolvedValue({
                id: 'c1',
                requesterId: USER_A,
                recipientId: USER_B,
                status: 'ACCEPTED',
              }),
              deleteMany,
            },
          }),
        ),
    } as unknown as PrismaService;

    const service = new ConnectionsService(prisma);

    await expect(service.removeOrCancel('c1', USER_B)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.removeOrCancel('c1', USER_C)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.removeOrCancel('c1', USER_B)).resolves.toEqual({
      deleted: true,
      id: 'c1',
    });
  });

  it('applies bounded pagination in listForUser', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      connectionRequest: { findMany },
    } as unknown as PrismaService;

    const service = new ConnectionsService(prisma);
    const res = await service.listForUser(USER_A, { page: 2, limit: 25, direction: 'all' });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 25, take: 25 }));
    expect(res.page).toBe(2);
    expect(res.limit).toBe(25);
  });
});
