/**
 * Shared helper for mock service functions below. Simulates network
 * latency and occasional failure so the UI's loading/error states are
 * exercised for real, instead of always resolving instantly.
 */
export function mockRequest<T>(
  result: T,
  options: { delay?: number; failRate?: number; failMessage?: string } = {},
): Promise<T> {
  const { delay = 600, failRate = 0, failMessage = "Something went wrong. Please try again." } =
    options;
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (Math.random() < failRate) {
        reject(new Error(failMessage));
      } else {
        resolve(result);
      }
    }, delay);
  });
}
