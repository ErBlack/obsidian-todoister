import type { CustomFetch, CustomFetchResponse } from "@todoist/sdk";
import { requestUrl } from "obsidian";

export const obsidianFetchAdapter: CustomFetch = async (
	url: string,
	options?: RequestInit & { timeout?: number },
): Promise<CustomFetchResponse> => {
	const signal = options?.signal;
	const aborted = new Promise<never>((_, reject) => {
		signal?.addEventListener("abort", () => reject(signal.reason as Error));
	});

	const response = await Promise.race([
		requestUrl({
			url,
			method: options?.method || "GET",
			headers: options?.headers as Record<string, string> | undefined,
			body: options?.body as string | ArrayBuffer | undefined,
			throw: false,
		}),
		aborted,
	]);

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
