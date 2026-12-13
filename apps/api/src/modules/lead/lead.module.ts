import { Module } from '@nestjs/common';
import { BranchTerritoryModule } from '../branch-territory/branch-territory.module';
import { LeadController } from './lead.controller';
import { LeadService } from './lead.service';
import { LeadTossService, TossHolderService, TossRankService } from './lead-toss.service';
import { WeekendAssignService } from './weekend-assign.service';
import { TossHolderController } from './toss-holder.controller';
import { TossQueueController, TossRankController } from './toss-rank.controller';

@Module({
  imports: [BranchTerritoryModule],
  controllers: [LeadController, TossHolderController, TossRankController, TossQueueController],
  providers: [
    LeadService,
    LeadTossService,
    TossHolderService,
    TossRankService,
    WeekendAssignService,
  ],
  exports: [LeadService], // 계약·작업 모듈이 상태 전이를 호출
})
export class LeadModule {}
