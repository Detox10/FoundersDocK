import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminRoleGuard, OptionalAuthGuard, SessionAuthGuard } from './session-auth.guard';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionAuthGuard, OptionalAuthGuard, AdminRoleGuard],
  exports: [AuthService, SessionAuthGuard, OptionalAuthGuard, AdminRoleGuard],
})
export class AuthModule {}
