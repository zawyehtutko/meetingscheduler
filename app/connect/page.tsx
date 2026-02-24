'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AccountCard } from '@/components/AccountCard';
import { isValidUserId } from '@/lib/user-id';

interface CalendarAccount {
  id: string;
  provider: string;
  email: string;
  displayName: string;
  isActive: boolean;
  lastSyncedAt: string | null;
}

export default function ConnectPage() {
  const [accounts, setAccounts] = useState<CalendarAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    // Get or create userId
    let uid = localStorage.getItem('userId');
    if (!isValidUserId(uid)) {
      // Generate a new UUID for this user
      uid = crypto.randomUUID();
      localStorage.setItem('userId', uid);
    }
    setUserId(uid);
    fetchAccounts(uid);

    // Check for success/error messages in URL
    const params = new URLSearchParams(window.location.search);
    const success = params.get('success');
    const error = params.get('error');

    if (success === 'google_connected') {
      setSuccessMessage('✅ Google Calendar connected successfully!');
      fetchAccounts(uid); // Refresh accounts
      // Clear URL parameter
      window.history.replaceState({}, '', '/connect');
      // Auto-hide success message after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } else if (success === 'slack_connected') {
      setSuccessMessage('✅ Slack connected successfully!');
      // Clear URL parameter
      window.history.replaceState({}, '', '/connect');
      // Auto-hide success message after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } else if (success === 'microsoft_connected') {
      setSuccessMessage('✅ Microsoft Calendar connected successfully!');
      fetchAccounts(uid); // Refresh accounts
      // Clear URL parameter
      window.history.replaceState({}, '', '/connect');
      // Auto-hide success message after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } else if (error) {
      setErrorMessage(`❌ Connection failed: ${error}`);
      // Clear URL parameter and message after 5 seconds
      setTimeout(() => {
        setErrorMessage('');
        window.history.replaceState({}, '', '/connect');
      }, 5000);
    }
  }, []);

  const fetchAccounts = async (uid: string) => {
    try {
      const response = await fetch(`/api/accounts?userId=${uid}`);
      if (response.ok) {
        const data = await response.json();
        setAccounts(data.accounts || []);
      }
    } catch (error) {
      console.error('Error fetching accounts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleConnectGoogle = async () => {
    if (!userId) {
      alert('User ID not found. Please refresh the page.');
      return;
    }
    window.location.href = `/api/oauth/google/start?userId=${userId}`;
  };

  const handleConnectMicrosoft = async () => {
    console.log(userId);
    if (!userId) {
      alert('User ID not found. Please refresh the page.');
      return;
    }
    window.location.href = `/api/oauth/microsoft/start?userId=${userId}`;
  };

  const handleConnectSlack = async () => {
    // Pass userId in URL for OAuth flow
    if (!userId) {
      alert('User ID not found. Please refresh the page.');
      return;
    }
    window.location.href = `/api/oauth/slack/start?userId=${userId}`;
  };

  const handleDisconnect = async (accountId: string) => {
    if (!confirm('Are you sure you want to disconnect this calendar?')) {
      return;
    }

    try {
      const response = await fetch(`/api/accounts/${accountId}?userId=${userId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setAccounts(accounts.filter((acc) => acc.id !== accountId));
        alert('Calendar disconnected successfully');
      } else {
        alert('Failed to disconnect calendar');
      }
    } catch (error) {
      console.error('Error disconnecting account:', error);
      alert('Error disconnecting calendar');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h1 className="text-4xl font-bold text-gray-800 mb-2">
              Connect Your Calendars
            </h1>
            <p className="text-lg text-gray-600">
              Connect Google Calendar and Microsoft Outlook to enable intelligent scheduling
            </p>
          </div>

        </div>

        {/* Success Message */}
        {successMessage && (
          <div className="mb-6 bg-green-50 border-l-4 border-green-500 p-4 rounded-lg shadow-md animate-fade-in">
            <div className="flex items-center">
              <span className="text-green-800 font-semibold">{successMessage}</span>
              <button
                onClick={() => setSuccessMessage('')}
                className="ml-auto text-green-600 hover:text-green-800"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Error Message */}
        {errorMessage && (
          <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-lg shadow-md">
            <div className="flex items-center">
              <span className="text-red-800 font-semibold">{errorMessage}</span>
              <button
                onClick={() => setErrorMessage('')}
                className="ml-auto text-red-600 hover:text-red-800"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Connected Accounts Section */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <h2 className="text-2xl font-semibold text-gray-800 mb-6">
            Connected Accounts
          </h2>

          {loading ? (
            <div className="text-center py-8">
              <p className="text-gray-500">Loading accounts...</p>
            </div>
          ) : accounts.length === 0 ? (
            <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
              <p className="text-gray-500 text-lg">
                No calendars connected yet. Connect one below to get started.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={{
                    id: account.id,
                    provider: (account.provider as 'google' | 'microsoft'),
                    email: account.email,
                    displayName: account.displayName,
                    isActive: account.isActive,
                  }}
                  onDisconnect={() => handleDisconnect(account.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Connect Calendars Section */}
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-semibold text-gray-800 mb-6">
            Available Calendars
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Google Calendar */}
            <div className="border-2 border-gray-200 rounded-lg p-6 hover:border-blue-500 transition-colors cursor-pointer">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center mr-4">
                  <span className="text-2xl">📅</span>
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-gray-800">Google Calendar</h3>
                  <p className="text-sm text-gray-500">Gmail, Google Workspace</p>
                </div>
              </div>
              <p className="text-gray-600 mb-6">
                Connect your Google Calendar to enable seamless meeting scheduling across all your Google accounts.
              </p>
              <button
                onClick={handleConnectGoogle}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors"
              >
                Connect Google Calendar
              </button>
            </div>

            {/* Microsoft Calendar */}
            <div className="border-2 border-gray-200 rounded-lg p-6 hover:border-green-500 transition-colors cursor-pointer">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mr-4">
                  <span className="text-2xl">📆</span>
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-gray-800">Microsoft Outlook</h3>
                  <p className="text-sm text-gray-500">Microsoft 365, Outlook.com</p>
                </div>
              </div>
              <p className="text-gray-600 mb-6">
                Connect your Outlook calendar to enable meeting scheduling across your Microsoft 365 account.
              </p>
              <button
                onClick={handleConnectMicrosoft}
                className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors"
              >
                Connect Microsoft Outlook
              </button>
            </div>

            {/* Slack */}
            <div className="border-2 border-gray-200 rounded-lg p-6 hover:border-purple-500 transition-colors cursor-pointer">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center mr-4">
                  <span className="text-2xl">💬</span>
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-gray-800">Slack</h3>
                  <p className="text-sm text-gray-500">Meeting notifications</p>
                </div>
              </div>
              <p className="text-gray-600 mb-6">
                Get instant meeting confirmations and updates in your Slack workspace.
              </p>
              <button
                onClick={handleConnectSlack}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors"
              >
                Connect Slack
              </button>
            </div>
          </div>
        </div>

        {/* Info Section */}
        <div className="mt-8 bg-blue-50 border-l-4 border-blue-500 p-6 rounded">
          <h3 className="font-semibold text-blue-900 mb-3">🔒 Why Connect Multiple Calendars?</h3>
          <ul className="text-blue-800 space-y-2">
            <li>✅ Automatic availability checking across all calendars</li>
            <li>✅ AI suggests times when you're actually free</li>
            <li>✅ Prevents double-booking across different calendar systems</li>
            <li>✅ Secure encryption of your calendar access tokens</li>
            <li>✅ Your data stays private - never shared with third parties</li>
          </ul>
        </div>

        <div className="mt-8 text-center">
          <Link href="/requests" className="text-blue-600 hover:text-blue-700 font-semibold">
            Go to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

