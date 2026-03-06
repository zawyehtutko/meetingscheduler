import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { confirmSlotSelection } from '@/lib/agents/scheduler-agent';
import { emitRequestUpdate, emitChatMessage } from '@/lib/ws-events';

/**
 * POST /api/requests/:id/confirm
 * Confirm the previously selected slot using the unified agent flow.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const traceId = randomUUID();

  try {
    const { userId } = await request.json();
    const { id: schedulingRequestId } = await params;

    logger.info('Meeting confirmation via unified agent flow', {
      traceId,
      schedulingRequestId,
      userId,
    });

    const schedulingRequest = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      include: {
        ProposedSlots: {
          orderBy: { RankScore: 'desc' },
        },
      },
    });

    if (!schedulingRequest) {
      return NextResponse.json(
        { error: 'Scheduling request not found' },
        { status: 404 }
      );
    }

    if (schedulingRequest.UserId !== userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 403 }
      );
    }

    const selectedSlotIndex = schedulingRequest.ProposedSlots.findIndex(
      (slot: { IsSelected: boolean }) => slot.IsSelected
    );

    if (selectedSlotIndex < 0) {
      return NextResponse.json(
        { error: 'No slot selected. Select a slot first.' },
        { status: 400 }
      );
    }

    const confirmation = await confirmSlotSelection(
      userId,
      schedulingRequestId,
      selectedSlotIndex
    );

    await prisma.conversationMessages.create({
      data: {
        SenderRole: 'bot',
        MessageText: confirmation.message,
        RequestId: schedulingRequestId,
      },
    });

    const refreshed = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      select: {
        Status: true,
        UpdatedAtUtc: true,
      },
    });

    emitRequestUpdate(userId, {
      requestId: schedulingRequestId,
      status: refreshed?.Status || 'Updated',
      message: confirmation.message,
    });
    emitChatMessage(userId, {
      id: randomUUID(),
      role: 'assistant',
      content: confirmation.message,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      requestId: traceId,
      status: refreshed?.Status || 'Updated',
      message: confirmation.message,
      context: confirmation.context,
    });
  } catch (error) {
    logger.error('Confirmation error', {
      traceId,
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
