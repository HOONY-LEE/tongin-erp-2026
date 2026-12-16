import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';

class AnswerDto {
  @IsString() @MinLength(1) @MaxLength(4000) answer!: string;
}

/** 업무 흐름 '확인할 것' 답 — 로그인한 직원 누구나 보고, 사람마다 따로 단다(댓글처럼). 자기 글만 고치고 지운다 */
@Injectable()
export class FlowAnswerService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.flowComment.findMany({ orderBy: [{ qid: 'asc' }, { createdAt: 'asc' }] });
  }

  private async authorName(p: AuthPrincipal) {
    const u = await this.prisma.appUser.findUnique({
      where: { id: p.userId },
      select: { loginId: true, employee: { select: { name: true } } },
    });
    return u?.employee?.name ?? u?.loginId ?? null;
  }

  async add(p: AuthPrincipal, qid: string, answer: string) {
    const text = answer.trim();
    if (!text) throw new ForbiddenException('답을 적어 주세요.');
    return this.prisma.flowComment.create({
      data: { qid, answer: text, authorId: p.userId, authorName: await this.authorName(p) },
    });
  }

  private async mine(p: AuthPrincipal, id: string) {
    const c = await this.prisma.flowComment.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('답을 찾을 수 없습니다.');
    if (c.authorId !== p.userId) throw new ForbiddenException('내가 쓴 답만 고칠 수 있습니다.');
    return c;
  }

  async edit(p: AuthPrincipal, id: string, answer: string) {
    await this.mine(p, id);
    const text = answer.trim();
    if (!text) throw new ForbiddenException('답을 적어 주세요.');
    return this.prisma.flowComment.update({ where: { id }, data: { answer: text } });
  }

  async remove(p: AuthPrincipal, id: string) {
    await this.mine(p, id);
    await this.prisma.flowComment.delete({ where: { id } });
    return { ok: true };
  }
}

@Controller('flow-answers')
export class FlowAnswerController {
  constructor(private readonly service: FlowAnswerService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post(':qid')
  add(@CurrentUser() user: AuthPrincipal, @Param('qid') qid: string, @Body() dto: AnswerDto) {
    return this.service.add(user, qid.slice(0, 60), dto.answer);
  }

  @Patch('c/:id')
  edit(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnswerDto,
  ) {
    return this.service.edit(user, id, dto.answer);
  }

  @Delete('c/:id')
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(user, id);
  }
}

@Module({ controllers: [FlowAnswerController], providers: [FlowAnswerService] })
export class FlowAnswerModule {}
