'use client';

import React, { useState } from 'react';

interface ConfirmCardProps {
  title?: string;
  startTime: Date;
  endTime: Date;
  attendees: string[];
  importance?: 'Protected' | 'Movable' | 'Unknown';
  onConfirm: (importance?: string) => Promise<void>;
  onCancel: () => Promise<void>;
  isLoading?: boolean;
}

export function ConfirmCard({
  title = 'Meeting',
  startTime,
  endTime,
  attendees,
  importance = 'Unknown',
  onConfirm,
  onCancel,
  isLoading = false,
}: ConfirmCardProps) {
  const [selectedImportance, setSelectedImportance] = useState<string>(importance);

  const handleConfirm = async () => {
    await onConfirm(selectedImportance);
  };

  const handleCancel = async () => {
    await onCancel();
  };

  const dateStr = startTime.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = `${startTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })} - ${endTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <p className="text-gray-600 mt-1">{dateStr}</p>
        <p className="text-gray-600">{timeStr}</p>
      </div>

      {/* Attendees */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Attendees:</label>
        <div className="space-y-1">
          {attendees.map((attendee) => (
            <p key={attendee} className="text-sm text-gray-600">
              • {attendee}
            </p>
          ))}
        </div>
      </div>

      {/* Importance tagging */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-3">
          Meeting Importance:
        </label>
        <div className="grid grid-cols-3 gap-2">
          {['Protected', 'Movable', 'Unknown'].map((imp) => (
            <button
              key={imp}
              onClick={() => setSelectedImportance(imp)}
              className={`px-3 py-2 rounded border-2 text-sm font-medium transition-all ${
                selectedImportance === imp
                  ? 'border-blue-500 bg-blue-50 text-blue-900'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              } disabled:opacity-50`}
              disabled={isLoading}
            >
              {imp}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500 mt-2">
          {selectedImportance === 'Protected' &&
            'This meeting cannot be moved by the scheduling system'}
          {selectedImportance === 'Movable' &&
            'This meeting can be rescheduled if conflicts arise'}
          {selectedImportance === 'Unknown' && 'Importance not yet determined'}
        </p>
      </div>

      {/* Actions */}
      <div className="flex gap-3 pt-4">
        <button
          onClick={handleConfirm}
          disabled={isLoading}
          className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors font-medium"
        >
          {isLoading ? 'Confirming...' : 'Confirm Meeting'}
        </button>
        <button
          onClick={handleCancel}
          disabled={isLoading}
          className="flex-1 px-4 py-2 bg-gray-200 text-gray-900 rounded-lg hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
