import { type QueryClient, QueryObserver } from "@tanstack/query-core";
import type { GetProjectsResponse, TodoistApi } from "@todoist/sdk";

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
		queryFn: async () => {
			const results: { id: string; name: string }[] = [];
			let cursor: string | null = null;

			do {
				const page: GetProjectsResponse = await todoistApi().getProjects({
					cursor,
					limit: 200,
				});

				results.push(...page.results.map(({ id, name }) => ({ id, name })));
				cursor = page.nextCursor;
			} while (cursor);

			return { results };
		},
		select: ({ results }) => results,
	});
