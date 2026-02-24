'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';

interface SlotOption {
  index: number;
  slotId: string;
  startTime: string;
  endTime: string;
  displayDate: string;
  displayTime: string;
}

interface RequestData {
  requestId: string;
  status: string;
  title: string;
  organizer: string;
  duration: number;
  slots: SlotOption[];
  message?: string;
}

export default function RespondPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const requestId = params.id as string;
  const preselectedSlot = searchParams.get('slot');
  const email = searchParams.get('email') || '';

  const [data, setData] = useState<RequestData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(
    preselectedSlot !== null ? parseInt(preselectedSlot) : null
  );
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmResult, setConfirmResult] = useState<string | null>(null);

  useEffect(() => {
    fetchRequestData();
  }, [requestId]);

  // Auto-confirm if slot was preselected from email link
  useEffect(() => {
    if (data && preselectedSlot !== null && data.status === 'AwaitingExternalReply') {
      // Don't auto-confirm, let user review first
    }
  }, [data, preselectedSlot]);

  const fetchRequestData = async () => {
    try {
      const response = await fetch(`/api/requests/${requestId}/external-reply`);
      if (!response.ok) {
        throw new Error('Failed to fetch request');
      }
      const result = await response.json();
      setData(result);

      if (result.status === 'Booked') {
        setConfirmed(true);
      }
    } catch (err) {
      setError('Unable to load this scheduling request. It may have expired or been cancelled.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSlot = async () => {
    if (selectedSlot === null) return;

    setSubmitting(true);
    try {
      const response = await fetch(`/api/requests/${requestId}/external-reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotIndex: selectedSlot,
          email: email,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to confirm slot');
      }

      setConfirmed(true);
      setConfirmResult(result.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="animate-pulse text-gray-500 text-lg">Loading...</div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md text-center">
          <div className="text-5xl mb-4">😕</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Request Not Found</h1>
          <p className="text-gray-600">{error}</p>
        </div>
      </div>
    );
  }

  if (confirmed || data?.status === 'Booked') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md text-center">
          <div className="text-5xl mb-4">✅</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Meeting Confirmed!</h1>
          <p className="text-gray-600 mb-4">
            {confirmResult || data?.message || 'This meeting has been confirmed. A confirmation email has been sent.'}
          </p>
          <div className="bg-green-50 rounded-lg p-4 border border-green-200">
            <p className="font-semibold text-green-800">{data?.title}</p>
            <p className="text-green-700 text-sm mt-1">Organized by {data?.organizer}</p>
          </div>
        </div>
      </div>
    );
  }

  if (data?.status !== 'AwaitingExternalReply') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-yellow-50 to-amber-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md text-center">
          <div className="text-5xl mb-4">ℹ️</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">{data?.title}</h1>
          <p className="text-gray-600">
            {data?.message || `This request is currently in "${data?.status}" status.`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white">
          <h1 className="text-2xl font-bold">{data?.title || 'Meeting Proposal'}</h1>
          <p className="text-blue-100 mt-1">
            {data?.organizer} wants to schedule a {data?.duration}-minute meeting with you
          </p>
        </div>

        {/* Slot options */}
        <div className="p-6">
          <p className="text-gray-700 font-medium mb-4">Please select your preferred time:</p>

          <div className="space-y-3">
            {data?.slots.map((slot) => (
              <button
                key={slot.index}
                onClick={() => setSelectedSlot(slot.index)}
                className={`w-full text-left p-4 rounded-xl border-2 transition-all ${
                  selectedSlot === slot.index
                    ? 'border-blue-500 bg-blue-50 shadow-md'
                    : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-800">{slot.displayDate}</p>
                    <p className="text-gray-600 text-sm mt-1">{slot.displayTime}</p>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                      selectedSlot === slot.index
                        ? 'border-blue-500 bg-blue-500'
                        : 'border-gray-300'
                    }`}
                  >
                    {selectedSlot === slot.index && (
                      <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button
            onClick={handleConfirmSlot}
            disabled={selectedSlot === null || submitting}
            className={`w-full mt-6 py-3 rounded-xl font-semibold text-white transition-all ${
              selectedSlot === null || submitting
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 shadow-lg hover:shadow-xl'
            }`}
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Confirming...
              </span>
            ) : (
              'Confirm This Time'
            )}
          </button>

          <p className="text-center text-gray-400 text-xs mt-4">
            Powered by AI Meeting Scheduler
          </p>
        </div>
      </div>
    </div>
  );
}
