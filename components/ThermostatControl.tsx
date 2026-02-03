import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Switch,
} from 'react-native';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setDesiredSetpoint,
  setOfflineMode,
  sendSetpoint,
  fetchInitialState,
  markCommandInFlight,
  clearError,
  dismissConflict,
  triggerForceConflict,
} from '../store/thermostatSlice';

const MOCK_CURRENT_TEMPERATURE = 21;

// Fixed dimensions - layout never changes
const ROW_HEIGHT = 40;
const STATUS_SECTION_HEIGHT = 96; // 4 status lines × 24px
const ERROR_SECTION_HEIGHT = 24;
const ACTIONS_ROW_HEIGHT = 40;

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
    latestSentVersion,
  } = useAppSelector((state) => state.thermostat);

  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousOfflineRef = useRef(isOffline);

  useEffect(() => {
    dispatch(fetchInitialState());
  }, [dispatch]);

  useEffect(() => {
    if (previousOfflineRef.current && !isOffline) {
      flushQueue();
    }
    previousOfflineRef.current = isOffline;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOffline]);

  useEffect(() => {
    if (isOffline) return;

    const pendingCommand = pendingCommands.find((c) => c.status === 'pending');
    if (!pendingCommand) return;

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
    // Clear any error state
    dispatch(clearError());

    // If there's a conflict, dismiss it and re-queue the user's intent
    if (lastConflict && !lastConflict.resolved) {
      dispatch(dismissConflict());
      // Re-send the user's desired target
      dispatch(setDesiredSetpoint(desiredSetpoint));
    } else {
      // Just retry the failed command in the queue
      flushQueue();
    }
  };

  const handleForceConflict = () => {
    dispatch(triggerForceConflict());
    dispatch(setDesiredSetpoint(desiredSetpoint));
  };

  // Derive sync state
  const getSyncState = (): string => {
    if (isLoading) return 'Loading';
    const hasInFlight = pendingCommands.some((c) => c.status === 'in-flight');
    const hasFailed = pendingCommands.some((c) => c.status === 'failed');
    if (hasFailed) return 'Failed';
    if (hasInFlight) return 'Flushing';
    if (pendingCommands.length > 0) return 'Pending';
    return 'Idle';
  };

  // Derive error message
  const getErrorMessage = (): string => {
    if (error) return error;
    if (lastConflict && !lastConflict.resolved) {
      return `Requested ${lastConflict.requestedTarget}, server returned ${lastConflict.serverTarget}`;
    }
    return '';
  };

  const hasError = !!error || !!(lastConflict && !lastConflict.resolved);
  const valuesMatch = currentSetpoint === desiredSetpoint;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Thermostat</Text>

      {/* Current Temperature (sensor reading) */}
      <View style={styles.row}>
        <Text style={styles.label}>Current temperature</Text>
        <Text style={styles.value}>{MOCK_CURRENT_TEMPERATURE}</Text>
      </View>

      {/* Desired Target (user intent) */}
      <View style={styles.row}>
        <Text style={styles.label}>Desired target</Text>
        <View style={styles.stepperRow}>
          <TouchableOpacity
            style={styles.stepperButton}
            onPress={handleDecrement}
            activeOpacity={0.7}
          >
            <Text style={styles.stepperText}>–</Text>
          </TouchableOpacity>
          <Text style={styles.setpointValue}>{desiredSetpoint}</Text>
          <TouchableOpacity
            style={styles.stepperButton}
            onPress={handleIncrement}
            activeOpacity={0.7}
          >
            <Text style={styles.stepperText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Server Confirmed (authoritative) */}
      <View style={styles.row}>
        <Text style={styles.label}>Server confirmed</Text>
        <Text style={[styles.value, !valuesMatch && styles.valueMismatch]}>
          {currentSetpoint}
          {!valuesMatch && ' ≠'}
        </Text>
      </View>

      {/* System Status - Fixed height, always visible */}
      <View style={styles.statusSection}>
        <Text style={styles.statusSectionLabel}>System Status</Text>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Network</Text>
          <Text style={styles.statusValue}>{isOffline ? 'Offline' : 'Online'}</Text>
          <Switch
            value={isOffline}
            onValueChange={(value) => {
              dispatch(setOfflineMode(value));
            }}
            trackColor={{ false: '#d1d1d1', true: '#888' }}
            thumbColor="#fff"
            style={styles.switch}
          />
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Pending commands</Text>
          <Text style={styles.statusValue}>{pendingCommands.length}</Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Sync state</Text>
          <Text style={styles.statusValue}>{getSyncState()}</Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Client version</Text>
          <Text style={styles.statusValue}>
            {clientVersion} (last sent: {latestSentVersion})
          </Text>
        </View>
      </View>

      {/* Error Section - Fixed height, always reserved */}
      <View style={styles.errorSection}>
        <Text style={styles.errorLine}>
          <Text style={hasError ? styles.errorLabel : styles.errorLabelHidden}>
            Error:{' '}
          </Text>
          <Text style={styles.errorMessage}>
            {getErrorMessage()}
          </Text>
        </Text>
      </View>

      {/* Actions Row - Fixed layout */}
      <View style={styles.actionsRow}>
        {/* Primary action */}
        <TouchableOpacity
          onPress={handleRetry}
          disabled={!hasError}
          activeOpacity={0.7}
          style={[styles.primaryButton, !hasError && styles.buttonDisabled]}
        >
          <Text style={[styles.primaryButtonText, !hasError && styles.buttonTextDisabled]}>
            Retry
          </Text>
        </TouchableOpacity>

        {/* Debug action - visually de-emphasized */}
        <TouchableOpacity
          onPress={handleForceConflict}
          activeOpacity={0.7}
          style={styles.debugButton}
        >
          <Text style={styles.debugButtonText}>Force conflict</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#333',
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: ROW_HEIGHT,
  },
  label: {
    fontSize: 14,
    color: '#666',
  },
  value: {
    fontSize: 14,
    color: '#333',
    fontVariant: ['tabular-nums'],
  },
  valueMismatch: {
    color: '#996600',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperButton: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    borderRadius: 4,
  },
  stepperText: {
    fontSize: 18,
    color: '#333',
    lineHeight: 20,
  },
  setpointValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    minWidth: 48,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  // System Status Section - fixed height
  statusSection: {
    height: STATUS_SECTION_HEIGHT,
    marginTop: 16,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
  },
  statusSectionLabel: {
    fontSize: 11,
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 20,
  },
  statusLabel: {
    fontSize: 13,
    color: '#888',
    width: 130,
  },
  statusValue: {
    fontSize: 13,
    color: '#333',
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  switch: {
    transform: [{ scale: 0.75 }],
    marginLeft: 4,
  },
  // Error Section - fixed height, always reserved
  // No border - part of same logical block as System Status
  errorSection: {
    height: ERROR_SECTION_HEIGHT,
    justifyContent: 'center',
    marginTop: 8,
  },
  errorLine: {
    fontSize: 13,
  },
  errorLabel: {
    color: '#a04040',
  },
  errorLabelHidden: {
    opacity: 0,
  },
  errorMessage: {
    color: '#666',
  },
  // Actions Row - fixed height
  actionsRow: {
    flexDirection: 'row',
    height: ACTIONS_ROW_HEIGHT,
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  primaryButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#f0f0f0',
    borderRadius: 4,
  },
  primaryButtonText: {
    fontSize: 13,
    color: '#333',
    fontWeight: '500',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonTextDisabled: {
    color: '#999',
  },
  debugButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  debugButtonText: {
    fontSize: 12,
    color: '#999',
  },
});
