import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { TrainerController } from './trainer.controller';
import { TrainerService } from './trainer.service';

@Module({
  imports: [NotificationsModule],
  controllers: [TrainerController],
  providers: [TrainerService],
})
export class TrainerModule {}
