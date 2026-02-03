import { createSlice, PayloadAction, createAsyncThunk } from '@reduxjs/toolkit';
import { setThermostatTarget, getThermostatState, setForceConflict } from './mockApi';

/**
 * CONFLICT RESOLUTION RULE:
 * ---------------------------------------------------------------------------
 * "Client Intent Wins, Server Version Gates"
 *
 * 1. We track a monotonically increasing `clientVersion` for each user intent.
 * 2. When a server response arrives, we compare its associated clientVersion
 *    against our current `latestSentVersion`.
 * 3. If the response's clientVersion < latestSentVersion, it's stale and ignored.
 * 4. If a conflict is detected (server confirmed a different target than requested),
 *    we check if the user has made newer changes. If yes, we re-queue their latest
 *    intent. If no, we accept the server's value as authoritative.
 *
 * This ensures:
 * - User intent is never silently overwritten by stale responses
 * - Out-of-order responses don't corrupt state
 * - Server conflicts are surfaced and handled predictably
 * ---------------------------------------------------------------------------
 */

export type PendingCommand = {
  target: number;
  clientVersion: number;
  status: 'pending' | 'in-flight' | 'failed';
  error?: string;
  timestamp: number;
};

export type ThermostatState = {
  // The last confirmed setpoint from the server
  currentSetpoint: number;
  // What the user wants (optimistic, may differ from server)
  desiredSetpoint: number;
  // Server's version for tracking
  serverVersion: number;
  // Our client-side version counter for ordering
  clientVersion: number;
  // The clientVersion of the most recent request we've sent
  latestSentVersion: number;
  // Queue of pending commands (coalesced - usually 0 or 1 item)
  pendingCommands: PendingCommand[];
  // Offline/online status
  isOffline: boolean;
  // Error state
  error: string | null;
  // Loading state
  isLoading: boolean;
  // Conflict info for display
  lastConflict: {
    requestedTarget: number;
    serverTarget: number;
    resolved: boolean;
  } | null;
};

const initialState: ThermostatState = {
  currentSetpoint: 72,
  desiredSetpoint: 72,
  serverVersion: 0,
  clientVersion: 0,
  latestSentVersion: 0,
  pendingCommands: [],
  isOffline: false,
  error: null,
  isLoading: false,
  lastConflict: null,
};

// Async thunk to fetch initial state
export const fetchInitialState = createAsyncThunk(
  'thermostat/fetchInitialState',
  async () => {
    const state = await getThermostatState();
    return state;
  }
);

// Async thunk to send setpoint to server
export const sendSetpoint = createAsyncThunk(
  'thermostat/sendSetpoint',
  async (
    { target, clientVersion }: { target: number; clientVersion: number },
    { rejectWithValue }
  ) => {
    try {
      const response = await setThermostatTarget({ target, clientVersion });
      return { ...response, requestedTarget: target, clientVersion };
    } catch (error) {
      return rejectWithValue({
        error: error instanceof Error ? error.message : 'Unknown error',
        target,
        clientVersion,
      });
    }
  }
);

