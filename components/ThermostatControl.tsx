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
  triggerForceConflict,
  dismissConflict,
} from '../store/thermostatSlice';

const MOCK_CURRENT_TEMPERATURE = 70;

// Fixed heights for layout stability
const STATUS_LINE_HEIGHT = 18;
const STATUS_AREA_HEIGHT = STATUS_LINE_HEIGHT * 3; // Room for 3 lines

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
    if (!error) return;
    dispatch(clearError());
    flushQueue();
  };

  const handleForceConflict = () => {
    dispatch(triggerForceConflict());
    dispatch(setDesiredSetpoint(desiredSetpoint));
  };

  const handleDismissConflict = () => {
    if (!lastConflict || lastConflict.resolved) return;
    dispatch(dismissConflict());
  };

  const hasPending = pendingCommands.length > 0;
  const isSyncing = pendingCommands.some((c) => c.status === 'in-flight');
  const hasError = !!error;
  const hasConflict = lastConflict && !lastConflict.resolved;

  // Derive status text - always render something to maintain height
  const getSyncStatus = (): string => {
    if (isLoading) return 'Loading...';
    if (isSyncing) return 'Syncing...';
    if (hasPending) return 'Pending';
    if (currentSetpoint !== desiredSetpoint) return `Server: ${currentSetpoint}°F`;
    return ''; // Empty but space reserved
  };

  const getOfflineStatus = (): string => {
    return isOffline ? 'Offline · commands queued' : '';
  };

  const getErrorStatus = (): string => {
    if (hasError) return error;
    if (hasConflict) {
      return `Conflict: requested ${lastConflict.requestedTarget}°F, server has ${lastConflict.serverTarget}°F`;
    }
    return '';
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Thermostat</Text>

      {/* Current Temperature - fixed layout */}
      <View style={styles.row}>
        <Text style={styles.label}>Current</Text>
        <Text style={styles.value}>{MOCK_CURRENT_TEMPERATURE}°F</Text>
      </View>

      {/* Target Setpoint - fixed layout */}
      <View style={styles.row}>
        <Text style={styles.label}>Target</Text>
        <View style={styles.stepperRow}>
          <TouchableOpacity
            style={styles.stepperButton}
            onPress={handleDecrement}
            activeOpacity={0.6}
          >
            <Text style={styles.stepperText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.setpointValue}>{desiredSetpoint}°F</Text>
          <TouchableOpacity
            style={styles.stepperButton}
            onPress={handleIncrement}
            activeOpacity={0.6}
          >
            <Text style={styles.stepperText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Offline Toggle - fixed layout */}
      <View style={styles.row}>
        <Text style={styles.label}>Offline mode</Text>
        <Switch
          value={isOffline}
          onValueChange={(value) => {
            dispatch(setOfflineMode(value));
          }}
          trackColor={{ false: '#d1d1d1', true: '#a0a0a0' }}
          thumbColor="#fff"
        />
      </View>

      {/*
        STATUS AREA - Fixed height container
        Always rendered, content changes but layout stays stable
      */}
      <View style={styles.statusArea}>
        {/* Line 1: Sync status */}
        <Text style={styles.statusLine}>{getSyncStatus()}</Text>

        {/* Line 2: Offline status */}
        <Text style={styles.statusLine}>{getOfflineStatus()}</Text>

        {/* Line 3: Error/Conflict status */}
        <Text
          style={[
            styles.statusLine,
            hasError && styles.errorText,
          ]}
          numberOfLines={1}
        >
          {getErrorStatus()}
        </Text>
      </View>

      {/*
        ACTION BUTTONS - Fixed layout, visibility controlled by opacity
        Buttons always exist in layout, just invisible when not applicable
      */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          onPress={handleRetry}
          activeOpacity={0.6}
          disabled={!hasError}
          style={[styles.actionButton, { opacity: hasError ? 1 : 0 }]}
        >
          <Text style={styles.actionText}>Retry</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleDismissConflict}
          activeOpacity={0.6}
          disabled={!hasConflict}
          style={[styles.actionButton, { opacity: hasConflict ? 1 : 0 }]}
        >
          <Text style={styles.actionText}>Dismiss conflict</Text>
        </TouchableOpacity>
      </View>

      {/* Debug section - always visible, fixed layout */}
      <View style={styles.debugSection}>
        <TouchableOpacity
          onPress={handleForceConflict}
          activeOpacity={0.6}
        >
          <Text style={styles.debugText}>Force Conflict</Text>
        </TouchableOpacity>
        <Text style={styles.metaText}>
          v{clientVersion} · {pendingCommands.length} pending
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: '#1a1a1a',
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 48,
  },
  label: {
    fontSize: 15,
    color: '#666',
  },
  value: {
    fontSize: 15,
    color: '#1a1a1a',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperText: {
    fontSize: 20,
    color: '#333',
  },
  setpointValue: {
    fontSize: 17,
    fontWeight: '500',
    color: '#1a1a1a',
    minWidth: 64,
    textAlign: 'center',
  },
  // Fixed-height status area - always present
  statusArea: {
    height: STATUS_AREA_HEIGHT,
    marginTop: 8,
    justifyContent: 'flex-start',
  },
  statusLine: {
    height: STATUS_LINE_HEIGHT,
    fontSize: 13,
    color: '#888',
    lineHeight: STATUS_LINE_HEIGHT,
  },
  errorText: {
    color: '#a04040',
  },
  // Fixed-height action row - buttons always in layout
  actionRow: {
    flexDirection: 'row',
    height: 32,
    alignItems: 'center',
    gap: 24,
  },
  actionButton: {
    // Always in layout, opacity controls visibility
  },
  actionText: {
    fontSize: 13,
    color: '#4a4a4a',
    textDecorationLine: 'underline',
  },
  debugSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 32,
  },
  debugText: {
    fontSize: 13,
    color: '#666',
    textDecorationLine: 'underline',
  },
  metaText: {
    fontSize: 12,
    color: '#aaa',
  },
});
