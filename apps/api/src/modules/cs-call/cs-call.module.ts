import { Module } from '@nestjs/common';
import { CsCallController } from './cs-call.controller';
import { CsCallService } from './cs-call.service';
import { CtiRoutingService } from './cti-routing.service';
import { CsOpsService } from './cs-ops.service';
import { CsSmsService } from './cs-sms.service';
import { CsSmsExportService } from './cs-sms-export.service';
import { CsSmsController } from './cs-sms.controller';
import { CsPresetController } from './cs-preset.controller';
import { CsTransferController } from './cs-transfer.controller';
import { CsSettingController } from './cs-setting.controller';
import { CsSettingService } from './cs-setting.service';
import { StubNotificationProvider } from '../../notifications/notification.provider';
import { CsFollowupController, MoveClosureController } from './cs-ops.controller';

/** 고객관리부 상담 콘솔 — 콜 자동 배분·아웃콜·콜백 */
@Module({
  controllers: [
    CsCallController,
    MoveClosureController,
    CsFollowupController,
    CsSmsController,
    CsPresetController,
    CsTransferController,
    CsSettingController,
  ],
  providers: [
    CsCallService,
    CtiRoutingService,
    CsOpsService,
    CsSmsService,
    CsSmsExportService,
    CsSettingService,
    StubNotificationProvider,
  ],
})
export class CsCallModule {}
