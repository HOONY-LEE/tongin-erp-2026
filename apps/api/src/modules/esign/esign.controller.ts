import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { HTML_DOC_CSP } from '../../common/util/html-doc-csp';
import { EsignService } from './esign.service';

export class PublicSignDto {
  /** 서명 그림(PNG data URL) */
  @IsString()
  @MaxLength(400_000)
  signature!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  signerName!: string;

  @IsBoolean()
  agree!: boolean;
}

export class UploadContractDto {
  /** 현장에서 받은 고객 서명 — 없으면 서명 없이 올린다 */
  @IsOptional()
  @ValidateNested()
  @Type(() => PublicSignDto)
  signature?: PublicSignDto;

  @IsBoolean()
  notifyCustomer!: boolean;

  @IsBoolean()
  notifyPlanner!: boolean;

  /** 고객 문자에 계약서 사진도 붙인다 */
  @IsOptional()
  @IsBoolean()
  photo?: boolean;
}

export class SendEstimateDto {
  /** 고객 문자에 계약서 사진도 붙인다 */
  @IsOptional()
  @IsBoolean()
  photo?: boolean;
}

export class UploadPaperDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(999_999_999_999)
  totalAmount!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999)
  depositAmount!: number;

  @IsDateString()
  @MaxLength(10)
  moveDate!: string;
}

/** 견적서 보내기(직원) */
@Controller('estimates')
export class EsignController {
  constructor(private readonly esign: EsignService) {}

  @Get(':id/send')
  @RequirePermissions('ESTIMATE.READ')
  preview(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.esign.preview(id, user);
  }

  /** 고객에게 견적서 보내기 — 문자(견적서·서명 링크 + 계약금 계좌) */
  @Post(':id/send')
  @RequirePermissions('ESTIMATE.UPDATE')
  send(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendEstimateDto,
  ) {
    return this.esign.send(id, user, dto?.photo);
  }

  /** 현장에서 계약서 올리기 — 고객 서명(있으면)·이력 저장, 문자는 고른 사람에게만 */
  @Post(':id/upload')
  @RequirePermissions('ESTIMATE.UPDATE')
  upload(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadContractDto,
  ) {
    return this.esign.upload(id, dto, user);
  }

  /** 종이 계약서 올리기 — 사진은 /estimates/:id/files 로 먼저 올린다 */
  @Post(':id/upload-paper')
  @RequirePermissions('ESTIMATE.UPDATE')
  uploadPaper(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadPaperDto,
  ) {
    return this.esign.uploadPaper(id, dto, user);
  }

  /** 시연: 고객 계좌이체를 흉내 내 자동 입금확인 흐름을 태운다 */
  @Post(':id/simulate-deposit')
  @RequirePermissions('PAYMENT.UPDATE') // 입금 확인과 같은 권한(결제를 PAID로 바꾸므로)
  simulate(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.esign.simulateDeposit(id, user);
  }
}

/** 고객용 공개 링크(로그인 없음 — 추측 불가능한 토큰으로만 접근) */
@Controller('public')
export class PublicSignController {
  constructor(private readonly esign: EsignService) {}

  @Public()
  @Get('sign/:token')
  view(@Param('token') token: string) {
    return this.esign.publicView(token);
  }

  @Public()
  @Get('sign/:token/document')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Content-Security-Policy', HTML_DOC_CSP)
  document(@Param('token') token: string) {
    return this.esign.publicDocument(token);
  }

  /** 계약서 사진(쪽마다 JPG) — 문자 발송사가 받아 간다 */
  @Public()
  @Get('sign/:token/photo/:page.jpg')
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'private, max-age=300')
  async photo(@Param('token') token: string, @Param('page', ParseIntPipe) page: number) {
    return new StreamableFile(await this.esign.publicPhoto(token, page));
  }

  /** 더 작은 계약서 사진 — 큰 사진을 통신사가 안 받았을 때 */
  @Public()
  @Get('sign/:token/photo/small/:page.jpg')
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'private, max-age=300')
  async smallPhoto(@Param('token') token: string, @Param('page', ParseIntPipe) page: number) {
    return new StreamableFile(await this.esign.publicPhoto(token, page, 'small'));
  }

  @Public()
  @Post('sign/:token')
  @HttpCode(200)
  sign(@Param('token') token: string, @Body() dto: PublicSignDto) {
    return this.esign.publicSign(token, dto);
  }

  /** 토스페이먼츠 웹훅(DEPOSIT_CALLBACK) — 개발자센터에 이 주소를 등록한다 */
  @Public()
  @Post('payments/toss/webhook')
  @HttpCode(200)
  tossWebhook(@Body() body: { orderId?: string; secret?: string; status?: string }) {
    return this.esign.tossDepositCallback(body);
  }
}
