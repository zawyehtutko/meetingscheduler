/**
 * Gmail IMAP Reader
 * Polls Gmail inbox for replies to proposal emails and processes slot selections.
 * Uses IMAP with the same App Password used for SMTP sending.
 */

import Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import { logger } from './logger';

const GMAIL_USER = process.env.SMTP_USER || '';
const GMAIL_PASS = process.env.SMTP_PASS || '';

export interface IncomingReply {
  from: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  messageId: string;
  date: Date;
  references?: string;
}

/**
 * Connect to Gmail via IMAP and fetch unread reply emails
 * and filter down to likely replies.
 */
export async function fetchUnreadReplies(): Promise<IncomingReply[]> {
  if (!GMAIL_USER || !GMAIL_PASS) {
    logger.error('Gmail IMAP credentials not configured (SMTP_USER / SMTP_PASS)');
    return [];
  }

  return new Promise((resolve, reject) => {
    const replies: IncomingReply[] = [];

    const imap = new Imap({
      user: GMAIL_USER,
      password: GMAIL_PASS,
      host: 'imap.gmail.com',
      port: 993,
      tls: true,
      tlsOptions: { rejectUnauthorized: false },
    });

    imap.once('ready', () => {
      imap.openBox('INBOX', false, (err, box) => {
        if (err) {
          imap.end();
          return reject(err);
        }

        logger.debug('IMAP inbox opened', {
          totalMessages: box.messages?.total,
          unreadMessages: box.messages?.unseen,
        });

        // Search unread messages that look like replies.
        // This avoids scanning all unread inbox mail while staying robust
        // across subject formats and languages.
        const searchCriteria = [
          'UNSEEN',
          ['OR', ['HEADER', 'IN-REPLY-TO', '<'], ['HEADER', 'REFERENCES', '<']],
        ];

        imap.search(searchCriteria, (searchErr, results) => {
          if (searchErr) {
            imap.end();
            return reject(searchErr);
          }

          if (!results || results.length === 0) {
            logger.debug('No unread reply emails found');
            imap.end();
            return resolve([]);
          }

          logger.info('Found unread reply emails', { count: results.length });

          const fetch = imap.fetch(results, {
            bodies: '',
            markSeen: true,       // Mark as read after fetching
            struct: true,
          });

          let pending = results.length;

          fetch.on('message', (msg) => {
            let raw = '';

            msg.on('body', (stream) => {
              stream.on('data', (chunk: Buffer) => {
                raw += chunk.toString('utf8');
              });
            });

            msg.once('end', async () => {
              try {
                const parsed: ParsedMail = await simpleParser(raw);

                const fromAddress = (parsed.from?.value?.[0]?.address || '').trim().toLowerCase();
                const textBody = parsed.text || '';
                const htmlBody = parsed.html || undefined;
                const subject = (parsed.subject || '').trim();
                const inReplyTo = parsed.inReplyTo
                  ? (Array.isArray(parsed.inReplyTo) ? parsed.inReplyTo[0] : parsed.inReplyTo)
                  : undefined;
                const messageId = parsed.messageId || '';
                const date = parsed.date || new Date();
                const references = parsed.references
                  ? (Array.isArray(parsed.references) ? parsed.references.join(' ') : parsed.references)
                  : undefined;

                const hasReplyHeaders = !!inReplyTo || !!references;
                const looksLikeReplySubject = /^(?:re|aw|sv|antw|odp)\s*:/i.test(subject);

                // Ignore unrelated unread mail; keep messages that look like replies.
                if (!hasReplyHeaders && !looksLikeReplySubject) {
                  pending--;
                  if (pending === 0) {
                    imap.end();
                  }
                  return;
                }

                replies.push({
                  from: fromAddress,
                  subject,
                  textBody,
                  htmlBody: htmlBody || undefined,
                  inReplyTo,
                  messageId,
                  date,
                  references,
                });
              } catch (parseErr) {
                logger.error('Failed to parse email', {
                  error: (parseErr as Error).message,
                });
              }

              pending--;
              if (pending === 0) {
                imap.end();
              }
            });
          });

          fetch.once('error', (fetchErr) => {
            logger.error('IMAP fetch error', { error: fetchErr.message });
            imap.end();
            reject(fetchErr);
          });

          fetch.once('end', () => {
            // Wait for all message parsing to complete
            if (pending === 0) {
              imap.end();
            }
          });
        });
      });
    });

    imap.once('error', (imapErr: Error) => {
      logger.error('IMAP connection error', { error: imapErr.message });
      reject(imapErr);
    });

    imap.once('end', () => {
      resolve(replies);
    });

    imap.connect();
  });
}

/**
 * Extract the slot selection number from a reply email body.
 * Recognizes patterns like: "1", "2", "3", "option 1", "select 2",
 * "Option 3", "choose 1", "prefer 2", "slot 1", "#2", etc.
 * Returns 0-based index or undefined if no selection found.
 */
export function extractSlotSelection(text: string): number | undefined {
  // Clean up: get plain text, remove quoted reply content (lines starting with >)
  const cleanLines = text
    .split('\n')
    .filter((line) => !line.trim().startsWith('>'))
    .join('\n')
    .trim();

  // Try various patterns, most specific first
  const patterns = [
    /\b(?:option|select|choose|prefer|pick|slot|#)\s*(\d)\b/i,
    /\b(\d)\s*(?:option|slot|please|works|is fine|is good|looks good)\b/i,
    /^\s*(\d)\s*$/m,                  // Just a number on its own line
    /\b(?:the\s+)?(?:first|1st)\b/i,  // "the first", "1st"
    /\b(?:the\s+)?(?:second|2nd)\b/i,  // "the second", "2nd"
    /\b(?:the\s+)?(?:third|3rd)\b/i,   // "the third", "3rd"
  ];

  // Check ordinal words first
  if (/\b(?:the\s+)?(?:first|1st)\s*(?:one|option|slot|time)?\b/i.test(cleanLines)) {
    return 0;
  }
  if (/\b(?:the\s+)?(?:second|2nd)\s*(?:one|option|slot|time)?\b/i.test(cleanLines)) {
    return 1;
  }
  if (/\b(?:the\s+)?(?:third|3rd)\s*(?:one|option|slot|time)?\b/i.test(cleanLines)) {
    return 2;
  }

  // Check numbered patterns
  for (const pattern of patterns.slice(0, 3)) {
    const match = cleanLines.match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num >= 1 && num <= 3) {
        return num - 1; // Convert to 0-based index
      }
    }
  }

  return undefined;
}
