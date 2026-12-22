import type { TodoistApi } from "@doist/todoist-api-typescript";
import { type QueryClient, QueryObserver } from "@tanstack/query-core";
import { retrySettingsQuery } from "./retry-settings-query.ts";

const queryProjectListKey = () => ["projects"] as const;

export const queryProjectList = ({
	queryClient,
	todoistApi,
}: {
	queryClient: QueryClient;
	todoistApi: () => TodoistApi;
}) =>
	new QueryObserver(queryClient, {
		queryKey: queryProjectListKey(),
		queryFn: () => todoistApi().getProjects(),
		retry: retrySettingsQuery,
		select: ({ results }) => results.map(({ id, name }) => ({ id, name })),
	});
