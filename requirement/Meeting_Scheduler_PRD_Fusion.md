## Page 1

# Product Requirements Document (PRD)
## Meeting Scheduler

<table>
  <tr>
    <td>Document Type</td>
    <td>S42 Labs PRD</td>
  </tr>
  <tr>
    <td>Product Name</td>
    <td>Meeting Scheduler</td>
  </tr>
  <tr>
    <td>Version</td>
    <td>1.0</td>
  </tr>
  <tr>
    <td>Status</td>
    <td>Draft</td>
  </tr>
  <tr>
    <td>Priority</td>
    <td>Priority Build</td>
  </tr>
  <tr>
    <td>Builder</td>
    <td>Fusion Solution (TBC)</td>
  </tr>
  <tr>
    <td>Author</td>
    <td>Jason Liew</td>
  </tr>
  <tr>
    <td>Created</td>
    <td>20 January 2026</td>
  </tr>
  <tr>
    <td>Last Updated</td>
    <td>20 January 2026</td>
  </tr>
</table>

**Context: This PRD is Provided as a Test Case**

This PRD is provided so we can understand how Fusion approaches product builds. We are not asking you to build this specific product right now.

**What we want to understand:**
* How you would approach the implementation
* Your estimated timeline using AI-assisted development tools (Cursor, Copilot, etc.)
* Any suggestions to improve the PRD, tech stack, or architecture
* How you think about the problem and your way of working

*Please come to the call prepared to discuss your approach and challenge our assumptions where you see improvements.*

## 1. Context

### About S42 Labs

S42 Labs is the builder-led product studio within Signal42 Group. We build AI-powered tools for sales, marketing, and operations teams — products that solve real problems, not demos looking for use cases.

Signal42 Group is an international practitioner-led business operating two complementary engines: Signal 42 (practitioner-led partner for operating model change, AI adoption, and commercial growth) and S42 Labs (product studio).

---


## Page 2

# Product Build Philosophy

All S42 Labs products follow these principles:

<table>
  <thead>
    <tr>
      <th>Principle</th>
      <th>What It Means</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>End-User First</td>
      <td>Design for the person doing the daily work, not management dashboards</td>
    </tr>
    <tr>
      <td>Remove, Don't Add</td>
      <td>Eliminate complexity rather than stack features</td>
    </tr>
    <tr>
      <td>AI as Interface</td>
      <td>Users interact conversationally, not through forms and dropdowns</td>
    </tr>
    <tr>
      <td>Zero-Training Adoption</td>
      <td>If someone needs training, the product has failed</td>
    </tr>
    <tr>
      <td>Settings-Light</td>
      <td>Make decisions so users don't have to configure everything</td>
    </tr>
  </tbody>
</table>

# Platform Dependency

<table>
  <thead>
    <tr>
      <th>Question</th>
      <th>Answer</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Uses Internal Platform?</td>
      <td>No — standalone build</td>
    </tr>
    <tr>
      <td>Components Required</td>
      <td>None</td>
    </tr>
    <tr>
      <td>Service Manifest Required?</td>
      <td>No</td>
    </tr>
  </tbody>
</table>

# 2. Product Summary

**One-Liner:** Meeting Scheduler is an AI-powered scheduling assistant that coordinates meetings across multiple team members' calendars, suggests optimal times for internal and external meetings, and handles the back-and-forth of scheduling via email and messaging — so users never have to manually find a meeting slot again.

**Problem Statement:** Scheduling meetings across multiple calendars is a manual, time-consuming process. Team members manage 4-5 email accounts each, coordinate with external clients who may not share calendar access, and waste significant time on back-and-forth emails to find suitable times. Important meetings get delayed, double-bookings occur, and low-priority meetings block time that should be protected for high-value work.

**Solution Overview:** An AI agent that connects to multiple calendar accounts, understands natural language scheduling requests, and autonomously coordinates meeting times. It communicates with external parties via email when direct calendar access isn't available, and always confirms with the user before finalising bookings.

**S42 Labs Angle:** Most scheduling tools require users to navigate dashboards, configure preferences, and manually set availability. Meeting Scheduler removes this friction — users simply tell it what they need ('Schedule a call with the client next week') and it handles the rest. The AI understands meeting importance, knows which existing meetings can be moved, and communicates directly with external parties. Human-in-the-loop confirmation ensures users stay in control without doing the work.

