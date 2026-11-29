import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { postToSlack, SLACK_CHANNELS } from '@/lib/slack-alert';

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret ?? ''}`);
  if (
    !secret ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (
    !['install', 'purchase', 'social_receipt'].includes(body?.event) ||
    typeof body?.verificationId !== 'string' ||
    !/^slack-rollout-[a-z0-9-]{1,64}$/.test(body.verificationId)
  )
    return NextResponse.json(
      { error: 'Invalid verification' },
      { status: 400 },
    );
  if (body.event === 'social_receipt') {
    const workerSecret = process.env.CONTENT_WORKER_SECRET;
    const workerUrl = process.env.CONTENT_WORKER_URL;
    if (!workerSecret || !workerUrl)
      return NextResponse.json(
        { error: 'Worker unavailable' },
        { status: 502 },
      );
    try {
      const raw = JSON.stringify({
        event: 'social_receipt',
        verificationId: body.verificationId,
      });
      const timestamp = String(Date.now());
      const signature = createHmac('sha256', workerSecret)
        .update(`${timestamp}\nPOST\n/ops/slack/verify\n${raw}`)
        .digest('hex');
      const response = await fetch(new URL('/ops/slack/verify', workerUrl), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-slack-verification-timestamp': timestamp,
          'x-slack-verification-signature': signature,
        },
        body: raw,
        // Workers supports manual/follow only; 3xx fails the response.ok gate below.
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json();
      if (
        !response.ok ||
        result.posted !== true ||
        result.channel !== 'C0CGTFB4VHT' ||
        typeof result.ts !== 'string'
      )
        return NextResponse.json(
          {
            error: 'Worker verification failed',
            stage: 'response',
            workerStatus: response.status,
          },
          { status: 502 },
        );
      return NextResponse.json({
        posted: true,
        channel: result.channel,
        ts: result.ts,
      });
    } catch {
      return NextResponse.json(
        { error: 'Worker verification failed', stage: 'request' },
        { status: 502 },
      );
    }
  }
  const result = await postToSlack(
    'wins',
    `VERIFICATION ONLY: ${body.event}`,
    [
      body.verificationId,
      'Transport check; no customer or payment was created.',
    ],
    undefined,
    { gif: body.event },
  );
  return NextResponse.json(
    { ...result, channel: SLACK_CHANNELS.wins },
    { status: result.posted && result.gifIncluded ? 200 : 502 },
  );
}
