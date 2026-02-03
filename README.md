# Offline-First Thermostat Control

A technical demo of offline-first state management with Redux.

## Run

```bash
npm install
npx expo start
```

## Architecture

### State Shape

```typescript
thermostat: {
  currentSetpoint: number     // Server-confirmed value
  desiredSetpoint: number     // User intent (optimistic)
  clientVersion: number       // Monotonic counter
  latestSentVersion: number   // Most recent sent
  pendingCommands: []         // Queue (0-1 items after coalescing)
  isOffline: boolean
  error: string | null
}
```

### Queue Logic

1. User changes setpoint → immediate UI update
2. New command replaces existing pending command (coalescing)
3. After 300ms debounce, send to server
4. If offline, queue until reconnect
5. On reconnect, send only latest intent

### Conflict Resolution

**Rule: Client Intent Wins, Server Version Gates**

When server confirms different value than requested:
- If user has newer changes → keep intent, will resend
- If no newer changes → accept server value

### Out-of-Order Handling

Responses with `clientVersion < latestSentVersion` are discarded.

## Trade-offs

- **Optimistic UI**: Immediate feedback vs potential rollback
- **Coalescing**: Loses history but simplifies state
- **Client wins**: Could conflict-loop but rule is deterministic
- **300ms debounce**: Small latency, enables coalescing

## Performance Demo

Schedule section demonstrates render optimization:

- **Buggy**: Inline functions cause all 24 rows to re-render
- **Optimized**: React.memo + useCallback = 1 re-render per toggle

Toggle between modes and observe render counts.

## Files

```
store/
  mockApi.ts          - Simulated backend
  thermostatSlice.ts  - State + conflict handling
  scheduleSlice.ts    - Schedule state
  hooks.ts            - Typed hooks
  index.ts            - Store config

components/
  ThermostatControl.tsx
  ScheduleSection.tsx

app/
  _layout.tsx
  index.tsx
```