---


## Page 3

# 3. Users

## Primary User

<table>
  <thead>
    <tr>
      <th>Attribute</th>
      <th>Detail</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><b>Role</b></td>
      <td>Consultant / Team Member</td>
    </tr>
    <tr>
      <td><b>Context</b></td>
      <td>Small consultancy (5-15 people), multiple client engagements, technically comfortable</td>
    </tr>
    <tr>
      <td><b>Daily Reality</b></td>
      <td>10-20 meetings per week across multiple email accounts, constant context-switching between client work and admin</td>
    </tr>
    <tr>
      <td><b>Current Pain</b></td>
      <td>Spends 30+ minutes daily on scheduling logistics; misses optimal meeting times; double-books accidentally</td>
    </tr>
    <tr>
      <td><b>Success Looks Like</b></td>
      <td>Meetings get scheduled without manual calendar checking or email chains</td>
    </tr>
  </tbody>
</table>

## Secondary User / Buyer

<table>
  <thead>
    <tr>
      <th>Attribute</th>
      <th>Detail</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><b>Role</b></td>
      <td>Team Lead / Operations Manager</td>
    </tr>
    <tr>
      <td><b>Key Need</b></td>
      <td>Visibility into team availability and meeting load</td>
    </tr>
    <tr>
      <td><b>Decision Drivers</b></td>
      <td>Time savings, reduced scheduling conflicts, professional client experience</td>
    </tr>
  </tbody>
</table>

# 4. Requirements

## Core Capabilities (MVP)

Max 7 capabilities for MVP. More = scope too broad.

<table>
  <thead>
    <tr>
      <th>#</th>
      <th>Capability</th>
      <th>Description</th>
      <th>Acceptance Criteria</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>1</td>
      <td><b>Multi-Calendar Sync</b></td>
      <td>Connect to multiple Google/Outlook calendars per user</td>
      <td>User can link 5+ calendar accounts and see unified availability</td>
    </tr>
    <tr>
      <td>2</td>
      <td><b>Natural Language Requests</b></td>
      <td>Users request meetings conversationally via Slack or chat</td>
      <td>User can say 'Schedule a call with John next week' and system proposes times</td>
    </tr>
    <tr>
      <td>3</td>
      <td><b>Smart Time Suggestions</b></td>
      <td>AI suggests optimal meeting times based on all participants' availability</td>
      <td>System proposes 3 viable time slots within 30 seconds of request</td>
    </tr>
    <tr>
      <td>4</td>
      <td><b>External Coordination</b></td>
      <td>Communicate with external parties via email when calendar access unavailable</td>
      <td>System sends professional scheduling emails and processes responses</td>
    </tr>
    <tr>
      <td>5</td>
      <td><b>Meeting Scheduling</b></td>
      <td>Propose meeting times to external parties</td>
      <td>System proposes 3 viable time slots within 30 seconds of request</td>
    </tr>
    <tr>
      <td>6</td>
      <td><b>Meeting Confirmation</b></td>
      <td>Send professional confirmation email to external parties</td>
      <td>System sends professional confirmation email to external parties</td>
    </tr>
    <tr>
      <td>7</td>
      <td><b>Meeting Rescheduling</b></td>
      <td>Allow rescheduling of meetings</td>
      <td>System allows rescheduling of meetings</td>
    </tr>
  </tbody>
</table>

---


## Page 4

<table>
  <tr>
    <td>5</td>
    <td><strong>Meeting Importance Awareness</strong></td>
    <td>Understand which meetings can be moved vs. protected</td>
    <td>User can mark meetings as moveable; system respects protected time</td>
  </tr>
  <tr>
    <td>6</td>
    <td><strong>Human-in-the-Loop Confirmation</strong></td>
    <td>Require user approval before finalising bookings</td>
    <td>No meeting is booked without explicit user confirmation</td>
  </tr>
</table>

## Out of Scope

