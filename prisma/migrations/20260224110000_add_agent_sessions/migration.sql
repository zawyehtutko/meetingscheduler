IF OBJECT_ID('dbo.AgentSessions', 'U') IS NULL
BEGIN
    CREATE TABLE [dbo].[AgentSessions] (
        [SessionId] UNIQUEIDENTIFIER NOT NULL
            CONSTRAINT [DF_AgentSessions_Id] DEFAULT (newid()),
        [UserId] UNIQUEIDENTIFIER NOT NULL,
        [Platform] NVARCHAR(20) NOT NULL,
        [ThreadKey] NVARCHAR(200) NULL,
        [Status] NVARCHAR(40) NOT NULL,
        [GraphStateJson] NVARCHAR(MAX) NOT NULL,
        [ExpiresAtUtc] DATETIME2 NULL,
        [CreatedAtUtc] DATETIME2 NOT NULL
            CONSTRAINT [DF_AgentSessions_CreatedAtUtc] DEFAULT (sysutcdatetime()),
        [UpdatedAtUtc] DATETIME2 NOT NULL
            CONSTRAINT [DF_AgentSessions_UpdatedAtUtc] DEFAULT (sysutcdatetime()),
        CONSTRAINT [PK_AgentSessions] PRIMARY KEY CLUSTERED ([SessionId])
    );

    CREATE INDEX [IX_AgentSessions_User_Platform_UpdatedAtUtc]
        ON [dbo].[AgentSessions]([UserId], [Platform], [UpdatedAtUtc] DESC);

    CREATE INDEX [IX_AgentSessions_ExpiresAtUtc]
        ON [dbo].[AgentSessions]([ExpiresAtUtc]);
END;
