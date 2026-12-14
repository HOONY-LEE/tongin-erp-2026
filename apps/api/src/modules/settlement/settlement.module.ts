import { Module } from '@nestjs/common';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';
import { CommissionService } from './commission.service';
import { StatementController } from './statement.controller';
import { StatementService } from './statement.service';

@Module({
  controllers: [StatementController, SettlementController],
  providers: [SettlementService, CommissionService, StatementService],
})
export class SettlementModule {}
