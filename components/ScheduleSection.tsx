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
  withTiming,
} from 'react-native-reanimated';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { toggleEntry, ScheduleEntry } from '../store/scheduleSlice';

/**
 * PERFORMANCE BUG DEMONSTRATION
 *
 * Buggy: Inline functions + no memoization = all 24 rows re-render
 * Fixed: React.memo + useCallback = only changed row re-renders
 */

// Fixed dimensions for layout stability
const ROW_HEIGHT = 44;
const HEADER_HEIGHT = 24;
const CONTROL_HEIGHT = 48;
const HINT_HEIGHT = 20;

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

// Buggy version - no memoization
function ScheduleRowBuggy({
  entry,
  onToggle,
}: {
  entry: ScheduleEntry;
  onToggle: (id: number) => void;
}) {
  const renderCount = useRef(getRenderCount(entry.id, 'buggy'));
  renderCount.current = incrementRenderCount(entry.id, 'buggy');

  // Animation: opacity only (no layout changes)
  const opacity = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const handleToggle = () => {
    opacity.value = withTiming(0.5, { duration: 60 }, () => {
      opacity.value = withTiming(1, { duration: 60 });
    });
    onToggle(entry.id);
  };

  return (
    <Animated.View style={[styles.scheduleRow, animatedStyle]}>
      <Text style={styles.scheduleLabel}>{entry.label}</Text>
      <Text style={styles.renderCountText}>{renderCount.current}</Text>
      <Switch
        value={entry.enabled}
        onValueChange={handleToggle}
        trackColor={{ false: '#d1d1d1', true: '#a0a0a0' }}
        thumbColor="#fff"
      />
    </Animated.View>
  );
}

// Optimized version - with memoization
const ScheduleRowOptimized = memo(
  function ScheduleRowOptimized({
    entry,
    onToggle,
  }: {
    entry: ScheduleEntry;
    onToggle: (id: number) => void;
  }) {
    const renderCount = useRef(getRenderCount(entry.id, 'optimized'));
    renderCount.current = incrementRenderCount(entry.id, 'optimized');

    const opacity = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
      opacity: opacity.value,
    }));

    const handleToggle = useCallback(() => {
      opacity.value = withTiming(0.5, { duration: 60 }, () => {
        opacity.value = withTiming(1, { duration: 60 });
      });
      onToggle(entry.id);
    }, [entry.id, onToggle, opacity]);

    return (
      <Animated.View style={[styles.scheduleRow, animatedStyle]}>
        <Text style={styles.scheduleLabel}>{entry.label}</Text>
        <Text style={styles.renderCountText}>{renderCount.current}</Text>
        <Switch
          value={entry.enabled}
          onValueChange={handleToggle}
          trackColor={{ false: '#d1d1d1', true: '#a0a0a0' }}
          thumbColor="#fff"
        />
      </Animated.View>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.entry.id === nextProps.entry.id &&
      prevProps.entry.enabled === nextProps.entry.enabled &&
      prevProps.onToggle === nextProps.onToggle
    );
  }
);

export function ScheduleSection() {
  const dispatch = useAppDispatch();
  const entries = useAppSelector((state) => state.schedule.entries);
  const [showOptimized, setShowOptimized] = useState(true);
  const [, forceUpdate] = useState(0);

  const handleToggleBuggy = (id: number) => {
    dispatch(toggleEntry(id));
    setTimeout(() => forceUpdate((n) => n + 1), 50);
  };

  const handleToggleOptimized = useCallback(
    (id: number) => {
      dispatch(toggleEntry(id));
      setTimeout(() => forceUpdate((n) => n + 1), 50);
    },
    [dispatch]
  );

  const handleResetCounts = () => {
    resetAllRenderCounts();
    forceUpdate((n) => n + 1);
  };

  const renderItemBuggy = ({ item }: { item: ScheduleEntry }) => (
    <ScheduleRowBuggy
      entry={item}
      onToggle={(id) => handleToggleBuggy(id)}
    />
  );

  const renderItemOptimized = useCallback(
    ({ item }: { item: ScheduleEntry }) => (
      <ScheduleRowOptimized
        entry={item}
        onToggle={handleToggleOptimized}
      />
    ),
    [handleToggleOptimized]
  );

  const keyExtractor = useCallback(
    (item: ScheduleEntry) => item.id.toString(),
    []
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: ROW_HEIGHT,
      offset: ROW_HEIGHT * index,
      index,
    }),
    []
  );

  const currentMode = showOptimized ? 'optimized' : 'buggy';
  const totalRenders = getTotalRenderCount(currentMode);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Schedule</Text>

      {/* Control row - fixed height */}
      <View style={styles.controlRow}>
        <View style={styles.controlLeft}>
          <Text style={styles.label}>
            {showOptimized ? 'Optimized' : 'Buggy'} mode
          </Text>
          <Text style={styles.metaText}>
            Renders: {totalRenders}
          </Text>
        </View>
        <View style={styles.controlRight}>
          <TouchableOpacity
            onPress={handleResetCounts}
            activeOpacity={0.6}
            style={styles.resetButton}
          >
            <Text style={styles.actionText}>Reset</Text>
          </TouchableOpacity>
          <Switch
            value={showOptimized}
            onValueChange={setShowOptimized}
            trackColor={{ false: '#d1d1d1', true: '#a0a0a0' }}
            thumbColor="#fff"
          />
        </View>
      </View>

      {/* Hint text - fixed height */}
      <View style={styles.hintRow}>
        <Text style={styles.hintText}>
          {showOptimized
            ? 'Only toggled row re-renders'
            : 'All 24 rows re-render on toggle'}
        </Text>
      </View>

      {/* Column headers - fixed height */}
      <View style={styles.listHeader}>
        <Text style={styles.columnLabel}>Time</Text>
        <Text style={styles.columnLabel}>Renders</Text>
        <View style={styles.switchPlaceholder} />
      </View>

      {/* List with fixed row heights */}
      <FlatList
        data={entries}
        keyExtractor={keyExtractor}
        renderItem={showOptimized ? renderItemOptimized : renderItemBuggy}
        getItemLayout={getItemLayout}
        style={styles.list}
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        windowSize={5}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: '#1a1a1a',
    height: 24,
    marginBottom: 12,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: CONTROL_HEIGHT,
  },
  controlLeft: {
    justifyContent: 'center',
  },
  controlRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  label: {
    fontSize: 15,
    color: '#666',
  },
  metaText: {
    fontSize: 12,
    color: '#aaa',
    marginTop: 2,
  },
  resetButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  actionText: {
    fontSize: 13,
    color: '#4a4a4a',
    textDecorationLine: 'underline',
  },
  hintRow: {
    height: HINT_HEIGHT,
    justifyContent: 'center',
    marginBottom: 8,
  },
  hintText: {
    fontSize: 13,
    color: '#888',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    height: HEADER_HEIGHT,
    paddingRight: 8,
  },
  columnLabel: {
    fontSize: 12,
    color: '#aaa',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    flex: 1,
  },
  switchPlaceholder: {
    width: 51, // Standard Switch width
  },
  list: {
    flex: 1,
  },
  // Fixed height row - never changes
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e8e8e8',
  },
  scheduleLabel: {
    fontSize: 15,
    color: '#333',
    flex: 1,
  },
  renderCountText: {
    fontSize: 13,
    color: '#aaa',
    width: 40,
    textAlign: 'right',
    marginRight: 16,
  },
});
