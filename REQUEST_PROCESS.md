# Meeting Request Process Overview

This document describes the end-to-end flow for viewing and processing a meeting request in the AI Meeting Scheduler system.

---

## 1. Request Initiation

- **User submits a scheduling request** via web chat, Slack, or email.
- Example: "Schedule a meeting with john@example.com tomorrow at 2pm for 30 minutes"

---

## 2. NLP Parsing & Intent Extraction

- The system uses an AI agent (LangChain + OpenAI) to parse the request.
- Extracts:
  - Participants (emails, names)
  - Date/time reference
  - Duration
  - Meeting title
  - Importance
- If any fields are missing, the bot asks follow-up questions.

---

## 3. Availability Search

- The system queries all connected calendars (Google, Microsoft) for the user's and participants' availability.
- Merges busy intervals and finds free slots during business hours (9am-5pm).
- Ranks slots based on quality (time of day, calendar load, etc).
- Returns top 3 suggestions.

---

## 4. Slot Proposal & User Selection

- The bot proposes available slots to the user:
  - Example:
    1. Thu, Feb 6 at 02:00 PM
    2. Thu, Feb 6 at 03:00 PM
    3. Thu, Feb 6 at 04:00 PM
- User selects a slot by replying with the number (1, 2, or 3).

---

## 5. Confirmation & Booking

- User confirms the selected slot.
- The system creates a calendar event:
  - Google/Microsoft Calendar event
  - Invites all participants
  - Adds Google Meet link
  - Sets reminders
- Event is saved to the database.

---

## 6. External Coordination (if needed)

- If any participant is external (no calendar access):
  - The system drafts a professional email proposal.
  - Sends email to external participant with slot options.
  - Waits for reply and parses response.
  - Updates meeting status automatically.

---

## 7. Request Status Tracking

- All requests are tracked in the database:
  - Status: Draft, NeedInfo, Proposed, Booked, Cancelled
  - Linked to user and participants
  - Chat history and email threads are logged

---

## 8. Viewing a Request

- User can view request details in the web app:
  - Request summary (title, participants, status)
  - Proposed slots
  - Confirmation/cancellation options
  - Chat/email history
- API endpoint: `/api/requests/:id` returns request details.

---

## 9. Request Actions

- **Select Slot:** `/api/requests/:id/select-slot` (POST)
- **Confirm Booking:** `/api/requests/:id/confirm` (POST)
- **Cancel Request:** `/api/requests/:id/cancel` (POST)
- **Respond to External Reply:** `/api/requests/:id/external-reply` (POST)

---

## 10. Logging & Error Handling

- All actions are logged with context for debugging.
- Errors are handled gracefully and surfaced to the user with actionable messages.

---

## 11. Security & Privacy

- OAuth tokens are encrypted (AES-256-GCM).
- Sensitive data is protected in transit and at rest.
- Only authorized users can view or modify requests.

---

## 12. Example Request Flow

1. User submits request in Slack.
2. Bot parses and proposes slots.
3. User selects slot.
4. Bot confirms and books event.
5. Event is added to calendar and database.
6. User views request status in web app.

---

**For API details and request schema, see the project README and API docs.**
