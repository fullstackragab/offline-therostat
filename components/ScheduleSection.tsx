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
 * Buggy mode (intentional): Inline functions cause all 24 rows to re-render
 * Fixed mode: React.memo + useCallback limits re-renders to changed row only
 *
 * Compare "Renders (last)" values after toggling a single row.
 */

// Fixed dimensions - layout never changes
const ROW_HEIGHT = 40;
const HEADER_HEIGHT = 28;
const STATS_HEIGHT = 44;

// Render tracking
const renderCountsRef: Record<number, { buggy: number; optimized: number }> = {};
let lastInteractionCountRef = { buggy: 0, optimized: 0 };

function incrementRenderCount(id: number, mode: 'buggy' | 'optimized'): number {
  if (!renderCountsRef[id]) {
    renderCountsRef[id] = { buggy: 0, optimized: 0 };
  }
  renderCountsRef[id][mode]++;
  return renderCountsRef[id][mode];
}

function resetRenderCounts(): void {
  Object.keys(renderCountsRef).forEach((key) => {
    renderCountsRef[Number(key)] = { buggy: 0, optimized: 0 };
  });
  lastInteractionCountRef = { buggy: 0, optimized: 0 };
}

function getTotalRenderCount(mode: 'buggy' | 'optimized'): number {
  return Object.values(renderCountsRef).reduce((sum, c) => sum + c[mode], 0);
}

function captureLastInteraction(mode: 'buggy' | 'optimized', before: number): void {
  const after = getTotalRenderCount(mode);
  lastInteractionCountRef[mode] = after - before;
}

// Format: "Hour 00", "Hour 01", etc.
function formatHour(hour: number): string {
  return `Hour ${hour.toString().padStart(2, '0')}`;
}

// Buggy version - intentionally unoptimized
function ScheduleRowBuggy({
  entry,
  onToggle,
}: {
  entry: ScheduleEntry;
  onToggle: (id: number) => void;
}) {
  const renderCount = useRef(0);
  renderCount.current = incrementRenderCount(entry.id, 'buggy');

  const opacity = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const handleToggle = () => {
    opacity.value = withTiming(0.5, { duration: 40 }, () => {
      opacity.value = withTiming(1, { duration: 40 });
    });
    onToggle(entry.id);
  };

  return (
    <Animated.View style={[styles.row, animatedStyle]}>
      <Text style={styles.hourLabel}>{formatHour(entry.hour)}</Text>
      <Text style={styles.renderCount}>{renderCount.current}</Text>
      <Switch
        value={entry.enabled}
        onValueChange={handleToggle}
        trackColor={{ false: '#d1d1d1', true: '#888' }}
        thumbColor="#fff"
        style={styles.toggle}
      />
    </Animated.View>
  );
}

// Fixed version - properly memoized
const ScheduleRowFixed = memo(
  function ScheduleRowFixed({
    entry,
    onToggle,
  }: {
    entry: ScheduleEntry;
    onToggle: (id: number) => void;
  }) {
    const renderCount = useRef(0);
    renderCount.current = incrementRenderCount(entry.id, 'optimized');

    const opacity = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

    const handleToggle = useCallback(() => {
      opacity.value = withTiming(0.5, { duration: 40 }, () => {
        opacity.value = withTiming(1, { duration: 40 });
      });
      onToggle(entry.id);
    }, [entry.id, onToggle, opacity]);

    return (
      <Animated.View style={[styles.row, animatedStyle]}>
        <Text style={styles.hourLabel}>{formatHour(entry.hour)}</Text>
        <Text style={styles.renderCount}>{renderCount.current}</Text>
        <Switch
          value={entry.enabled}
          onValueChange={handleToggle}
          trackColor={{ false: '#d1d1d1', true: '#888' }}
          thumbColor="#fff"
          style={styles.toggle}
        />
      </Animated.View>
    );
  },
  (prev, next) =>
    prev.entry.id === next.entry.id &&
    prev.entry.enabled === next.entry.enabled &&
    prev.onToggle === next.onToggle
);