<table>
  <tr>
    <th>Exclusion</th>
    <th>Rationale</th>
  </tr>
  <tr>
    <td>Meeting transcription/notes</td>
    <td>Separate product handles post-meeting intelligence</td>
  </tr>
  <tr>
    <td>Video conferencing integration</td>
    <td>Out of MVP scope; meetings link to existing tools (Zoom, Meet)</td>
  </tr>
  <tr>
    <td>Complex recurring meeting logic</td>
    <td>MVP focuses on single meeting scheduling; recurrence in v2</td>
  </tr>
  <tr>
    <td>Team-wide availability dashboard</td>
    <td>Management reporting is secondary user need; MVP focuses on scheduling</td>
  </tr>
</table>

## 5. User Experience

### Interaction Model

<table>
  <tr>
    <th>Attribute</th>
    <th>Detail</th>
  </tr>
  <tr>
    <td><strong>Primary Mode</strong></td>
    <td>Conversational</td>
  </tr>
  <tr>
    <td><strong>Input Method</strong></td>
    <td>Text (Slack message or chat interface)</td>
  </tr>
  <tr>
    <td><strong>Fallback Behaviour</strong></td>
    <td>If AI cannot find suitable times, surfaces options to user with explanation and asks for guidance</td>
  </tr>
</table>

### Key User Flows

**Flow 1: Schedule Internal Meeting**
**Trigger:** User sends Slack message 'Schedule a team sync with Claire and Tim this week'
**Steps:** System checks all calendars → Identifies 3 available slots → Presents options to user → User selects preferred time → System sends calendar invites
**Success State:** Meeting appears on all participants' calendars with correct details

**Flow 2: Schedule External Meeting**
**Trigger:** User sends 'Set up a call with sarah@client.com for next week'
**Steps:** System checks internal availability → Drafts email to external party with proposed times → User approves email → System sends and monitors for response → Processes reply and confirms booking
**Success State:** Meeting confirmed with external party, calendar updated, user notified

### Zero-Training Validation

---


## Page 5

<table>
  <thead>
    <tr>
      <th>Element</th>
      <th>Can user figure out without help?</th>
      <th>If No, how do we fix it?</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Requesting a meeting</td>
      <td>Yes</td>
      <td>N/A — natural language</td>
    </tr>
    <tr>
      <td>Connecting calendars</td>
      <td>Partial</td>
      <td>One-time onboarding wizard with OAuth flow</td>
    </tr>
    <tr>
      <td>Marking meetings as moveable</td>
      <td>No</td>
      <td>System asks during confirmation; learns from patterns</td>
    </tr>
  </tbody>
</table>

# 6. Technical Context

## System Overview

<table>
  <thead>
    <tr>
      <th>Attribute</th>
      <th>Detail</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>System Type</strong></td>
      <td>Agent / Integration</td>
    </tr>
    <tr>
      <td><strong>Architecture</strong></td>
      <td>Python backend, Slack bot integration, deployed on cloud infrastructure</td>
    </tr>
  </tbody>
</table>

## External Integrations

<table>
  <thead>
    <tr>
      <th>System</th>
      <th>Integration Type</th>
      <th>Purpose</th>
      <th>Priority</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Google Calendar</td>
      <td>API (OAuth)</td>
      <td>Read/write calendar events</td>
      <td>Must Have</td>
    </tr>
    <tr>
      <td>Outlook Calendar</td>
      <td>API (OAuth)</td>
      <td>Read/write calendar events</td>
      <td>Must Have</td>
    </tr>
    <tr>
      <td>Slack</td>
      <td>Bot / API</td>
      <td>User interaction, notifications</td>
      <td>Must Have</td>
    </tr>
    <tr>
      <td>Gmail / SMTP</td>
      <td>API</td>
      <td>Send/receive scheduling emails</td>
      <td>Must Have</td>
    </tr>
  </tbody>
</table>

## Data Flow

<table>
  <thead>
    <tr>
      <th>Direction</th>
      <th>Data Source/Destination</th>
      <th>Format</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>In</td>
      <td>Calendar events, availability — Google/Outlook APIs</td>
      <td>JSON/iCal</td>
    </tr>
    <tr>
      <td>Out</td>
      <td>Calendar invites, emails — Calendar APIs, SMTP</td>
      <td>iCal, HTML email</td>
    </tr>
    <tr>
      <td>Stored</td>
      <td>User preferences, OAuth tokens — Application database</td>
      <td>Encrypted at rest</td>
    </tr>
  </tbody>
</table>

# 7. Success Metrics

