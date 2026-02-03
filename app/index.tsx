import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThermostatControl } from '../components/ThermostatControl';
import { ScheduleSection } from '../components/ScheduleSection';

/**
 * OFFLINE-FIRST THERMOSTAT CONTROL
 * ============================================================================
 *
 * TRADE-OFFS & DESIGN DECISIONS:
 *
 * 1. OPTIMISTIC UI WITH VERSION-BASED RECONCILIATION
 *    - Trade-off: Immediate feedback vs potential rollback on conflict
 *    - Decision: User experience wins - instant response, then reconcile
 *    - Why safe: clientVersion tracking ensures stale responses never corrupt state
 *
 * 2. COMMAND COALESCING (ONLY LATEST INTENT MATTERS)
 *    - Trade-off: We lose intermediate setpoint history
 *    - Decision: For thermostat, only final target matters; coalescing reduces network load
 *    - Why predictable: Queue always has 0-1 items; simpler state machine
 *
 * 3. CLIENT INTENT WINS CONFLICT RESOLUTION
 *    - Trade-off: Could theoretically fight with another device
 *    - Decision: If user makes new change, re-send; otherwise accept server
 *    - Why safe: Clear rule, no ambiguity, user always sees what's happening
 *
 * 4. DEBOUNCED QUEUE FLUSH (300ms)
 *    - Trade-off: Slight delay before network request
 *    - Decision: Allows rapid +/- presses to coalesce into single request
 *    - Why predictable: Consistent timing, easy to reason about
 *
 * ============================================================================
 */

export default function ThermostatScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        {/* Task 1: Thermostat Control */}
        <ThermostatControl />

        {/* Documentation */}
        <View style={styles.docSection}>
          <Text style={styles.docTitle}>How It Works</Text>
          <Text style={styles.docText}>
            {'\u2022'} Tap +/- to change target (optimistic update){'\n'}
            {'\u2022'} Toggle offline mode to queue commands{'\n'}
            {'\u2022'} &quot;Force Conflict&quot; simulates server disagreement{'\n'}
            {'\u2022'} Stale responses are ignored via version tracking
          </Text>
        </View>

        {/* Task 2: Schedule Section with Performance Demo */}
        <ScheduleSection />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  container: {
    flex: 1,
    padding: 16,
  },
  docSection: {
    backgroundColor: '#e8f4fd',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  docTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    color: '#0066cc',
  },
  docText: {
    fontSize: 14,
    color: '#333',
    lineHeight: 22,
  },
});
