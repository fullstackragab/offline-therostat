import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/**
 * Schedule slice for the performance demonstration
 *
 * Contains 24 time slots (one per hour) that can be toggled on/off
 */

export type ScheduleEntry = {
  id: number;
  hour: number;
  enabled: boolean;
  label: string;
};

export type ScheduleState = {
  entries: ScheduleEntry[];
};

function formatHour(hour: number): string {
  if (hour === 0) return '12:00 AM';
  if (hour === 12) return '12:00 PM';
  if (hour < 12) return `${hour}:00 AM`;
  return `${hour - 12}:00 PM`;
}

const initialState: ScheduleState = {
  entries: Array.from({ length: 24 }, (_, i) => ({
    id: i,
    hour: i,
    enabled: i >= 6 && i <= 22, // Default: enabled 6 AM to 10 PM
    label: formatHour(i),
  })),
};

const scheduleSlice = createSlice({
  name: 'schedule',
  initialState,
  reducers: {
    toggleEntry: (state, action: PayloadAction<number>) => {
      const entry = state.entries.find((e) => e.id === action.payload);
      if (entry) {
        entry.enabled = !entry.enabled;
      }
    },
  },
});

export const { toggleEntry } = scheduleSlice.actions;

export default scheduleSlice.reducer;
