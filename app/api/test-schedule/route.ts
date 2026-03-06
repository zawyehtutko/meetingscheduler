import { NextRequest, NextResponse } from 'next/server';
import { runAgentTurn, getAgentRuntime } from '@/lib/agents/runtime/run-agent';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

/**
 * GET /api/test-schedule
 * Test the scheduling pipeline end-to-end for debugging.
 * Simulates the same flow as the Slack handler's processRescheduleOrNormal.
 * Usage: /api/test-schedule?userId=<userId>&message=<message>
 */
export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get('userId');
  const message = request.nextUrl.searchParams.get('message') || 'schedule a meeting with test@example.com tomorrow';

  if (!userId) {
    // Get first user for testing
    const firstUser = await prisma.users.findFirst({
      include: { CalendarAccounts: true },
    });
    if (!firstUser) {
      return NextResponse.json({ error: 'No users found in DB' }, { status: 404 });
    }
    return NextResponse.json({
      hint: `Add ?userId=${firstUser.UserId}&message=your+message`,
      user: {
        UserId: firstUser.UserId,
        Email: firstUser.Email,
        SlackUserId: firstUser.SlackUserId,
        SlackTeamId: firstUser.SlackTeamId,
        calendars: firstUser.CalendarAccounts.length,
      },
    });
  }

  try {
    logger.info('Test schedule endpoint called', { userId, message });

    const result = await runAgentTurn({
      userId,
      message,
      context: {
        platform: 'web',
      },
    });

    return NextResponse.json({
      success: true,
      runtime: getAgentRuntime(),
      agentResponse: {
        message: result.message,
        requiresUserAction: result.requiresUserAction,
        slotsCount: result.slots?.length || 0,
        contextState: result.context?.conversationState,
      },
    });
  } catch (error) {
    const err = error as Error;
    logger.error('Test schedule error', {
      error: err.message,
      stack: err.stack,
      userId,
    });

    return NextResponse.json({
      success: false,
      error: err.message,
      stack: err.stack,
      name: err.name,
    }, { status: 500 });
  }
}
