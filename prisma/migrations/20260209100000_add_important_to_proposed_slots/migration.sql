IF COL_LENGTH('dbo.ProposedSlots', 'Important') IS NULL
BEGIN
    ALTER TABLE [dbo].[ProposedSlots]
    ADD [Important] BIT NOT NULL
        CONSTRAINT [DF_ProposedSlots_Important] DEFAULT ((0));
END;
