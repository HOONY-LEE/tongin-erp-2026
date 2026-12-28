import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { AccountService } from './account.service';
import {
  AccountEmployeeDto,
  AccountIdsDto,
  CheckLoginIdDto,
  CreateAccountDto,
  LoginSecurityDto,
  ResetAccountPasswordDto,
  SetAccountEmployeeDto,
  SetAccountRolesDto,
  UpdateAccountDto,
} from './dto/create-account.dto';
import type { AuthPrincipal } from '@tongin/shared';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';

@Controller('accounts')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Get()
  @RequirePermissions('USER.READ')
  list() {
    return this.accountService.list();
  }

  @Get('roles')
  @RequirePermissions('USER.READ')
  roles() {
    return this.accountService.roles();
  }

  /** 로그인 보안 단계(전체관리자) */
  @Get('login-security')
  @RequirePermissions('USER.READ')
  loginSecurity(@CurrentUser() user: AuthPrincipal) {
    return this.accountService.loginSecurity(user);
  }

  @Put('login-security')
  @RequirePermissions('USER.UPDATE')
  setLoginSecurity(@CurrentUser() user: AuthPrincipal, @Body() dto: LoginSecurityDto) {
    return this.accountService.setLoginSecurity(dto.level, dto.testLoginIds, user);
  }

  @Get('check-login-id')
  @RequirePermissions('USER.CREATE')
  checkLoginId(@Query() q: CheckLoginIdDto) {
    return this.accountService.checkLoginId(q.loginId);
  }

  @Post()
  @RequirePermissions('USER.CREATE')
  create(@Body() dto: CreateAccountDto, @CurrentUser() user: AuthPrincipal) {
    return this.accountService.create(dto, user);
  }

  @Put(':id/roles')
  @RequirePermissions('USER.UPDATE')
  setRoles(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetAccountRolesDto,
  ) {
    return this.accountService.setRoles(id, dto.roles, user);
  }

  @Put(':id/employee')
  @RequirePermissions('USER.UPDATE')
  setEmployee(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetAccountEmployeeDto,
  ) {
    return this.accountService.setEmployee(id, dto.employeeId, user);
  }

  @Put(':id/profile')
  @RequirePermissions('USER.UPDATE')
  setProfile(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AccountEmployeeDto,
  ) {
    return this.accountService.setProfile(id, dto, user);
  }

  /** 기본 비밀번호를 아직 쓰는 계정(전체관리자) — 한 번에 40개까지 */
  @Post('default-password/check')
  @HttpCode(200)
  @RequirePermissions('USER.UPDATE')
  defaultPassword(@CurrentUser() user: AuthPrincipal, @Body() dto: AccountIdsDto) {
    return this.accountService.defaultPasswordIds(dto.ids, user);
  }

  /** 비밀번호 재설정(관리자) — 본인 계정은 '내 비밀번호 바꾸기'로 */
  @Put(':id/password')
  @RequirePermissions('USER.UPDATE')
  resetPassword(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetAccountPasswordDto,
  ) {
    return this.accountService.resetPassword(id, dto.password, user);
  }

  /** 로그인 인증번호 내주기(관리자) */
  @Post(':id/login-code')
  @HttpCode(200)
  @RequirePermissions('USER.UPDATE')
  loginCode(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.loginCode(id, user);
  }

  /** 모든 기기에서 로그아웃(관리자) */
  @Post(':id/logout-all')
  @HttpCode(200)
  @RequirePermissions('USER.UPDATE')
  logoutAll(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.logoutAll(id, user);
  }

  @Patch(':id')
  @RequirePermissions('USER.UPDATE')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.accountService.setActive(id, dto.isActive ?? true, user);
  }
}
