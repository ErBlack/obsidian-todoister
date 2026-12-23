import { type QueryClient, QueryObserver } from "@tanstack/query-core";
import type { CurrentUser, TodoistApi } from "@todoist/sdk";

const queryUserInfoKey = () => ["user"] as const;

export const queryUserInfo = ({
	queryClient,
	todoistApi,
}: {
	queryClient: QueryClient;
	todoistApi: () => TodoistApi;
}) =>
	new QueryObserver<CurrentUser>(queryClient, {
		queryKey: queryUserInfoKey(),
		queryFn: () => todoistApi().getUser(),
	});
