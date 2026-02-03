import { configureStore } from '@reduxjs/toolkit';
import thermostatReducer from './thermostatSlice';
import scheduleReducer from './scheduleSlice';

export const store = configureStore({
  reducer: {
    thermostat: thermostatReducer,
    schedule: scheduleReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
