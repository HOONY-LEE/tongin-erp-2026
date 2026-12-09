import { Module } from '@nestjs/common';
import { BranchTerritoryController } from './branch-territory.controller';
import { BranchTerritoryService } from './branch-territory.service';
import { PlannerTerritoryController, PlannerTerritoryService } from './planner-territory';

@Module({
  controllers: [BranchTerritoryController, PlannerTerritoryController],
  providers: [BranchTerritoryService, PlannerTerritoryService],
  exports: [BranchTerritoryService, PlannerTerritoryService],
})
export class BranchTerritoryModule {}
