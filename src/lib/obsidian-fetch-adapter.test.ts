import { TodoistApi } from "@doist/todoist-api-typescript";
import { requestUrl } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	isRequestTimeoutError,
	obsidianFetchAdapter,
} from "./obsidian-fetch-adapter.ts";

vi.mock("obsidian", () => ({ requestUrl: vi.fn() }));

const requestUrlMock = vi.mocked(requestUrl);
const url = "https://api.todoist.com/api/v1/user";

function neverSettle() {
	requestUrlMock.mockReturnValue(
		new Promise(() => {}) as ReturnType<typeof requestUrl>,
	);
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal("window", { setTimeout, clearTimeout });
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	requestUrlMock.mockReset();
});

describe("obsidianFetchAdapter", () => {
	it("rejects a read that never settles", async () => {
		neverSettle();
		const onError = vi.fn();
		void obsidianFetchAdapter(url).catch(onError);

		await vi.advanceTimersByTimeAsync(9_999);
		expect(onError).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(1);
		expect(onError).toHaveBeenCalledOnce();
		expect(isRequestTimeoutError(onError.mock.calls[0][0])).toBe(true);
	});

	it("does not time out writes", async () => {
		neverSettle();
		const onSettled = vi.fn();
		void obsidianFetchAdapter(url, { method: "POST" }).then(
			onSettled,
			onSettled,
		);

		await vi.advanceTimersByTimeAsync(600_000);
		expect(onSettled).not.toHaveBeenCalled();
	});

	it("returns the response and clears the timer", async () => {
		requestUrlMock.mockReturnValue(
			Promise.resolve({
				status: 200,
				headers: {},
				text: "{}",
				json: {},
			}) as unknown as ReturnType<typeof requestUrl>,
		);

		const response = await obsidianFetchAdapter(url);

		expect(response.ok).toBe(true);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("is recognized after the SDK wraps it, without SDK retries", async () => {
		neverSettle();
		const onError = vi.fn();
		const api = new TodoistApi("token", { customFetch: obsidianFetchAdapter });
		void api.getUser().catch(onError);

		await vi.advanceTimersByTimeAsync(10_000);

		expect(onError).toHaveBeenCalledOnce();
		expect(isRequestTimeoutError(onError.mock.calls[0][0])).toBe(true);
		expect(requestUrlMock).toHaveBeenCalledOnce();
	});
});
