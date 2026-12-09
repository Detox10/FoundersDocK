import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OAuthController } from './oauth.controller';
import { OAuthService } from './oauth.service';
import { PasswordResetMailer } from './password-reset-mailer';
import { RealtimeTicketService } from './realtime-ticket.service';
import {
  AdminRoleGuard,
  ModeratorOrAdminGuard,
  OptionalAuthGuard,
  SessionAuthGuard,
} from './session-auth.guard';

@Global()
@Module({
  controllers: [AuthController, OAuthController],
  providers: [
    AuthService,
    OAuthService,
    PasswordResetMailer,
    RealtimeTicketService,
    SessionAuthGuard,
    OptionalAuthGuard,
    AdminRoleGuard,
    ModeratorOrAdminGuard,
  ],
  exports: [
    AuthService,
    OAuthService,
    PasswordResetMailer,
    RealtimeTicketService,
    SessionAuthGuard,
    OptionalAuthGuard,
    AdminRoleGuard,
    ModeratorOrAdminGuard,
  ],
})
export class AuthModule {}
