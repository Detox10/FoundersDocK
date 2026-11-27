import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OutboxService } from './outbox.service';
import { RealtimeGateway } from './realtime.gateway';

@Global()
@Module({
  imports: [AuthModule],
  providers: [OutboxService, RealtimeGateway],
  exports: [OutboxService, RealtimeGateway],
})
export class RealtimeModule {}
