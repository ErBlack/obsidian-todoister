import type {
	CustomFetch,
	CustomFetchResponse,
} from "@doist/todoist-api-typescript";
import { requestUrl } from "obsidian";

const READ_TIMEOUT_MS = 10_000;
const TIMEOUT_MESSAGE = "Todoist did not respond in time";

/**
 * The SDK rethrows request errors as its own class and keeps only the message,
 * so the message is the only way to recognize a timeout.
 */
export function isRequestTimeoutError(error: unknown): boolean {
	return error instanceof Error && error.message === TIMEOUT_MESSAGE;
}

/**
 * `requestUrl` has no timeout and can't be aborted, so stop waiting for it.
 *
 * The error must not be named "TimeoutError": the SDK would retry it on top of
 * the TanStack Query retries.
 */
async function withTimeout<T>(request: Promise<T>): Promise<T> {
	let timeoutId: number | undefined;

	const timeout = new Promise<never>((_, reject) => {
		timeoutId = window.setTimeout(
			() => reject(new Error(TIMEOUT_MESSAGE)),
			READ_TIMEOUT_MS,
		);
	});

	try {
		return await Promise.race([request, timeout]);
	} finally {
		window.clearTimeout(timeoutId);
	}
}

export const obsidianFetchAdapter: CustomFetch = async (
	url: string,
	options?: RequestInit & { timeout?: number },
): Promise<CustomFetchResponse> => {
	const method = options?.method || "GET";
	const request = requestUrl({
		url,
		method,
		headers: options?.headers as Record<string, string> | undefined,
		body: options?.body as string | ArrayBuffer | undefined,
		throw: false,
	});

	// A timed out write may still reach Todoist, and retrying it could create a
	// duplicate task, so only reads are limited.
	const response = await (method === "GET" ? withTimeout(request) : request);

	return {
		ok: response.status >= 200 && response.status < 300,
		status: response.status,
		statusText: "",
		headers: response.headers,
		text: () => Promise.resolve(response.text),
		json: () => {
			try {
				return Promise.resolve(response.json);
			} catch {
				return Promise.resolve({});
			}
		},
	};
};
