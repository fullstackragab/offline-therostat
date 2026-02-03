import React, { memo, useCallback, useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Switch,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { toggleEntry, ScheduleEntry } from '../store/scheduleSlice';

/**
 * PERFORMANCE BUG DEMONSTRATION
 * ============================================================================
 *
 * PROBLEM: The "buggy" version has these issues:
 * 1. Inline function for onToggle prop - creates new function reference every render
 * 2. No memoization of list items - every item re-renders when any state changes
 * 3. No useCallback for handlers - parent re-renders cause child re-renders
 *
 * WHAT HAPPENS:
 * - When toggling ONE row, ALL 24 rows re-render
 * - Each re-render triggers the animation setup
 * - FlatList optimization is bypassed because item props change every render
 *
 * THE FIX:
 * 1. Memoize ScheduleRow with React.memo()
 * 2. Use useCallback for toggle handler
 * 3. Pass stable function references to children
 *
 * PROOF:
 * - Render counts are tracked via refs and displayed
 * - Toggle showOptimized to compare behavior
 * - With bug: 24 renders per toggle action
 * - With fix: 1 render per toggle action
 * ============================================================================
 */

// Global render count storage (avoids Redux state updates causing re-renders)
const renderCountsRef: Record<string, { buggy: number; optimized: number }> = {};

function getRenderCount(id: number, mode: 'buggy' | 'optimized'): number {
  if (!renderCountsRef[id]) {
    renderCountsRef[id] = { buggy: 0, optimized: 0 };
  }
  return renderCountsRef[id][mode];
}

function incrementRenderCount(id: number, mode: 'buggy' | 'optimized'): number {
  if (!renderCountsRef[id]) {
    renderCountsRef[id] = { buggy: 0, optimized: 0 };
  }
  renderCountsRef[id][mode]++;
  return renderCountsRef[id][mode];
}

function resetAllRenderCounts(): void {
  Object.keys(renderCountsRef).forEach((key) => {
    renderCountsRef[key] = { buggy: 0, optimized: 0 };
  });
}

function getTotalRenderCount(mode: 'buggy' | 'optimized'): number {
  return Object.values(renderCountsRef).reduce((sum, counts) => sum + counts[mode], 0);
}

// ============================================================================
// BUGGY VERSION - DO NOT USE IN PRODUCTION
// ============================================================================
function ScheduleRowBuggy({
  entry,
  onToggle,
}: {
  entry: ScheduleEntry;
  onToggle: (id: number) => void;
}) {
  // Track renders using ref (increment on every render)
  const renderCount = useRef(getRenderCount(entry.id, 'buggy'));
  renderCount.current = incrementRenderCount(entry.id, 'buggy');

  // Animation for toggle
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleToggle = () => {
    scale.value = withSpring(1.1, { damping: 10 }, () => {
      scale.value = withSpring(1);
    });
    onToggle(entry.id);
  };

  return (
    <Animated.View style={[styles.row, animatedStyle]}>
      <View style={styles.rowContent}>
        <Text style={styles.rowLabel}>{entry.label}</Text>
        <Text style={styles.renderCount}>renders: {renderCount.current}</Text>
      </View>
      <Switch
        value={entry.enabled}
        onValueChange={handleToggle}
        trackColor={{ false: '#ccc', true: '#4cd964' }}
      />
    </Animated.View>
  );
}

// ============================================================================
// FIXED VERSION - PROPERLY OPTIMIZED
// ============================================================================
const ScheduleRowOptimized = memo(
  function ScheduleRowOptimized({
    entry,
    onToggle,
  }: {
    entry: ScheduleEntry;
    onToggle: (id: number) => void;
  }) {
    // Track renders using ref
    const renderCount = useRef(getRenderCount(entry.id, 'optimized'));
    renderCount.current = incrementRenderCount(entry.id, 'optimized');

    // Animation for toggle
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    const handleToggle = useCallback(() => {
      scale.value = withSpring(1.1, { damping: 10 }, () => {
        scale.value = withSpring(1);
      });
      onToggle(entry.id);
    }, [entry.id, onToggle, scale]);

    return (
      <Animated.View style={[styles.row, animatedStyle]}>
        <View style={styles.rowContent}>
          <Text style={styles.rowLabel}>{entry.label}</Text>
          <Text style={styles.renderCount}>renders: {renderCount.current}</Text>
        </View>
        <Switch
          value={entry.enabled}
          onValueChange={handleToggle}
          trackColor={{ false: '#ccc', true: '#4cd964' }}
        />
      </Animated.View>
    );
  },
  (prevProps, nextProps) => {
    // Custom comparison - only re-render if entry data changes
    return (
      prevProps.entry.id === nextProps.entry.id &&
      prevProps.entry.enabled === nextProps.entry.enabled &&
      prevProps.onToggle === nextProps.onToggle
    );
  }
);

// ============================================================================
// MAIN COMPONENT
// ============================================================================
export function ScheduleSection() {
  const dispatch = useAppDispatch();
  const entries = useAppSelector((state) => state.schedule.entries);

  // Toggle between buggy and optimized versions
  const [showOptimized, setShowOptimized] = useState(true);

  // Force re-render to update displayed counts
  const [, forceUpdate] = useState(0);

  // BUGGY: This creates a new function on every render
  // Every child receives a new `onToggle` prop reference
  const handleToggleBuggy = (id: number) => {
    dispatch(toggleEntry(id));
    // Force update to show new render counts
    setTimeout(() => forceUpdate((n) => n + 1), 50);
  };

  // FIXED: Stable function reference via useCallback
  const handleToggleOptimized = useCallback(
    (id: number) => {
      dispatch(toggleEntry(id));
      // Force update to show new render counts
      setTimeout(() => forceUpdate((n) => n + 1), 50);
    },
    [dispatch]
  );

  const handleResetCounts = () => {
    resetAllRenderCounts();
    forceUpdate((n) => n + 1);
  };

  const renderItemBuggy = ({ item }: { item: ScheduleEntry }) => (
    // BUG: Inline arrow function creates new reference every render
    <ScheduleRowBuggy
      entry={item}
      onToggle={(id) => handleToggleBuggy(id)} // Inline function - BAD!
    />
  );

  const renderItemOptimized = useCallback(
    ({ item }: { item: ScheduleEntry }) => (
      <ScheduleRowOptimized
        entry={item}
        onToggle={handleToggleOptimized} // Stable reference - GOOD!
      />
    ),
    [handleToggleOptimized]
  );

  const keyExtractor = useCallback(
    (item: ScheduleEntry) => item.id.toString(),
    []
  );

  const currentMode = showOptimized ? 'optimized' : 'buggy';
  const totalRenders = getTotalRenderCount(currentMode);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Schedule</Text>
        <View style={styles.toggleContainer}>
          <Text style={styles.toggleLabel}>
            {showOptimized ? 'Optimized' : 'Buggy'}
          </Text>
          <Switch
            value={showOptimized}
            onValueChange={setShowOptimized}
            trackColor={{ false: '#ff3b30', true: '#4cd964' }}
          />
        </View>
      </View>

      <View style={styles.statsContainer}>
        <Text style={styles.statsText}>
          Total Renders ({currentMode}): {totalRenders}
        </Text>
        <TouchableOpacity style={styles.resetButton} onPress={handleResetCounts}>
          <Text style={styles.resetButtonText}>Reset Counts</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.hint}>
        {showOptimized
          ? '✓ Optimized: Only toggled row re-renders'
          : '⚠ Buggy: ALL 24 rows re-render on each toggle'}
      </Text>

      <FlatList
        data={entries}
        keyExtractor={keyExtractor}
        renderItem={showOptimized ? renderItemOptimized : renderItemBuggy}
        style={styles.list}
        // These optimizations only work with proper memoization
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
  },
  toggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleLabel: {
    marginRight: 8,
    fontSize: 14,
    color: '#666',
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    marginBottom: 8,
  },
  statsText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  resetButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#007AFF',
    borderRadius: 4,
  },
  resetButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    color: '#666',
    marginBottom: 12,
    fontStyle: 'italic',
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
  },
  rowContent: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 16,
    color: '#333',
  },
  renderCount: {
    fontSize: 11,
    color: '#999',
    marginTop: 2,
  },
});
