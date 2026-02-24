import { NextRequest, NextResponse } from 'next/server';
import {
  processSchedulingRequest,
  handleProviderSelectionFollowUp,
  getProviderSelectionState,
  handleCancelFollowUp,
  getCancelState,
  handleRescheduleFollowUp,
  getRescheduleState,
  confirmSlotSelection,
} from '@/lib/agents/scheduler-agent';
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

    // Simulate processRescheduleOrNormal flow
    // 1) Check for provider selection state
    const providerState = getProviderSelectionState(userId);
    if (providerState) {
      logger.info('Test: handling provider selection follow-up');
      const response = await handleProviderSelectionFollowUp(userId, message);
      if (response) {
        return NextResponse.json({ success: true, flow: 'providerSelection', agentResponse: { message: response.message, requiresUserAction: response.requiresUserAction, slotsCount: response.slots?.length || 0, contextState: response.context?.conversationState } });
      }
    }

    // 2) Check for cancel state
    const cancelState = getCancelState(userId);
    if (cancelState) {
      logger.info('Test: handling cancel follow-up');
      const response = await handleCancelFollowUp(userId, message);
      if (response) {
        return NextResponse.json({ success: true, flow: 'cancel', agentResponse: { message: response.message } });
      }
    }

    // 3) Check for reschedule state
    const rescheduleState = getRescheduleState(userId);
    if (rescheduleState) {
      logger.info('Test: handling reschedule follow-up');
      const user = await prisma.users.findUnique({
        where: { UserId: userId },
        include: { CalendarAccounts: { where: { IsActive: true } } },
      });
      if (user) {
        const response = await handleRescheduleFollowUp(userId, message, user);
        if (response) {
          return NextResponse.json({ success: true, flow: 'reschedule', agentResponse: { message: response.message } });
        }
      }
    }

    // 4) Check for slot selection (number 1-3)
    const slotNumber = parseInt(message.trim());
    if (!isNaN(slotNumber) && slotNumber >= 1 && slotNumber <= 3) {
      const schedulingRequest = await prisma.schedulingRequests.findFirst({
        where: { UserId: userId, Status: 'Proposed' },
        orderBy: { CreatedAtUtc: 'desc' },
      });
      if (schedulingRequest) {
        const confirmation = await confirmSlotSelection(userId, schedulingRequest.RequestId, slotNumber - 1);
        return NextResponse.json({ success: true, flow: 'slotSelection', agentResponse: { message: confirmation.message } });
      }
    }

    // 5) Normal scheduling request
    const result = await processSchedulingRequest(message, userId, {
      platform: 'web',
    });

    return NextResponse.json({
      success: true,
      flow: 'normal',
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
