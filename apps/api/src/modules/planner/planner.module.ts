import { Module } from '@nestjs/common';
import { EstimateModule } from '../estimate/estimate.module';
import { LeadModule } from '../lead/lead.module';
import { PlannerController } from './planner.controller';
import { PlannerService } from './planner.service';

/** 플래너(견적사원) 앱 — 내 접수·방문 예약·견적 첨부. 견적 내용은 견적 모듈 API를 그대로 쓴다. */
@Module({
  imports: [EstimateModule, LeadModule],
  controllers: [PlannerController],
  providers: [PlannerService],
})
export class PlannerModule {}
