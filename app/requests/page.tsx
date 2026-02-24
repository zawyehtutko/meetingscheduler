'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isValidUserId } from '@/lib/user-id';

interface Participant {
  id: string;
  email: string;
  name: string;
  role: string;
  attendanceStatus: string;
}

interface ProposedSlot {
  index: number;
  slotId: string;
  startTime: string;
  endTime: string;
  isSelected: boolean;
  important: boolean;
  rankScore: number;
}

interface EmailThread {
  threadId: string;
  externalEmail: string;
  status: string;
  createdAt: string;
}

interface ConversationMessage {
  id: string;
  role: string;
  text: string;
  createdAt: string;
}

interface SchedulingRequest {
  id: string;
  title: string;
  description: string;
  status: string;
  isImportant: boolean;
  requestType: string;
  duration: number;
  timeWindowStart: string | null;
  timeWindowEnd: string | null;
  createdAt: string;
  updatedAt: string;
  participants: Participant[];
  proposedSlots: ProposedSlot[];
  selectedSlot: { startTime: string; endTime: string } | null;
  emailThreads: EmailThread[];
  conversationMessages: ConversationMessage[];
  hasCalendarEvent: boolean;
  calendarProvider: string | null;
}

interface CalendarEvent {
  provider: string;
  accountEmail: string;
  startTime: string;
  endTime: string;
  duration: number;
}

