import React from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThermostatControl } from '../components/ThermostatControl';
import { ScheduleSection } from '../components/ScheduleSection';

/**
 * OFFLINE-FIRST THERMOSTAT CONTROL
 *
 * Trade-offs & Design Decisions:
 *
 * 1. Optimistic UI with version-based reconciliation
 *    Immediate feedback, then reconcile. clientVersion prevents stale overwrites.
 *
 * 2. Command coalescing
 *    Only latest intent matters. Simplifies queue to 0-1 items.
 *
 * 3. Client intent wins conflict resolution
 *    If user has newer intent, resend. Otherwise accept server value.
 *
 * 4. 300ms debounce before send
 *    Allows rapid changes to coalesce into single request.
 */

export default function ThermostatScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <ThermostatControl />
        <ScheduleSection />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fafafa',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
});
