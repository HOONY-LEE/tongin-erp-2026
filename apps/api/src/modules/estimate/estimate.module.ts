import { Module } from '@nestjs/common';
import { EstimateController } from './estimate.controller';
import { EstimateService } from './estimate.service';
import { EstimateB2bService } from './estimate-b2b.service';
import { EstimateCorpService } from './estimate-corp.service';
import { LeadModule } from '../lead/lead.module';
import { MoveCatalogModule } from '../move-catalog/move-catalog.module';
import { GeoModule } from '../geo/geo.module';
import { ApprovalModule } from '../approval/approval.module';
import { ContractRevisionService } from './contract-revision.service';

@Module({
  imports: [LeadModule, MoveCatalogModule, GeoModule, ApprovalModule], // 견적 확정 시 리드 상태 전이 · 이사물량 카탈로그
  controllers: [EstimateController],
  providers: [EstimateService, EstimateB2bService, EstimateCorpService, ContractRevisionService],
  exports: [EstimateService, ContractRevisionService], // 계약 모듈이 참조
})
export class EstimateModule {}
