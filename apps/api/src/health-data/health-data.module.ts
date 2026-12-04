import { Module } from '@nestjs/common';
import { HealthDataController } from './health-data.controller';
import { HealthDataService } from './health-data.service';
import { OuraApi } from './oura/oura-api';
import { OuraConnections } from './oura/oura-connections';
import { OuraController } from './oura/oura.controller';
import { OuraService } from './oura/oura.service';

@Module({
  controllers: [HealthDataController, OuraController],
  providers: [HealthDataService, OuraApi, OuraConnections, OuraService],
  // Account deletion withdraws Oura's access before the tokens go with the account.
  exports: [OuraConnections],
})
export class HealthDataModule {}
