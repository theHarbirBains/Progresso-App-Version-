import { Module } from '@nestjs/common';
import { ClientActivityService } from './client-activity.service';
import { InternalTriggerGuard } from './internal-trigger.guard';
import { NotificationCentreService } from './notification-centre.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ExpoPushProvider } from './providers/expo-push.provider';
import { SocialPushService } from './social-push.service';

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationCentreService,
    ExpoPushProvider,
    InternalTriggerGuard,
    SocialPushService,
    ClientActivityService,
  ],
  exports: [SocialPushService],
})
export class NotificationsModule {}
