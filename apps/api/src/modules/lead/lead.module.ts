import { Module } from '@nestjs/common';
import { BranchTerritoryModule } from '../branch-territory/branch-territory.module';
import { LeadController } from './lead.controller';
import { LeadService } from './lead.service';
import { LeadTossService } from './lead-toss.service';

@Module({
  imports: [BranchTerritoryModule],
  controllers: [LeadController],
  providers: [LeadService, LeadTossService],
  exports: [LeadService], // 계약·작업 모듈이 상태 전이를 호출
})
export class LeadModule {}
