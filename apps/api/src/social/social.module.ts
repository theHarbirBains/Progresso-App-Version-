import { Module } from '@nestjs/common';
import { FeedModule } from '../feed/feed.module';
import { FollowsModule } from '../follows/follows.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LeaderboardService } from './leaderboard.service';
import { PeopleService } from './people.service';
import {
  LeaderboardController,
  PeopleController,
  WorkoutSocialController,
} from './social.controller';
import { WorkoutSocialService } from './workout-social.service';

@Module({
  imports: [FollowsModule, FeedModule, NotificationsModule],
  controllers: [PeopleController, WorkoutSocialController, LeaderboardController],
  providers: [PeopleService, WorkoutSocialService, LeaderboardService],
})
export class SocialModule {}
