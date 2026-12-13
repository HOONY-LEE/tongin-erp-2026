import { Module } from '@nestjs/common';
import { BranchTerritoryModule } from '../branch-territory/branch-territory.module';
import { LeadController } from './lead.controller';
import { LeadService } from './lead.service';
import { LeadTossService, TossHolderService, TossRankService } from './lead-toss.service';
import { AutoAssignService } from './auto-assign.service';
import { AssignRuleService } from './assign-rule.service';
import { AssignRuleController } from './assign-rule.controller';
import { TossHolderController } from './toss-holder.controller';
import { TossQueueController, TossRankController } from './toss-rank.controller';

@Module({
  imports: [BranchTerritoryModule],
  controllers: [
    LeadController,
    TossHolderController,
    TossRankController,
    TossQueueController,
    AssignRuleController,
  ],
  providers: [
    LeadService,
    LeadTossService,
    TossHolderService,
    TossRankService,
    AutoAssignService,
    AssignRuleService,
  ],
  exports: [LeadService], // 계약·작업 모듈이 상태 전이를 호출
})
export class LeadModule {}
