import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { OuraController } from './oura.controller';
import type { OuraService } from './oura.service';

function setup() {
  const oura = {
    webhookSecret: 'client-secret',
    webhookTokenMatches: jest.fn((given?: string) => given === 'verify-me'),
    handleWebhook: jest.fn(async () => undefined),
    finishConnect: jest.fn(async () => 'connected'),
  };
  return { controller: new OuraController(oura as unknown as OuraService), oura };
}

function signed(body: object, secret = 'client-secret') {
  const raw = Buffer.from(JSON.stringify(body));
  const timestamp = '1733313600';
  const signature = createHmac('sha256', secret)
    .update(timestamp + raw.toString())
    .digest('hex')
    .toUpperCase();
  return {
    headers: { 'x-oura-signature': signature, 'x-oura-timestamp': timestamp },
    rawBody: raw,
  } as unknown as FastifyRequest & { rawBody?: Buffer };
}

const EVENT = { event_type: 'create', data_type: 'sleep', object_id: 'n1', user_id: 'u1' };

describe('Oura’s webhook', () => {
  it('answers Oura’s address check with its challenge, and no one else’s', () => {
    const { controller } = setup();
    expect(controller.verifyWebhook('verify-me', 'xyz')).toEqual({ challenge: 'xyz' });
    expect(() => controller.verifyWebhook('guess', 'xyz')).toThrow(UnauthorizedException);
    expect(() => controller.verifyWebhook('verify-me', undefined)).toThrow(UnauthorizedException);
  });

  it('acts on a signed event, answering at once', () => {
    const { controller, oura } = setup();
    expect(controller.webhook(signed(EVENT), EVENT)).toEqual({ received: true });
    expect(oura.handleWebhook).toHaveBeenCalledWith(EVENT);
  });

  it('refuses an event Oura didn’t sign', () => {
    const { controller, oura } = setup();
    expect(() => controller.webhook(signed(EVENT, 'forged'), EVENT)).toThrow(UnauthorizedException);
    expect(oura.handleWebhook).not.toHaveBeenCalled();
  });

  it('takes a signed event it doesn’t read without acting on it', () => {
    const { controller, oura } = setup();
    const tag = { ...EVENT, data_type: 'tag' };
    expect(controller.webhook(signed(tag), tag)).toEqual({ received: true });
    expect(oura.handleWebhook).not.toHaveBeenCalled();
  });
});

describe('coming back from Oura’s sign-in', () => {
  it('sends the browser back into the app, saying how it went', async () => {
    const { controller, oura } = setup();
    const reply = { code: jest.fn(), header: jest.fn(), send: jest.fn() };
    reply.code.mockReturnValue(reply);
    reply.header.mockReturnValue(reply);
    await controller.callback('code-1', 'state-1', undefined, reply as unknown as FastifyReply);
    expect(oura.finishConnect).toHaveBeenCalledWith({
      code: 'code-1',
      state: 'state-1',
      error: undefined,
    });
    expect(reply.code).toHaveBeenCalledWith(302);
    expect(reply.header).toHaveBeenCalledWith('location', 'progresso://oura?result=connected');
  });
});
