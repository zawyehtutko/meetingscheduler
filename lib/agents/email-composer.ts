/**
 * AI Email Composer for External Coordination
 * Generates professional scheduling emails using AI
 */

import { logger } from '../logger';
import { getLLM } from './llm-config';
import { TimeSlot } from './availability-finder';

export interface EmailCompositionRequest {
  recipientEmail: string;
  recipientName?: string;
  organizerName: string;
  meetingTitle: string;
  proposedSlots: TimeSlot[];
  timezone: string;
  additionalContext?: string;
}

export interface ComposedEmail {
  subject: string;
  body: string;
  htmlBody?: string;
}

/**
 * Compose a professional scheduling email with proposed times
 */
export async function composeSchedulingEmail(
  request: EmailCompositionRequest
): Promise<ComposedEmail> {
  try {
    const { recipientName, organizerName, meetingTitle, proposedSlots, timezone, additionalContext } = request;

    // Format time slots for inclusion in email
    const formattedSlots = proposedSlots.map((slot, idx) => {
      const dateStr = slot.start.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const startTime = slot.start.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone,
      });
      const endTime = slot.end.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone,
      });
      return `${idx + 1}. ${dateStr} at ${startTime} - ${endTime} ${timezone}`;
    }).join('\n');

    const model = getLLM(
      { temperature: 0.7 },
      {
        runName: 'compose_scheduling_email',
        platform: 'email',
        intent: 'schedule',
        tags: ['agent', 'email', 'compose'],
        metadata: {
          recipientEmail: request.recipientEmail,
          meetingTitle,
          slotsCount: proposedSlots.length,
        },
      }
    );

    const prompt = `You are composing a professional meeting scheduling email.

Organizer: ${organizerName}
Recipient: ${recipientName || 'Recipient'}
Meeting: ${meetingTitle}
Additional context: ${additionalContext || 'None'}

Proposed time slots:
${formattedSlots}

Compose a professional, friendly email that:
1. Introduces the meeting purpose briefly
2. Proposes the time slots clearly
3. Asks the recipient to confirm their preferred time
4. Mentions that a calendar invitation will be sent upon confirmation
5. Keeps a warm, professional tone

Format your response as JSON with "subject" and "body" fields.
The body should be plain text (not HTML) with proper line breaks.

Example format:
{
  "subject": "Meeting Request: <Meeting Title>",
  "body": "Hi <Name>,\\n\\nI hope this message finds you well...\\n\\nBest regards,\\n<Organizer>"
}`;

    const response = await model.invoke(prompt);
    const content = response.content.toString();
    
    // Try to parse JSON response
    let parsed: ComposedEmail;
    try {
      // Extract JSON from markdown code blocks if present
      const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1] : content;
      parsed = JSON.parse(jsonStr);
    } catch {
      // Fallback: Generate simple email
      parsed = {
        subject: `Meeting Request: ${meetingTitle}`,
        body: `Hi ${recipientName || 'there'},\n\nI hope this message finds you well. I would like to schedule a meeting regarding ${meetingTitle}.\n\nI have a few time slots available:\n\n${formattedSlots}\n\nPlease let me know which time works best for you, and I'll send a calendar invitation with a video conference link.\n\nBest regards,\n${organizerName}`,
      };
    }

    logger.info('Composed scheduling email', {
      recipient: request.recipientEmail,
      slotsCount: proposedSlots.length,
    });

    return parsed;
  } catch (error) {
    logger.error('Failed to compose email', {
      error: (error as Error).message,
      recipient: request.recipientEmail,
    });

    // Fallback to template-based email
    return generateFallbackEmail(request);
  }
}

/**
 * Compose a meeting confirmation email
 */
