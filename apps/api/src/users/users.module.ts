import { Module } from '@nestjs/common';
import { HealthDataModule } from '../health-data/health-data.module';
import { AccountDeletionService } from './account-deletion.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { WelcomeEmailService } from './welcome-email.service';

@Module({
  imports: [HealthDataModule],
  controllers: [UsersController],
  providers: [UsersService, AccountDeletionService, WelcomeEmailService],
})
export class UsersModule {}