export function ScheduleSection() {
  const dispatch = useAppDispatch();
  const entries = useAppSelector((state) => state.schedule.entries);
  const [isFixed, setIsFixed] = useState(true);
  const [, forceUpdate] = useState(0);

  const mode = isFixed ? 'optimized' : 'buggy';

  const handleToggleBuggy = (id: number) => {
    const before = getTotalRenderCount('buggy');
    dispatch(toggleEntry(id));
    setTimeout(() => {
      captureLastInteraction('buggy', before);
      forceUpdate((n) => n + 1);
    }, 60);
  };

  const handleToggleFixed = useCallback(
    (id: number) => {
      const before = getTotalRenderCount('optimized');
      dispatch(toggleEntry(id));
      setTimeout(() => {
        captureLastInteraction('optimized', before);
        forceUpdate((n) => n + 1);
      }, 60);
    },
    [dispatch]
  );

  const handleReset = () => {
    resetRenderCounts();
    forceUpdate((n) => n + 1);
  };

  const handleModeChange = (fixed: boolean) => {
    setIsFixed(fixed);
  };

  const renderBuggy = ({ item }: { item: ScheduleEntry }) => (
    <ScheduleRowBuggy entry={item} onToggle={(id) => handleToggleBuggy(id)} />
  );

  const renderFixed = useCallback(
    ({ item }: { item: ScheduleEntry }) => (
      <ScheduleRowFixed entry={item} onToggle={handleToggleFixed} />
    ),
    [handleToggleFixed]
  );

  const keyExtractor = useCallback((item: ScheduleEntry) => String(item.id), []);

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: ROW_HEIGHT,
      offset: ROW_HEIGHT * index,
      index,
    }),
    []
  );

  const totalRenders = getTotalRenderCount(mode);
  const lastRenders = lastInteractionCountRef[mode];

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Schedule</Text>

      {/* Stats row - fixed height */}
      <View style={styles.statsRow}>
        <View style={styles.statsLeft}>
          <Text style={styles.modeText}>
            Performance mode:{' '}
            <Text style={styles.modeValue}>
              {isFixed ? 'Fixed' : 'Buggy (intentional)'}
            </Text>
          </Text>
          <Text style={styles.countersText}>
            Total: {totalRenders}  ·  Renders (last): {lastRenders}
          </Text>
        </View>
        <View style={styles.statsRight}>
          <TouchableOpacity onPress={handleReset} style={styles.resetButton}>
            <Text style={styles.resetText}>Reset</Text>
          </TouchableOpacity>
          <Switch
            value={isFixed}
            onValueChange={handleModeChange}
            trackColor={{ false: '#d1d1d1', true: '#888' }}
            thumbColor="#fff"
            style={styles.modeSwitch}
          />
        </View>
      </View>

      {/* Header row - fixed height */}
      <View style={styles.headerRow}>
        <Text style={styles.headerLabel}>Hour</Text>
        <Text style={styles.headerLabelRight}>Renders</Text>
        <Text style={styles.headerLabelRight}>Enabled</Text>
      </View>

      {/* List - fixed row heights */}
      <FlatList
        data={entries}
        keyExtractor={keyExtractor}
        renderItem={isFixed ? renderFixed : renderBuggy}
        getItemLayout={getItemLayout}
        style={styles.list}
        removeClippedSubviews
        maxToRenderPerBatch={12}
        windowSize={5}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    flex: 1,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
    paddingTop: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#333',
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: STATS_HEIGHT,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
    paddingBottom: 8,
  },
  statsLeft: {},
  statsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeText: {
    fontSize: 13,
    color: '#666',
  },
  modeValue: {
    color: '#333',
    fontWeight: '500',
  },
  countersText: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  resetButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 3,
  },
  resetText: {
    fontSize: 11,
    color: '#666',
  },
  modeSwitch: {
    transform: [{ scale: 0.8 }],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: HEADER_HEIGHT,
    paddingTop: 8,
  },
  headerLabel: {
    fontSize: 11,
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    flex: 1,
  },
  headerLabelRight: {
    fontSize: 11,
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    width: 64,
    textAlign: 'right',
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  hourLabel: {
    fontSize: 13,
    color: '#333',
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  renderCount: {
    fontSize: 12,
    color: '#888',
    width: 48,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  toggle: {
    marginLeft: 12,
    transform: [{ scale: 0.8 }],
  },
});