export async function composeConfirmationEmail(
  recipientEmail: string,
  recipientName: string,
  organizerName: string,
  meetingTitle: string,
  confirmedSlot: { start: Date; end: Date },
  meetingLink?: string,
  timezone: string = 'UTC'
): Promise<ComposedEmail> {
  try {
    const dateStr = confirmedSlot.start.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    const startTime = confirmedSlot.start.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone,
    });
    const endTime = confirmedSlot.end.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone,
    });

    const model = getLLM(
      { temperature: 0.7 },
      {
        runName: 'compose_confirmation_email',
        platform: 'email',
        intent: 'confirm',
        tags: ['agent', 'email', 'confirmation'],
        metadata: {
          recipientEmail,
          meetingTitle,
        },
      }
    );

    const meetingLinkText = meetingLink ? `\nMeeting link: ${meetingLink}` : '';

    const prompt = `Compose a professional meeting confirmation email.

Organizer: ${organizerName}
Recipient: ${recipientName}
Meeting: ${meetingTitle}
Confirmed time: ${dateStr} at ${startTime} - ${endTime} ${timezone}${meetingLinkText}

The email should:
1. Confirm the meeting is scheduled
2. State the date, time, and timezone clearly
3. Include the meeting link if provided
4. Be warm and professional
5. Thank them for their time

Format as JSON with "subject" and "body" fields.`;

    const response = await model.invoke(prompt);
    const content = response.content.toString();

    let parsed: ComposedEmail;
    try {
      const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1] : content;
      parsed = JSON.parse(jsonStr);
    } catch {
      parsed = {
        subject: `Meeting Confirmed: ${meetingTitle}`,
        body: `Hi ${recipientName},\n\nThis confirms our meeting is scheduled!\n\nDetails:\n📅 ${dateStr}\n🕐 ${startTime} - ${endTime} ${timezone}\n${meetingLinkText ? `🔗 ${meetingLinkText}\n` : ''}\nYou should have received a calendar invitation with all the details.\n\nLooking forward to speaking with you!\n\nBest regards,\n${organizerName}`,
      };
    }

    logger.info('Composed confirmation email', {
      recipient: recipientEmail,
      confirmedTime: confirmedSlot.start.toISOString(),
    });

    return parsed;
  } catch (error) {
    logger.error('Failed to compose confirmation email', {
      error: (error as Error).message,
      recipient: recipientEmail,
    });

    // Fallback
    return {
      subject: `Meeting Confirmed: ${meetingTitle}`,
      body: `Hi ${recipientName},\n\nYour meeting is confirmed!\n\nLooking forward to it.\n\nBest,\n${organizerName}`,
    };
  }
}

/**
 * Parse incoming email response to extract confirmed time or questions
 */
export async function parseEmailResponse(
  emailBody: string,
  proposedSlots: Array<{ start: Date; end: Date }>
): Promise<{
  selectedSlot?: number; // Index of selected slot (0-based)
  alternativeProposal?: string;
  questions?: string;
  sentiment: 'positive' | 'neutral' | 'negative';
}> {
  try {
    const model = getLLM(
      { temperature: 0.3 },
      {
        runName: 'parse_email_response',
        platform: 'email',
        intent: 'parse_reply',
        tags: ['agent', 'email', 'reply-parser'],
      }
    );

    const slotsDesc = proposedSlots
      .map(
        (slot, idx) =>
          `Option ${idx + 1}: ${slot.start.toLocaleString()}`
      )
      .join('\n');

    const prompt = `Parse this email response to a meeting request.

Original proposed slots:
${slotsDesc}

Email response:
"${emailBody}"

Analyze and respond in JSON format with:
{
  "selectedSlot": <number or null> (0-based index if they selected one of the options),
  "alternativeProposal": <string or null> (if they proposed a different time),
  "questions": <string or null> (any questions they asked),
  "sentiment": "positive" | "neutral" | "negative"
}

Look for phrases like:
- "Option 1 works", "The first time", "slot 2" = they selected a slot
- "How about Tuesday at 3pm instead" = alternative proposal
- "What's the agenda?" = questions
- Overall tone = sentiment`;

    const response = await model.invoke(prompt);
    const content = response.content.toString();

    const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
    const jsonStr = jsonMatch ? jsonMatch[1] : content;
    const parsed = JSON.parse(jsonStr);

    logger.info('Parsed email response', {
      selectedSlot: parsed.selectedSlot,
      hasAlternative: !!parsed.alternativeProposal,
      sentiment: parsed.sentiment,
    });

    return parsed;
  } catch (error) {
    logger.error('Failed to parse email response', {
      error: (error as Error).message,
    });

    return {
      sentiment: 'neutral',
    };
  }
}

/**
 * Fallback email generator (template-based)
 */
function generateFallbackEmail(request: EmailCompositionRequest): ComposedEmail {
  const { recipientName, organizerName, meetingTitle, proposedSlots, timezone } = request;

  const formattedSlots = proposedSlots
    .map((slot, idx) => {
      const dateStr = slot.start.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      });
      const timeStr = slot.start.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `${idx + 1}. ${dateStr} at ${timeStr}`;
    })
    .join('\n');

  return {
    subject: `Meeting Request: ${meetingTitle}`,
    body: `Hi ${recipientName || 'there'},\n\nI would like to schedule a meeting regarding ${meetingTitle}.\n\nI have the following times available:\n\n${formattedSlots}\n\nPlease let me know which time works best for you.\n\nBest regards,\n${organizerName}`,
  };
}
