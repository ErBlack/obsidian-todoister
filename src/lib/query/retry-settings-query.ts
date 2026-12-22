import { isRequestTimeoutError } from "../obsidian-fetch-adapter.ts";

/**
 * The settings tab waits for these queries, so a timeout is retried only once
 * to show the error soon. Other errors fail fast and keep the usual retries.
 */
export const retrySettingsQuery = (
	failureCount: number,
	error: Error,
): boolean => failureCount < (isRequestTimeoutError(error) ? 1 : 3);
