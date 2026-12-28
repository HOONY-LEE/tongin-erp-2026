import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { DataAccessController } from './data-access.controller';
import { DataAccessService } from './data-access.service';

/** 1년 지난 데이터 열람 제한 — 목록 서비스들이 주입받아 쓴다 */
@Global()
@Module({
  imports: [AuthModule],
  controllers: [DataAccessController],
  providers: [DataAccessService],
  exports: [DataAccessService],
})
export class DataAccessModule {}
