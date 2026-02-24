'use client';

import React from 'react';

export interface TimeSlotOption {
  id?: string;
  index: number;
  startTime: Date;
  endTime: Date;
  score: number;
  reason: string;
}

interface SlotOptionsProps {
  slots: TimeSlotOption[];
  selectedIndex?: number;
  onSelectSlot: (index: number) => Promise<void>;
  isLoading?: boolean;
}

export function SlotOptions({
  slots,
  selectedIndex,
  onSelectSlot,
  isLoading = false,
}: SlotOptionsProps) {
  const handleSelect = async (index: number) => {
    await onSelectSlot(index);
  };

  const formatDateTime = (date: Date): { date: string; time: string } => {
    return {
      date: date.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      time: date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  };

  return (
    <div className="space-y-3">
      {slots.map((slot) => {
        const { date, time } = formatDateTime(slot.startTime);
        const isSelected = selectedIndex === slot.index;

        return (
          <button
            key={slot.index}
            onClick={() => handleSelect(slot.index)}
            disabled={isLoading}
            className={`w-full p-4 rounded-lg border-2 transition-all text-left ${
              isSelected
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 bg-white hover:border-blue-300'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="font-semibold text-gray-900">
                {date} at {time}
              </div>
              <div className="text-sm font-medium text-gray-500">
                Score: {slot.score}/100
              </div>
            </div>
            <p className="text-sm text-gray-600">{slot.reason}</p>
            {isSelected && (
              <div className="mt-2 text-sm text-blue-600 font-medium">✓ Selected</div>
            )}
          </button>
        );
      })}
    </div>
  );
}
