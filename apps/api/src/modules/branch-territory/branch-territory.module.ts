import { Module } from '@nestjs/common';
import { BranchTerritoryController } from './branch-territory.controller';
import { BranchTerritoryService } from './branch-territory.service';
import { AreaRankController, AreaRankService } from './area-rank';

@Module({
  controllers: [BranchTerritoryController, AreaRankController],
  providers: [BranchTerritoryService, AreaRankService],
  exports: [BranchTerritoryService, AreaRankService],
})
export class BranchTerritoryModule {}
