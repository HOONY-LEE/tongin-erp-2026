import { Body, Controller, Get, Injectable, Module, Param, Put } from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';

class AnswerDto {
  @IsString() @MaxLength(4000) answer!: string;
}

/** 업무 흐름 '확인할 것' 답 — 로그인한 직원 누구나 보고 적는다(누가 적었는지 남김) */
@Injectable()
export class FlowAnswerService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.flowAnswer.findMany({ orderBy: { qid: 'asc' } });
  }

  async set(p: AuthPrincipal, qid: string, answer: string) {
    const text = answer.trim();
    if (!text) {
      await this.prisma.flowAnswer.deleteMany({ where: { qid } });
      return null;
    }
    const who = p.employeeId
      ? await this.prisma.employee.findUnique({
          where: { id: p.employeeId },
          select: { name: true },
        })
      : null;
    const data = { answer: text, updatedBy: p.userId, updatedByName: who?.name ?? null };
    return this.prisma.flowAnswer.upsert({
      where: { qid },
      create: { qid, ...data },
      update: data,
    });
  }
}

@Controller('flow-answers')
export class FlowAnswerController {
  constructor(private readonly service: FlowAnswerService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Put(':qid')
  set(@CurrentUser() user: AuthPrincipal, @Param('qid') qid: string, @Body() dto: AnswerDto) {
    return this.service.set(user, qid.slice(0, 60), dto.answer);
  }
}

@Module({ controllers: [FlowAnswerController], providers: [FlowAnswerService] })
export class FlowAnswerModule {}
