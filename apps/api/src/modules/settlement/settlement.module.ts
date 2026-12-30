import { Module } from '@nestjs/common';
import { StubNotificationProvider } from '../../notifications/notification.provider';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';
import { CommissionService } from './commission.service';
import { PublicStatementController, StatementController } from './statement.controller';
import { StatementService } from './statement.service';

@Module({
  controllers: [PublicStatementController, StatementController, SettlementController],
  providers: [SettlementService, CommissionService, StatementService, StubNotificationProvider],
})
export class SettlementModule {}
