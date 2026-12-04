import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthenticatedUser } from '../../auth/types/authenticated-request';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { ouraSignatureValid } from './oura-auth';
import { APP_RETURN_URL, OuraService, webhookEvent } from './oura.service';

export class OuraSyncDto {
  /** As Health opens (at most every 15 minutes), or Sync Now. */
  @IsOptional()
  @IsIn(['app_open', 'manual'])
  trigger?: 'app_open' | 'manual';
}

type RawBodyRequest = FastifyRequest & { rawBody?: Buffer };

// Oura Ring (Phase 4): connecting, syncing and disconnecting are the signed-in person's own.
// Two routes are Oura's: the sign-in callback (who's connecting is in the sealed state) and the
// webhook (authenticated by Oura's signature).
@Controller('health-data/oura')
export class OuraController {
  constructor(private readonly oura: OuraService) {}

  /** Oura's sign-in address for the app to open (none for the development sandbox ring). */
  @Roles(Role.USER, Role.SUPPORT_ADMIN, Role.FULL_ADMIN)
  @Post('connect')
  @HttpCode(HttpStatus.OK)
  connect(@CurrentUser() user: AuthenticatedUser): Promise<{ url: string | null }> {
    return this.oura.startConnect(user.id);
  }

  /** Where Oura sends the browser after sign-in: back into the app, saying how it went. */
  @Public()
  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const result = await this.oura.finishConnect({ code, state, error });
    await reply
      .code(302)
      .header('location', `${APP_RETURN_URL}?result=${result}`)
      .header('cache-control', 'no-store')
      .send();
  }

  @Roles(Role.USER, Role.SUPPORT_ADMIN, Role.FULL_ADMIN)
  @Post('sync')
  @HttpCode(HttpStatus.OK)
  sync(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OuraSyncDto,
  ): Promise<{ synced: boolean }> {
    return this.oura.syncRecent(user.id, dto.trigger ?? 'app_open');
  }

  /** Withdraws Progresso's access at Oura and deletes the ring's history. */
  @Roles(Role.USER, Role.SUPPORT_ADMIN, Role.FULL_ADMIN)
  @Post('disconnect')
  @HttpCode(HttpStatus.OK)
  disconnect(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ disconnected: true; deleted: number }> {
    return this.oura.disconnect(user.id);
  }

  /** Oura checking the webhook address as a subscription is made. */
  @Public()
  @Get('webhook')
  verifyWebhook(
    @Query('verification_token') token: string | undefined,
    @Query('challenge') challenge: string | undefined,
  ): { challenge: string } {
    if (!challenge || !this.oura.webhookTokenMatches(token)) {
      throw new UnauthorizedException('Not Oura');
    }
    return { challenge };
  }

  /**
   * Something changed at Oura. Answered at once (Oura waits at most 10 seconds); the change is
   * read and saved after.
   */
  @Public()
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  webhook(@Req() request: RawBodyRequest, @Body() body: unknown): { received: true } {
    const header = (name: string) => {
      const value = request.headers[name];
      return typeof value === 'string' ? value : undefined;
    };
    if (
      !ouraSignatureValid(
        header('x-oura-signature'),
        header('x-oura-timestamp'),
        request.rawBody,
        body,
        this.oura.webhookSecret,
      )
    ) {
      throw new UnauthorizedException('Not Oura');
    }
    const event = webhookEvent(body);
    if (event) void this.oura.handleWebhook(event);
    return { received: true };
  }
}