<table>
  <thead>
    <tr>
      <th>Metric</th>
      <th>Target</th>
      <th>How Measured</th>
    </tr>
  </thead>
  <tbody>
    <!-- No data provided in the image -->
  </tbody>
</table>

---


## Page 6

<table>
  <tr>
    <td>Time to schedule (internal)</td>
    <td>&lt; 2 minutes</td>
    <td>Time from request to confirmed booking</td>
  </tr>
  <tr>
    <td>Successful scheduling rate</td>
    <td>&gt; 90%</td>
    <td>Requests resulting in booked meeting</td>
  </tr>
  <tr>
    <td>User adoption</td>
    <td>80% weekly active</td>
    <td>Team members using weekly</td>
  </tr>
</table>

# 8. Risks

<table>
  <thead>
    <tr>
      <th>Risk</th>
      <th>Likelihood</th>
      <th>Impact</th>
      <th>Mitigation</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Calendar API rate limits</td>
      <td>Medium</td>
      <td>Medium</td>
      <td>Implement caching and batch requests</td>
    </tr>
    <tr>
      <td>NLP misunderstanding requests</td>
      <td>Medium</td>
      <td>High</td>
      <td>Confirmation step before booking; clear fallback prompts</td>
    </tr>
    <tr>
      <td>OAuth token management complexity</td>
      <td>High</td>
      <td>Medium</td>
      <td>Use proven OAuth libraries; implement token refresh</td>
    </tr>
    <tr>
      <td>Conversational UX failure (philosophy risk)</td>
      <td>Medium</td>
      <td>High</td>
      <td>Exceptional error handling; graceful degradation to explicit options</td>
    </tr>
  </tbody>
</table>

# 9. Delivery

## Milestones

<table>
  <thead>
    <tr>
      <th>MS</th>
      <th>Description</th>
      <th>Target Date</th>
      <th>Acceptance Criteria</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>M1</td>
      <td>Technical spike — OAuth flow working for Google Calendar</td>
      <td>TBD</td>
      <td>Can read/write to test calendar</td>
    </tr>
    <tr>
      <td>M2</td>
      <td>Core scheduling logic — multi-calendar availability check</td>
      <td>TBD</td>
      <td>System suggests valid times across 3+ calendars</td>
    </tr>
    <tr>
      <td>M3</td>
      <td>Slack integration — conversational interface working</td>
      <td>TBD</td>
      <td>User can request meeting via Slack, receive options</td>
    </tr>
    <tr>
      <td>M4</td>
      <td>MVP complete — internal testing</td>
      <td>TBD</td>
      <td>End-to-end flow working for internal team</td>
    </tr>
  </tbody>
</table>

## Handoff Checklist

Complete before external development begins:

*   Product Description approved
*   PRD reviewed and approved
*   Service Manifest created (if platform integration) — N/A, standalone build
*   Design/wireframes provided — N/A, conversational UI
*   Test accounts/environments set up (Google, Slack)
*   Access granted (GitHub, Slack, ClickUp)
*   Success criteria agreed with builder

---


## Page 7

# Communication

<table>
  <thead>
    <tr>
      <th>Attribute</th>
      <th>Detail</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><b>Primary Contact</b></td>
      <td>Jason Liew, CPO — jasonliew@signal42.uk</td>
    </tr>
    <tr>
      <td><b>Slack Channel</b></td>
      <td>TBD — will be created on project kick-off</td>
    </tr>
    <tr>
      <td><b>Sync Cadence</b></td>
      <td>Weekly video call + async Slack updates</td>
    </tr>
    <tr>
      <td><b>ClickUp Project</b></td>
      <td>TBD — will be created on project kick-off</td>
    </tr>
  </tbody>
</table>

# 10. Open Questions

<table>
  <thead>
    <tr>
      <th>Question</th>
      <th>Owner</th>
      <th>Target Resolution</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Which Outlook API approach — Microsoft Graph or EWS?</td>
      <td>Builder</td>
      <td>M1 spike</td>
    </tr>
    <tr>
      <td>Email sending — use user's Gmail or dedicated S42 account?</td>
      <td>S42 Labs</td>
      <td>Before M3</td>
    </tr>
  </tbody>
</table>

S42 Labs — Signal42 Group | Template Version: 1.0