'use client';

import React from 'react';

export interface Account {
  id: string;
  provider: 'google' | 'microsoft';
  email: string;
  displayName?: string;
  isActive: boolean;
}

interface AccountCardProps {
  account: Account;
  onDisconnect: (id: string) => Promise<void>;
  isLoading?: boolean;
}

export function AccountCard({ account, onDisconnect, isLoading = false }: AccountCardProps) {
  const handleDisconnect = async () => {
    if (window.confirm(`Disconnect ${account.email}?`)) {
      await onDisconnect(account.id);
    }
  };

  const providerLabel = account.provider === 'google' ? 'Google Calendar' : 'Microsoft Calendar';
  const providerIcon = account.provider === 'google' ? '🔍' : '📅';

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="text-2xl">{providerIcon}</div>
        <div>
          <p className="font-medium text-gray-900">{providerLabel}</p>
          <p className="text-sm text-gray-600">{account.email}</p>
          {account.displayName && (
            <p className="text-xs text-gray-500">{account.displayName}</p>
          )}
        </div>
      </div>
      <button
        onClick={handleDisconnect}
        disabled={isLoading}
        className="px-3 py-2 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {isLoading ? 'Disconnecting...' : 'Disconnect'}
      </button>
    </div>
  );
}
