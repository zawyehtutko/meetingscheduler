# AI Meeting Scheduler - Installation Guide

## Prerequisites

- Node.js 18+ and npm 9+
- PostgreSQL database
- Redis (optional, for caching and job queue)
- OpenAI API key

## Environment Setup

1. **Clone and install dependencies:**

```bash
npm install
```

2. **Configure environment variables:**

```bash
cp .env.example .env
```

Edit `.env` and configure:
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_URL`: Redis connection string (if using)
- `NEXTAUTH_SECRET`: Generate with `openssl rand -base64 32`
- `ENCRYPTION_KEY`: Generate with `openssl rand -hex 32`
- `OPENAI_API_KEY`: Your OpenAI API key

3. **Set up the database:**

```bash
npm run prisma:push
```

This will create all the necessary tables in your PostgreSQL database.

4. **Start the development server:**

```bash
npm run dev
```

The application will be available at http://localhost:3000

## Optional: Slack Integration

To enable Slack bot integration:

1. Create a Slack App at https://api.slack.com/apps
2. Enable Socket Mode or configure Event Subscriptions
3. Add required OAuth scopes:
   - `chat:write`
   - `im:history`
   - `channels:history`
   - `users:read`
4. Install the app to your workspace
5. Copy Bot Token and Signing Secret to `.env`

## Optional: Microsoft Teams Integration

To enable Teams bot integration:

1. Register an app in Azure AD
2. Create a Bot in Bot Framework
3. Configure messaging endpoint
4. Add required Microsoft Graph permissions:
   - `Calendars.ReadWrite`
   - `User.Read`
5. Copy credentials to `.env`

## Optional: Calendar Integration

### Google Calendar
1. Create a project in Google Cloud Console
2. Enable Google Calendar API
3. Create OAuth 2.0 credentials (Web application)
4. Add authorized redirect URI: `http://localhost:3000/api/calendar/google/callback`
5. Copy Client ID and Client Secret to `.env`

### Outlook Calendar
1. Register an app in Azure AD
2. Add Microsoft Graph API permissions:
   - `Calendars.ReadWrite`
   - `Calendars.ReadWrite.Shared`
3. Create a client secret
4. Copy credentials to `.env`

## Development Commands

```bash
# Run development server
npm run dev

# Type checking
npm run type-check

# Linting
npm run lint

# Prisma Studio (database GUI)
npm run prisma:studio

# Database migrations
npm run prisma:migrate

# Build for production
npm run build

# Start production server
npm start
```

## Project Structure

```
src/
├── app/               # Next.js App Router
│   ├── api/          # API routes
│   ├── (dashboard)/  # Dashboard pages
│   └── (auth)/       # Authentication pages
├── lib/              # Core business logic
│   ├── agents/       # AI scheduling agents
│   ├── calendar/     # Calendar integrations
│   ├── messaging/    # Bot integrations (Slack/Teams)
│   ├── email/        # Email service
│   └── utils/        # Utilities
├── components/       # React components
├── types/           # TypeScript types
└── hooks/           # React hooks
```

## Next Steps

1. Connect your calendars at `/setup`
2. Configure Slack or Teams integration
3. Start scheduling meetings via chat!

For detailed documentation, see [README.MD](README.MD)
