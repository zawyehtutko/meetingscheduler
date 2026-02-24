import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { randomUUID } from 'crypto';
import { emitRequestUpdate, emitChatMessage } from '@/lib/ws-events';

/**
 * POST /api/requests/:id/select-slot
 * User selects one of the proposed time slots
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestId = randomUUID();

  try {
    const { slotIndex, userId } = await request.json();
    const { id: schedulingRequestId } = await params;

    if (slotIndex === undefined || slotIndex < 0 || slotIndex > 2) {
      return NextResponse.json(
        { error: 'Invalid slot index (must be 0, 1, or 2)' },
        { status: 400 }
      );
    }

    logger.info('Slot selection', {
      requestId,
      schedulingRequestId,
      slotIndex,
      userId,
    });

    // Get the scheduling request
    const schedulingRequest = await prisma.schedulingRequests.findUnique({
      where: { RequestId: schedulingRequestId },
      include: {
        ProposedSlots: {
          orderBy: { RankScore: 'desc' },
        },
        Participants: true,
        Users: true,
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

    if (slotIndex >= schedulingRequest.ProposedSlots.length) {
      return NextResponse.json(
        { error: 'Slot index out of range' },
        { status: 400 }
      );
    }

    // Mark the selected slot
    const selectedSlot = schedulingRequest.ProposedSlots[slotIndex];
    
    // First, unmark any previously selected slots
    await prisma.proposedSlots.updateMany({
      where: { 
        RequestId: schedulingRequestId,
        IsSelected: true,
      },
      data: {
        IsSelected: false,
      },
    });
    
    // Then mark the newly selected slot
    await prisma.proposedSlots.update({
      where: { SlotId: selectedSlot.SlotId },
      data: {
        IsSelected: true,
      },
    });
    
    // Update request status
    await prisma.schedulingRequests.update({
      where: { RequestId: schedulingRequestId },
      data: {
        Status: 'AwaitingUserConfirm',
      },
    });

    const dateStr = selectedSlot.StartTimeUtc.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    const timeStr = selectedSlot.StartTimeUtc.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const assistantMessage = `Perfect! You've selected:\n\n**${dateStr}** at **${timeStr}**\n\nWould you like me to confirm this meeting with ${schedulingRequest.Participants.map((p: any) => p.Name || p.Email).join(', ')}? (Reply "yes" to confirm)`;

    // Save assistant response
    await prisma.conversationMessages.create({
      data: {
        SenderRole: 'bot',
        MessageText: assistantMessage,
        RequestId: schedulingRequestId,
      },
    });

    // Push real-time update to web UI
    emitRequestUpdate(userId, {
      requestId: schedulingRequestId,
      status: 'AwaitingUserConfirm',
      message: assistantMessage,
    });
    emitChatMessage(userId, {
      id: randomUUID(),
      role: 'assistant',
      content: assistantMessage,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      requestId,
      status: 'AwaitingUserConfirm',
      message: assistantMessage,
      selectedSlot: {
        startTime: selectedSlot.StartTimeUtc.toISOString(),
        endTime: selectedSlot.EndTimeUtc.toISOString(),
      },
    });
  } catch (error) {
    logger.error('Slot selection error', {
      requestId,
      error: (error as Error).message,
    });

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
