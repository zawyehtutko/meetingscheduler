/**
 * Slack integration utilities
 * Send notifications and messages via Slack
 */

import { logger } from './logger';
import axios from 'axios';

export interface SlackMessage {
  channel?: string; // Channel ID or user ID
  text: string;
  blocks?: any[]; // Slack Block Kit
  threadTs?: string; // Reply in thread
}

/**
 * Send a Slack message
 */
export async function sendSlackMessage(
  token: string,
  message: SlackMessage
): Promise<{ ok: boolean; ts?: string; error?: string }> {
  try {
    const response = await axios.post(
      'https://slack.com/api/chat.postMessage',
      {
        channel: message.channel,
        text: message.text,
        blocks: message.blocks,
        thread_ts: message.threadTs,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.data.ok) {
      logger.error('Slack message send failed', {
        error: response.data.error,
      });
      return { ok: false, error: response.data.error };
    }

    logger.info('Slack message sent', {
      channel: message.channel,
      ts: response.data.ts,
    });

    return { ok: true, ts: response.data.ts };
  } catch (error) {
    logger.error('Slack API error', {
      error: (error as Error).message,
    });
    return { ok: false, error: (error as Error).message };
  }
}

/**
 * Send meeting confirmation to Slack
 */
export async function sendMeetingNotification(
  token: string,
  channel: string,
  meeting: {
    title: string;
    startTime: Date;
    endTime: Date;
    participants: string[];
  }
): Promise<void> {
  const dateStr = meeting.startTime.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = meeting.startTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const message: SlackMessage = {
    channel,
    text: `Meeting Confirmed: ${meeting.title}`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: '📅 Meeting Confirmed',
          emoji: true,
        },
      },
      {
        type: 'section',
        fields: [
          {
            type: 'mrkdwn',
            text: `*Title:*\n${meeting.title}`,
          },
          {
            type: 'mrkdwn',
            text: `*When:*\n${dateStr} at ${timeStr}`,
          },
          {
            type: 'mrkdwn',
            text: `*Participants:*\n${meeting.participants.join(', ')}`,
          },
        ],
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: '✓ Added to your calendar',
          },
        ],
      },
    ],
  };

  await sendSlackMessage(token, message);
}

/**
 * Get Slack user ID by email
 */
export async function getSlackUserByEmail(
  token: string,
  email: string
): Promise<string | null> {
  try {
    const response = await axios.get(
      'https://slack.com/api/users.lookupByEmail',
      {
        params: { email },
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (response.data.ok) {
      return response.data.user.id;
    }

    return null;
  } catch (error) {
    logger.error('Slack user lookup error', {
      error: (error as Error).message,
    });
    return null;
  }
}
