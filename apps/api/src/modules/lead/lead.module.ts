import { Module } from '@nestjs/common';
import { BranchTerritoryModule } from '../branch-territory/branch-territory.module';
import { GeoModule } from '../geo/geo.module';
import { StubNotificationProvider } from '../../notifications/notification.provider';
import { LeadLinkController, PublicLeadController } from './lead-link.controller';
import { LeadLinkService } from './lead-link.service';
import { LeadController } from './lead.controller';
import { LeadService } from './lead.service';
import { LeadTossService, TossHolderService, TossRankService } from './lead-toss.service';
import { AutoAssignService } from './auto-assign.service';
import { AssignRuleService } from './assign-rule.service';
import { AssignRuleController } from './assign-rule.controller';
import { TossHolderController } from './toss-holder.controller';
import { TossQueueController, TossRankController } from './toss-rank.controller';

@Module({
  imports: [BranchTerritoryModule, GeoModule],
  controllers: [
    LeadController,
    TossHolderController,
    TossRankController,
    TossQueueController,
    AssignRuleController,
    LeadLinkController,
    PublicLeadController,
  ],
  providers: [
    LeadService,
    LeadTossService,
    TossHolderService,
    TossRankService,
    AutoAssignService,
    AssignRuleService,
    LeadLinkService,
    StubNotificationProvider,
  ],
  exports: [LeadService], // 계약·작업 모듈이 상태 전이를 호출
})
export class LeadModule {}