const thermostatSlice = createSlice({
  name: 'thermostat',
  initialState,
  reducers: {
    // Optimistic setpoint change - immediate UI feedback
    setDesiredSetpoint: (state, action: PayloadAction<number>) => {
      const newTarget = action.payload;
      state.desiredSetpoint = newTarget;
      state.clientVersion++;
      state.error = null;
      state.lastConflict = null;

      // Coalesce: remove any pending commands and add new one
      // This ensures only the latest user intent is eventually sent
      state.pendingCommands = [
        {
          target: newTarget,
          clientVersion: state.clientVersion,
          status: 'pending',
          timestamp: Date.now(),
        },
      ];
    },

    // Toggle offline mode
    setOfflineMode: (state, action: PayloadAction<boolean>) => {
      state.isOffline = action.payload;
    },

    // Mark command as in-flight
    markCommandInFlight: (state, action: PayloadAction<number>) => {
      const command = state.pendingCommands.find(
        (c) => c.clientVersion === action.payload
      );
      if (command) {
        command.status = 'in-flight';
        state.latestSentVersion = action.payload;
      }
    },

    // Clear error
    clearError: (state) => {
      state.error = null;
    },

    // Force conflict for testing
    triggerForceConflict: () => {
      setForceConflict(true);
    },

    // Dismiss conflict notification
    dismissConflict: (state) => {
      if (state.lastConflict) {
        state.lastConflict.resolved = true;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch initial state
      .addCase(fetchInitialState.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchInitialState.fulfilled, (state, action) => {
        state.isLoading = false;
        state.currentSetpoint = action.payload.currentTarget;
        state.desiredSetpoint = action.payload.currentTarget;
        state.serverVersion = action.payload.serverVersion;
      })
      .addCase(fetchInitialState.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Failed to fetch state';
      })

      // Send setpoint
      .addCase(sendSetpoint.fulfilled, (state, action) => {
        const { success, confirmedTarget, serverVersion, requestedTarget, clientVersion } =
          action.payload;

        // CRITICAL: Ignore stale responses
        // If this response is for an older request than what we've sent since,
        // it's outdated and should not update our state
        if (clientVersion < state.latestSentVersion) {
          console.log(
            `[STALE] Ignoring response for v${clientVersion}, latest sent is v${state.latestSentVersion}`
          );
          return;
        }

        // Remove the completed command from queue
        state.pendingCommands = state.pendingCommands.filter(
          (c) => c.clientVersion !== clientVersion
        );

        if (!success) {
          // Server returned failure - re-queue the command
          state.error = action.payload.error || 'Request failed';
          state.pendingCommands.push({
            target: requestedTarget,
            clientVersion,
            status: 'failed',
            error: action.payload.error,
            timestamp: Date.now(),
          });
          return;
        }

        // Update server version
        state.serverVersion = serverVersion;

        // CONFLICT DETECTION: Server confirmed different target than requested
        if (confirmedTarget !== requestedTarget) {
          console.log(
            `[CONFLICT] Requested ${requestedTarget}, server confirmed ${confirmedTarget}`
          );

          state.lastConflict = {
            requestedTarget,
            serverTarget: confirmedTarget,
            resolved: false,
          };

          // CONFLICT RESOLUTION: Check if user has newer intent
          const hasNewerIntent = state.pendingCommands.some(
            (c) => c.clientVersion > clientVersion
          );

          if (hasNewerIntent) {
            // User has already changed their mind - their newer intent will be sent
            // Accept server value as current, but keep pending command
            state.currentSetpoint = confirmedTarget;
            console.log('[CONFLICT] User has newer intent, will resend');
          } else {
            // No newer user intent - accept server value as authoritative
            // This handles the case where another device changed the thermostat
            state.currentSetpoint = confirmedTarget;
            state.desiredSetpoint = confirmedTarget;
            console.log('[CONFLICT] No newer intent, accepting server value');
          }
        } else {
          // Normal success - update current to match confirmed
          state.currentSetpoint = confirmedTarget;
          state.error = null;
        }
      })
      .addCase(sendSetpoint.rejected, (state, action) => {
        const payload = action.payload as {
          error: string;
          target: number;
          clientVersion: number;
        };

        // Mark command as failed but keep in queue for retry
        const command = state.pendingCommands.find(
          (c) => c.clientVersion === payload.clientVersion
        );
        if (command) {
          command.status = 'failed';
          command.error = payload.error;
        }
        state.error = payload.error;
      });
  },
});

export const {
  setDesiredSetpoint,
  setOfflineMode,
  markCommandInFlight,
  clearError,
  triggerForceConflict,
  dismissConflict,
} = thermostatSlice.actions;

export default thermostatSlice.reducer;
