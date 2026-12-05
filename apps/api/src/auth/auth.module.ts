import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordResetMailer } from './password-reset-mailer';
import { RealtimeTicketService } from './realtime-ticket.service';
import { AdminRoleGuard, OptionalAuthGuard, SessionAuthGuard } from './session-auth.guard';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordResetMailer,
    RealtimeTicketService,
    SessionAuthGuard,
    OptionalAuthGuard,
    AdminRoleGuard,
  ],
  exports: [
    AuthService,
    PasswordResetMailer,
    RealtimeTicketService,
    SessionAuthGuard,
    OptionalAuthGuard,
    AdminRoleGuard,
  ],
})
export class AuthModule {}
