/**
 * Mock Thermostat API
 *
 * Simulates a real-world backend with:
 * - Random latency (500-3000ms)
 * - Occasional failures (~20% chance)
 * - Out-of-order responses (requests stored and resolved in random order)
 *
 * The API accepts a clientVersion to handle version-based conflict resolution.
 */

type SetpointRequest = {
  target: number;
  clientVersion: number;
};

type SetpointResponse = {
  success: boolean;
  confirmedTarget: number;
  serverVersion: number;
  error?: string;
};

// Track pending requests to simulate out-of-order responses
let pendingRequests: Array<{
  request: SetpointRequest;
  resolve: (value: SetpointResponse) => void;
  reject: (error: Error) => void;
  scheduledTime: number;
}> = [];

let serverState = {
  currentTarget: 72,
  version: 0,
};

// Flag to force conflict for testing
let forceNextConflict = false;

export function setForceConflict(force: boolean): void {
  forceNextConflict = force;
}

export function getForceConflict(): boolean {
  return forceNextConflict;
}

// Process pending requests in random order to simulate out-of-order delivery
function processRequests(): void {
  const now = Date.now();
  const ready = pendingRequests.filter((r) => r.scheduledTime <= now);

  if (ready.length === 0) return;

  // Pick a random ready request to process (simulates out-of-order)
  const randomIndex = Math.floor(Math.random() * ready.length);
  const request = ready[randomIndex];

  // Remove from pending
  pendingRequests = pendingRequests.filter((r) => r !== request);

  // ~20% chance of failure
  const shouldFail = Math.random() < 0.2;

  if (shouldFail) {
    request.resolve({
      success: false,
      confirmedTarget: serverState.currentTarget,
      serverVersion: serverState.version,
      error: 'Network error: Connection timed out',
    });
    return;
  }

  // Check if we should force a conflict
  if (forceNextConflict) {
    forceNextConflict = false;
    // Server responds with a different target (simulating another device changed it)
    const conflictTarget = request.request.target + (Math.random() > 0.5 ? 2 : -2);
    serverState.version++;
    serverState.currentTarget = conflictTarget;

    request.resolve({
      success: true,
      confirmedTarget: conflictTarget,
      serverVersion: serverState.version,
    });
    return;
  }

  // Normal success case
  serverState.version++;
  serverState.currentTarget = request.request.target;

  request.resolve({
    success: true,
    confirmedTarget: serverState.currentTarget,
    serverVersion: serverState.version,
  });
}

// Processing loop - lazy initialized
let processingInterval: ReturnType<typeof setInterval> | null = null;

function ensureProcessingStarted(): void {
  if (processingInterval) return;
  processingInterval = setInterval(processRequests, 100);
}

/**
 * Main API function to set thermostat target
 */
export async function setThermostatTarget(
  request: SetpointRequest
): Promise<SetpointResponse> {
  // Lazy start the processing loop on first use
  ensureProcessingStarted();

  return new Promise((resolve, reject) => {
    // Random latency between 500ms and 3000ms
    const latency = 500 + Math.random() * 2500;
    const scheduledTime = Date.now() + latency;

    pendingRequests.push({
      request,
      resolve,
      reject,
      scheduledTime,
    });
  });
}

/**
 * Get current server state (for initial load)
 */
export async function getThermostatState(): Promise<{
  currentTarget: number;
  serverVersion: number;
}> {
  // Simulate network delay
  await new Promise((r) => setTimeout(r, 300 + Math.random() * 500));

  return {
    currentTarget: serverState.currentTarget,
    serverVersion: serverState.version,
  };
}

/**
 * Reset server state (for testing)
 */
export function resetServerState(): void {
  serverState = { currentTarget: 72, version: 0 };
  pendingRequests = [];
  forceNextConflict = false;
}