export default function RequestsPage() {
  const [requests, setRequests] = useState<SchedulingRequest[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string>('');
  const [filter, setFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'requests' | 'calendar'>('requests');
  const [expandedRequest, setExpandedRequest] = useState<string | null>(null);

  useEffect(() => {
    let uid = localStorage.getItem('userId');
    if (!isValidUserId(uid)) {
      uid = crypto.randomUUID();
      localStorage.setItem('userId', uid);
    }

    setUserId(uid);
    fetchData(uid);
  }, []);

  useEffect(() => {
    if (!userId) return;

    const interval = setInterval(() => {
      fetchData(userId);
    }, 30000);

    return () => clearInterval(interval);
  }, [userId]);

  const fetchData = async (uid: string) => {
    try {
      // Fetch scheduling requests from DB
      const requestsResponse = await fetch(`/api/requests?userId=${uid}`);
      if (requestsResponse.ok) {
        const requestsData = await requestsResponse.json();
        setRequests(requestsData.requests || []);
      }

      // Fetch calendar events
      const eventsResponse = await fetch(`/api/calendar/events?userId=${uid}&days=30`);
      if (eventsResponse.ok) {
        const eventsData = await eventsResponse.json();
        setCalendarEvents(eventsData.events || []);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusConfig = (status: string) => {
    const configs: Record<string, { color: string; bg: string; icon: string; label: string }> = {
      Draft: { color: 'text-gray-700', bg: 'bg-gray-100', icon: '📝', label: 'Draft' },
      NeedInfo: { color: 'text-yellow-700', bg: 'bg-yellow-100', icon: '❓', label: 'Needs Info' },
      Proposed: { color: 'text-blue-700', bg: 'bg-blue-100', icon: '📋', label: 'Proposed' },
      AwaitingExternalReply: {
        color: 'text-purple-700',
        bg: 'bg-purple-100',
        icon: '⏳',
        label: 'Awaiting Response',
      },
      AwaitingUserConfirm: {
        color: 'text-orange-700',
        bg: 'bg-orange-100',
        icon: '👤',
        label: 'Awaiting Your Confirm',
      },
      Booked: { color: 'text-green-700', bg: 'bg-green-100', icon: '✅', label: 'Booked' },
      Cancelled: { color: 'text-red-700', bg: 'bg-red-100', icon: '❌', label: 'Cancelled' },
    };
    return configs[status] || { color: 'text-gray-700', bg: 'bg-gray-100', icon: '📄', label: status };
  };

  const filteredRequests = requests.filter((req) => {
    if (filter === 'all') return true;
    return req.status === filter;
  });

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const formatDateTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const formatTime = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const groupEventsByDate = (events: CalendarEvent[]) => {
    const grouped: { [key: string]: CalendarEvent[] } = {};
    
    events.forEach((event) => {
      const dateKey = new Date(event.startTime).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      
      if (!grouped[dateKey]) {
        grouped[dateKey] = [];
      }
      grouped[dateKey].push(event);
    });
    
    return grouped;
  };

  const statusCounts = requests.reduce(
    (acc, req) => {
      acc[req.status] = (acc[req.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const groupedEvents = groupEventsByDate(calendarEvents);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h1 className="text-4xl font-bold text-gray-800 mb-2">
              {viewMode === 'calendar' ? 'My Calendar Events' : 'Scheduling Requests'}
            </h1>
            <p className="text-lg text-gray-600">
              {viewMode === 'calendar'
                ? 'View all your upcoming events from connected calendars'
                : 'Track meeting proposals, external confirmations, and bookings'}
            </p>
          </div>

        </div>

        {/* View Mode Tabs */}
        <div className="bg-white rounded-lg shadow-lg p-3 mb-4 flex gap-3">
          <button
            onClick={() => setViewMode('requests')}
            className={`px-6 py-3 rounded-lg font-semibold transition-colors ${
              viewMode === 'requests'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            📋 Scheduling Requests
            {requests.length > 0 && (
              <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-white/20">
                {requests.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setViewMode('calendar')}
            className={`px-6 py-3 rounded-lg font-semibold transition-colors ${
              viewMode === 'calendar'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            📅 Calendar Events
          </button>
        </div>

        {/* Filter Tabs - Only for requests view */}
        {viewMode === 'requests' && (
          <div className="bg-white rounded-lg shadow-lg p-3 mb-6 flex flex-wrap gap-2">
            {[
              { key: 'all', label: 'All' },
              { key: 'AwaitingExternalReply', label: 'Awaiting Response' },
              { key: 'Proposed', label: 'Proposed' },
              { key: 'Booked', label: 'Booked' },
              { key: 'NeedInfo', label: 'Needs Info' },
              { key: 'Cancelled', label: 'Cancelled' },
            ].map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  filter === key
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {label}
                {key !== 'all' && statusCounts[key] ? (
                  <span className="ml-1 text-xs opacity-75">({statusCounts[key]})</span>
                ) : key === 'all' ? (
                  <span className="ml-1 text-xs opacity-75">({requests.length})</span>
                ) : null}
              </button>
            ))}
          </div>
        )}

        {/* Content */}
        <div className="space-y-4">
          {loading ? (
            <div className="bg-white rounded-lg shadow-lg p-8 text-center">
              <div className="animate-pulse text-gray-500">Loading...</div>
            </div>
          ) : viewMode === 'requests' ? (
            /* Scheduling Requests View */
            filteredRequests.length === 0 ? (
              <div className="bg-white rounded-2xl shadow-lg p-12 text-center">
                <div className="text-5xl mb-4">📋</div>
                <p className="text-gray-500 text-lg mb-2">
                  {requests.length === 0
                    ? 'No scheduling requests yet'
                    : `No requests with status "${filter}"`}
                </p>
                <p className="text-gray-400 text-sm">
                  Create a meeting from Slack or API and it will appear here.
                </p>
                <Link
                  href="/connect"
                  className="inline-block mt-4 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Connect Calendar
                </Link>
              </div>
            ) : (
              filteredRequests.map((req) => {
                const statusConfig = getStatusConfig(req.status);
                const isExpanded = expandedRequest === req.id;

                return (
                  <div
                    key={req.id}
                    className="bg-white rounded-xl shadow-lg overflow-hidden hover:shadow-xl transition-shadow"
                  >
                    {/* Main row */}
                    <div
                      className="p-6 cursor-pointer"
                      onClick={() => setExpandedRequest(isExpanded ? null : req.id)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <span className="text-2xl">{statusConfig.icon}</span>
                            <h3 className="text-xl font-bold text-gray-800">{req.title}</h3>
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-semibold ${statusConfig.bg} ${statusConfig.color}`}
                            >
                              {statusConfig.label}
                            </span>
                            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700">
                              {req.duration} min
                            </span>
                            {req.requestType === 'External' && (
                              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
                                External
                              </span>
                            )}
                            {req.isImportant && (
                              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                                Important
                              </span>
                            )}
                          </div>

                          {/* Participants */}
                          <div className="flex flex-wrap gap-2 mt-2 ml-10">
                            {req.participants.map((p) => (
                              <span
                                key={p.id}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs bg-blue-50 text-blue-700"
                              >
                                {p.role === 'external' ? '🌐' : '👤'} {p.name || p.email}
                                {p.attendanceStatus === 'Accepted' && (
                                  <span className="text-green-600 ml-1">✓</span>
                                )}
                              </span>
                            ))}
                          </div>

                          {/* Confirmed time display */}
                          {req.status === 'Booked' && req.selectedSlot && (
                            <div className="mt-3 ml-10 inline-flex items-center gap-2 px-4 py-2 bg-green-50 rounded-lg border border-green-200">
                              <span className="text-green-700 font-semibold">
                                📅 {formatDateTime(req.selectedSlot.startTime)} -{' '}
                                {formatTime(req.selectedSlot.endTime)}
                              </span>
                              {req.hasCalendarEvent && (
                                <span className="text-green-600 text-xs">✅ On Calendar</span>
                              )}
                            </div>
                          )}

                          {/* Awaiting External info */}
                          {req.status === 'AwaitingExternalReply' && (
                            <div className="mt-3 ml-10 inline-flex items-center gap-2 px-4 py-2 bg-purple-50 rounded-lg border border-purple-200">
                              <span className="text-purple-700 text-sm">
                                📧 Email sent to{' '}
                                {req.emailThreads.map((t) => t.externalEmail).join(', ')}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Date & Expand */}
                        <div className="text-right flex flex-col items-end gap-2">
                          <span className="text-xs text-gray-400">{formatDate(req.createdAt)}</span>
                          <svg
                            className={`w-5 h-5 text-gray-400 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 9l-7 7-7-7"
                            />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {/* Expanded details */}
                    {isExpanded && (
                      <div className="border-t border-gray-100 bg-gray-50 p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {/* Proposed Slots */}
                          {req.proposedSlots.length > 0 && (
                            <div>
                              <h4 className="font-semibold text-gray-700 mb-3">Proposed Time Slots</h4>
                              <div className="space-y-2">
                                {req.proposedSlots.map((slot) => (
                                  <div
                                    key={slot.slotId}
                                    className={`flex items-center justify-between p-3 rounded-lg border ${
                                      slot.isSelected
                                        ? 'border-green-300 bg-green-50'
                                        : 'border-gray-200 bg-white'
                                    }`}
                                  >
                                    <div>
                                      <p className="font-medium text-sm text-gray-800">
                                        {formatDateTime(slot.startTime)}
                                      </p>
                                      <p className="text-xs text-gray-500">
                                        to {formatTime(slot.endTime)}
                                      </p>
                                    </div>
                                    {slot.isSelected && (
                                      <span className="text-xs font-semibold text-green-700 px-2 py-1 bg-green-100 rounded-full">
                                        Selected
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Email Threads / Activity */}
                          <div>
                            <h4 className="font-semibold text-gray-700 mb-3">Activity</h4>
                            <div className="space-y-2">
                              {/* Conversation messages (e.g. proposal sent) */}
                              {req.conversationMessages?.map((msg) => (
                                <div
                                  key={msg.id}
                                  className="flex items-start gap-3 p-3 bg-white rounded-lg border border-blue-200"
                                >
                                  <span className="text-lg mt-0.5">
                                    {msg.role === 'assistant' ? '🤖' : '👤'}
                                  </span>
                                  <div className="flex-1">
                                    <p className="text-sm text-gray-800 whitespace-pre-line">
                                      {msg.text}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-1">
                                      {formatDateTime(msg.createdAt)}
                                    </p>
                                  </div>
                                </div>
                              ))}

                              {/* Email threads */}
                              {req.emailThreads.length > 0 ? (
                                req.emailThreads.map((thread) => (
                                  <div
                                    key={thread.threadId}
                                    className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-200"
                                  >
                                    <span className="text-lg">
                                      {thread.status === 'Confirmed' ? '✅' : '📧'}
                                    </span>
                                    <div>
                                      <p className="text-sm font-medium text-gray-800">
                                        {thread.status === 'Confirmed'
                                          ? 'Confirmed by'
                                          : 'Email sent to'}{' '}
                                        {thread.externalEmail}
                                      </p>
                                      <p className="text-xs text-gray-500">
                                        {formatDateTime(thread.createdAt)}
                                      </p>
                                    </div>
                                  </div>
                                ))
                              ) : (
                                !req.conversationMessages?.length && (
                                  <p className="text-sm text-gray-500 p-3 bg-white rounded-lg border border-gray-200">
                                    No activity yet
                                  </p>
                                )
                              )}

                              {req.hasCalendarEvent && (
                                <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-green-200">
                                  <span className="text-lg">📅</span>
                                  <div>
                                    <p className="text-sm font-medium text-green-800">
                                      Added to {req.calendarProvider === 'microsoft' ? 'Outlook Calendar' : req.calendarProvider === 'google' ? 'Google Calendar' : 'Calendar'}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Original request text */}
                            {req.description && (
                              <div className="mt-4">
                                <h4 className="font-semibold text-gray-700 mb-2">Original Request</h4>
                                <p className="text-sm text-gray-600 p-3 bg-white rounded-lg border border-gray-200 italic">
                                  &quot;{req.description}&quot;
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Timestamps */}
                        <div className="flex justify-between text-xs text-gray-400 pt-4 mt-4 border-t border-gray-200">
                          {req.isImportant ? (
                            <span className="text-rose-600 font-medium">
                              Important meetings cannot be cancelled or rescheduled.
                            </span>
                          ) : (
                            <span />
                          )}
                          <span>Created: {formatDateTime(req.createdAt)}</span>
                          <span>Updated: {formatDateTime(req.updatedAt)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : (
            /* Calendar Events View */
            Object.keys(groupedEvents).length === 0 ? (
              <div className="bg-white rounded-2xl shadow-lg p-12 text-center">
                <div className="text-5xl mb-4">📅</div>
                <p className="text-gray-500 text-lg">
                  No upcoming events found. Connect your calendar to see your schedule!
                </p>
                <a
                  href="/connect"
                  className="inline-block mt-4 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Connect Calendar
                </a>
              </div>
            ) : (
              Object.entries(groupedEvents).map(([dateKey, events]) => (
                <div key={dateKey} className="bg-white rounded-xl shadow-lg p-6">
                  <h2 className="text-xl font-bold text-gray-800 mb-4 border-b pb-3">{dateKey}</h2>
                  <div className="space-y-3">
                    {events.map((event, idx) => {
                      const startTime = new Date(event.startTime);
                      const endTime = new Date(event.endTime);
                      const timeRange = `${startTime.toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })} - ${endTime.toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`;

                      return (
                        <div
                          key={`${event.startTime}-${idx}`}
                          className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border-l-4 border-blue-500"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-1">
                              <span className="font-bold text-gray-800">{timeRange}</span>
                              <span className="px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800">
                                {event.duration} min
                              </span>
                            </div>
                            <div className="text-sm text-gray-500">
                              {event.provider === 'google' ? '📧 Google Calendar' : event.provider === 'microsoft' ? '📘 Outlook Calendar' : event.provider}{' '}
                              • {event.accountEmail}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )
          )}
        </div>

        <div className="mt-8 text-center">
          <Link href="/connect" className="text-blue-600 hover:text-blue-700 font-semibold">
            Manage calendar connections
          </Link>
        </div>
      </div>
    </div>
  );
}

