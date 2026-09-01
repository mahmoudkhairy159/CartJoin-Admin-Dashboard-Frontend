/**
 * Global test setup.
 *
 * Pins the suite to UTC. `datetime-local` round-trips (flash sales, banners,
 * coupons) convert between local wall-clock and the ISO-8601 UTC the backend
 * stores, so any assertion on the wire value is offset-dependent. Without this
 * the same spec passes in CI (UTC) and fails on a developer machine in, say,
 * GMT+3 — a false failure that says nothing about the code.
 */
process.env['TZ'] = 'UTC';
