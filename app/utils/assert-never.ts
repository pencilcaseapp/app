/** The `default` of a switch that handles every case of a union. */
export function assertNever(value: never): never {
  throw new Error('Unhandled error case: ' + value);
}
