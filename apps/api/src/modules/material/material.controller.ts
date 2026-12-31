import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { MaterialService } from './material.service';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { CreateMovementDto } from './dto/create-movement.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('materials')
export class MaterialController {
  constructor(private readonly materialService: MaterialService) {}

  @Get()
  @RequirePermissions('MATERIAL.READ')
  findAll(@CurrentUser() p: AuthPrincipal, @Query('category') category?: string) {
    return this.materialService.findAll(category, p);
  }

  /** 본사에 발주할 수 있는 품목 */
  @Get('catalog')
  @RequirePermissions('MATERIAL_ORDER.READ')
  catalog() {
    return this.materialService.catalog();
  }

  @Get(':id')
  @RequirePermissions('MATERIAL.READ')
  findOne(@CurrentUser() p: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.materialService.findOne(id, p);
  }

  @Post()
  @RequirePermissions('MATERIAL.CREATE')
  create(@CurrentUser() p: AuthPrincipal, @Body() dto: CreateMaterialDto) {
    return this.materialService.create(dto, p);
  }

  @Patch(':id')
  @RequirePermissions('MATERIAL.UPDATE')
  update(
    @CurrentUser() p: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMaterialDto,
  ) {
    return this.materialService.update(id, dto, p);
  }

  @Delete(':id')
  @RequirePermissions('MATERIAL.DELETE')
  @HttpCode(204)
  remove(@CurrentUser() p: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.materialService.remove(id, p);
  }

  @Post(':id/movements')
  @RequirePermissions('MATERIAL.UPDATE')
  createMovement(
    @CurrentUser() p: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMovementDto,
  ) {
    return this.materialService.createMovement(id, dto, p);
  }
}
