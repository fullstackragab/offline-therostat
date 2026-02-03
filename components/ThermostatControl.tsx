import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setDesiredSetpoint,
  setOfflineMode,
  sendSetpoint,
  fetchInitialState,
  markCommandInFlight,
  clearError,
  triggerForceConflict,
  dismissConflict,
} from '../store/thermostatSlice';

// Mock current temperature (simulates sensor reading)
const MOCK_CURRENT_TEMPERATURE = 70;

export function ThermostatControl() {
  const dispatch = useAppDispatch();
  const {
    currentSetpoint,
    desiredSetpoint,
    isOffline,
    error,
    isLoading,
    pendingCommands,
    lastConflict,
    clientVersion,
  } = useAppSelector((state) => state.thermostat);

  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousOfflineRef = useRef(isOffline);

  // Fetch initial state on mount
  useEffect(() => {
    dispatch(fetchInitialState());
  }, [dispatch]);

  // Flush queue when coming back online
  useEffect(() => {
    if (previousOfflineRef.current && !isOffline) {
      // Was offline, now online - flush queue
      flushQueue();
    }
    previousOfflineRef.current = isOffline;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOffline]); // Intentionally omit flushQueue - it changes every render

  // Process queue with debounce to allow coalescing
  useEffect(() => {
    if (isOffline) return;

    const pendingCommand = pendingCommands.find((c) => c.status === 'pending');
    if (!pendingCommand) return;

    // Debounce to allow coalescing rapid changes
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
    }

    flushTimerRef.current = setTimeout(() => {
      dispatch(markCommandInFlight(pendingCommand.clientVersion));
      dispatch(
        sendSetpoint({
          target: pendingCommand.target,
          clientVersion: pendingCommand.clientVersion,
        })
      );
    }, 300);

    return () => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
      }
    };
  }, [pendingCommands, isOffline, dispatch]);

  const flushQueue = useCallback(() => {
    const pendingCommand = pendingCommands.find(
      (c) => c.status === 'pending' || c.status === 'failed'
    );
    if (pendingCommand) {
      dispatch(markCommandInFlight(pendingCommand.clientVersion));
      dispatch(
        sendSetpoint({
          target: pendingCommand.target,
          clientVersion: pendingCommand.clientVersion,
        })
      );
    }
  }, [pendingCommands, dispatch]);

  const handleIncrement = () => {
    dispatch(setDesiredSetpoint(desiredSetpoint + 1));
  };

  const handleDecrement = () => {
    dispatch(setDesiredSetpoint(desiredSetpoint - 1));
  };

  const handleRetry = () => {
    dispatch(clearError());
    flushQueue();
  };

  const handleForceConflict = () => {
    dispatch(triggerForceConflict());
    // Trigger a change to see the conflict
    dispatch(setDesiredSetpoint(desiredSetpoint));
  };

  const hasPending = pendingCommands.length > 0;
  const isSyncing = pendingCommands.some((c) => c.status === 'in-flight');

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading thermostat...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Thermostat Control</Text>

      {/* Current Temperature */}
      <View style={styles.tempDisplay}>
        <Text style={styles.tempLabel}>Current Temperature</Text>
        <Text style={styles.tempValue}>{MOCK_CURRENT_TEMPERATURE}°F</Text>
      </View>

      {/* Target Setpoint */}
      <View style={styles.setpointContainer}>
        <Text style={styles.setpointLabel}>Target Setpoint</Text>
        <View style={styles.stepperContainer}>
          <TouchableOpacity
            style={styles.stepperButton}
            onPress={handleDecrement}
          >
            <Text style={styles.stepperText}>−</Text>
          </TouchableOpacity>

          <View style={styles.setpointValueContainer}>
            <Text style={styles.setpointValue}>{desiredSetpoint}°F</Text>
            {hasPending && (
              <Text style={styles.pendingIndicator}>
                {isSyncing ? '⟳ syncing...' : '• pending'}
              </Text>
            )}
            {currentSetpoint !== desiredSetpoint && !hasPending && (
              <Text style={styles.confirmedValue}>
                (server: {currentSetpoint}°F)
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.stepperButton}
            onPress={handleIncrement}
          >
            <Text style={styles.stepperText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Offline Mode Toggle */}
      <View style={styles.offlineToggle}>
        <Text style={styles.offlineLabel}>
          Offline Mode {isOffline ? '(queuing)' : '(live)'}
        </Text>
        <Switch
          value={isOffline}
          onValueChange={(value) => {
            dispatch(setOfflineMode(value));
          }}
          trackColor={{ false: '#ccc', true: '#ff9500' }}
          thumbColor={isOffline ? '#fff' : '#f4f3f4'}
        />
      </View>

      {/* Error Display */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>⚠ {error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={handleRetry}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Conflict Display */}
      {lastConflict && !lastConflict.resolved && (
        <View style={styles.conflictContainer}>
          <Text style={styles.conflictText}>
            ⚡ Conflict detected: requested {lastConflict.requestedTarget}°F,
            server has {lastConflict.serverTarget}°F
          </Text>
          <TouchableOpacity
            style={styles.dismissButton}
            onPress={() => dispatch(dismissConflict())}
          >
            <Text style={styles.dismissButtonText}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Debug: Force Conflict Button */}
      <TouchableOpacity
        style={styles.debugButton}
        onPress={handleForceConflict}
      >
        <Text style={styles.debugButtonText}>Force Conflict (Debug)</Text>
      </TouchableOpacity>

      {/* Status Display */}
      <View style={styles.statusContainer}>
        <Text style={styles.statusText}>
          Client Version: {clientVersion} | Pending: {pendingCommands.length}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 20,
    textAlign: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#666',
  },
  tempDisplay: {
    alignItems: 'center',
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
  tempLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  tempValue: {
    fontSize: 36,
    fontWeight: '300',
    color: '#333',
  },
  setpointContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  setpointLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperText: {
    fontSize: 28,
    color: '#fff',
    fontWeight: '300',
  },
  setpointValueContainer: {
    minWidth: 120,
    alignItems: 'center',
    marginHorizontal: 20,
  },
  setpointValue: {
    fontSize: 48,
    fontWeight: '200',
    color: '#333',
  },
  pendingIndicator: {
    fontSize: 12,
    color: '#ff9500',
    marginTop: 4,
  },
  confirmedValue: {
    fontSize: 12,
    color: '#999',
    marginTop: 4,
  },
  offlineToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  offlineLabel: {
    fontSize: 16,
    color: '#333',
  },
  errorContainer: {
    backgroundColor: '#fee',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    color: '#c00',
    flex: 1,
  },
  retryButton: {
    backgroundColor: '#c00',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 4,
    marginLeft: 12,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  conflictContainer: {
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  conflictText: {
    color: '#856404',
    marginBottom: 8,
  },
  dismissButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#856404',
    borderRadius: 4,
  },
  dismissButtonText: {
    color: '#fff',
    fontSize: 12,
  },
  debugButton: {
    marginTop: 16,
    paddingVertical: 10,
    backgroundColor: '#f0f0f0',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'dashed',
  },
  debugButtonText: {
    textAlign: 'center',
    color: '#666',
    fontSize: 14,
  },
  statusContainer: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  statusText: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
});
