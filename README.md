# Offline-First Thermostat Control

A React Native (Expo) demonstration of offline-first state management with Redux, featuring optimistic updates, command coalescing, conflict resolution, and performance optimization.

## Quick Start

```bash
npm install
npx expo start
```

## Architecture

### Redux State Shape

```typescript
thermostat: {
  currentSetpoint: number     // Last confirmed server value
  desiredSetpoint: number     // User's optimistic value
  clientVersion: number       // Monotonic counter for ordering
  latestSentVersion: number   // Most recent version sent to server
  pendingCommands: []         // Queue (usually 0-1 items due to coalescing)
  isOffline: boolean
  error: string | null
  lastConflict: { ... } | null
}
```

### Queue/Coalescing Logic

1. User taps +/- -> immediate UI update (optimistic)
2. New command replaces any existing pending command (coalescing)
3. After 300ms debounce, command is sent to server
4. If offline, command stays queued until reconnect
5. On reconnect, only the latest intent is sent

### Conflict Resolution

**Rule: "Client Intent Wins, Server Version Gates"**

When server confirms a different value than requested:
1. If user has made newer changes since -> keep user's intent, resend
2. If no newer changes -> accept server value as authoritative

This handles another device changing the thermostat while preserving user intent.

### Out-of-Order Response Handling

Each request carries a `clientVersion`. Responses with `clientVersion < latestSentVersion` are discarded as stale.

## Trade-offs & Design Decisions

- **Optimistic UI with version-based reconciliation**: Immediate feedback vs potential rollback. User experience wins.

- **Command coalescing (only latest intent)**: Loses intermediate history but simplifies state machine and reduces network load.

- **Client intent wins resolution**: Could theoretically conflict-loop with another device, but rule is clear and deterministic.

- **300ms debounce before send**: Small latency cost but allows rapid +/- presses to coalesce.

## Performance Optimization (Task 2)

See `PERFORMANCE.txt` for full details.

**Bug**: Inline functions in FlatList caused all 24 rows to re-render on every toggle.

**Fix**: `React.memo()` + `useCallback()` for stable references.

**Proof**: Toggle between "Buggy" and "Optimized" modes and observe render counts.

## File Structure

```
store/
  mockApi.ts          # Simulated backend with latency/failures
  thermostatSlice.ts  # Main state logic with conflict handling
  scheduleSlice.ts    # Schedule state for performance demo
  hooks.ts            # Typed Redux hooks
  index.ts            # Store configuration

components/
  ThermostatControl.tsx  # Main thermostat UI
  ScheduleSection.tsx    # Performance demo with 24 rows

app/
  _layout.tsx         # Root layout with Redux Provider
  index.tsx           # Main screen
```

## Testing the Features

1. **Optimistic updates**: Tap +/- and see immediate change
2. **Offline mode**: Toggle offline, make changes, toggle back online
3. **Conflict**: Press "Force Conflict" then change setpoint
4. **Retry on failure**: ~20% of requests fail randomly
5. **Performance**: Toggle Buggy/Optimized and compare render counts
