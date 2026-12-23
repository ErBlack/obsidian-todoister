import type { QueryObserverResult } from "@tanstack/query-core";
import {
	type CurrentUser,
	getAuthStateParameter,
	TodoistRequestError,
} from "@todoist/sdk";
import {
	type App,
	Notice,
	PluginSettingTab,
	requireApiVersion,
	Setting,
} from "obsidian";
import type TodoisterPlugin from "../../main.ts";
import {
	generateAuthUrl,
	getAccessToken,
	revokeAccessToken,
} from "../oauth.ts";

interface SettingRow {
	name: string;
	desc: string;
	render: (setting: Setting) => VoidFunction | undefined;
}

export class TodoisterSettingTab extends PluginSettingTab {
	plugin: TodoisterPlugin;
	#cleanups: VoidFunction[] = [];

	constructor(app: App, plugin: TodoisterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingRow[] {
		if (!this.plugin.oauthAccessToken) {
			return [
				{
					name: "Todoist account",
					desc: "Connect your Todoist account to sync todos",
					render: this.#renderConnect,
				},
			];
		}

		return [
			{
				name: "Connected account",
				desc: "Loading...",
				render: this.#renderAccount,
			},
			{
				name: "Project",
				desc: "Select the Todoist project where tasks will be created",
				render: this.#renderProject,
			},
		];
	}

	display() {
		this.#cleanup();
		this.containerEl.empty();

		for (const { name, desc, render } of this.getSettingDefinitions()) {
			const cleanup = render(
				new Setting(this.containerEl).setName(name).setDesc(desc),
			);

			if (cleanup) {
				this.#cleanups.push(cleanup);
			}
		}
	}

	hide() {
		this.#cleanup();
	}

	#cleanup() {
		for (const cleanup of this.#cleanups.splice(0)) {
			cleanup();
		}
	}

	#refresh() {
		if (requireApiVersion("1.13.0")) {
			this.update();
		} else {
			this.display();
		}
	}

	#renderAccount = (setting: Setting) => {
		const observer = this.plugin.userInfoObserver;
		const showAccount = ({
			status,
			data,
			error,
		}: QueryObserverResult<CurrentUser>) => {
			if (status === "success") {
				setting.setDesc(`${data.fullName} (${data.email})`);
			} else if (status === "error") {
				setting.setDesc(`Failed to load account: ${error.message}`);
			}
		};

		const unsubscribe = observer.subscribe((result) => {
			showAccount(result);

			if (
				result.error instanceof TodoistRequestError &&
				result.error.isAuthenticationError()
			) {
				this.plugin.oauthAccessToken = undefined;
			}
		});

		showAccount(observer.getCurrentResult());

		setting.addButton((button) =>
			button.setButtonText("Disconnect").onClick(async () => {
				const token = this.plugin.oauthAccessToken;

				if (token) {
					await revokeAccessToken(token);
				}

				this.plugin.resetAccount();

				this.#refresh();
			}),
		);

		return unsubscribe;
	};

	#renderProject = (setting: Setting) => {
		let unsubscribe: VoidFunction | undefined;

		setting.addDropdown((dropdown) => {
			dropdown.onChange((value) => {
				this.plugin.todoistProjectId = value;
			});

			const observer = this.plugin.projectListObserver;
			const showProjects = ({
				status,
				data,
			}: QueryObserverResult<{ id: string; name: string }[]>) => {
				if (status === "pending") {
					dropdown.selectEl.empty();
					dropdown.addOption("", "Loading projects...");
					dropdown.setDisabled(true);
				} else if (status === "success") {
					dropdown.selectEl.empty();
					dropdown.addOption("", "–");

					for (const { name, id } of data) {
						dropdown.addOption(id, name);
					}

					dropdown.setValue(this.plugin.todoistProjectId);
					dropdown.setDisabled(false);
				} else if (status === "error") {
					dropdown.selectEl.empty();
					dropdown.addOption("", "Error loading projects");
					dropdown.setDisabled(true);
				}
			};

			unsubscribe = observer.subscribe(showProjects);

			showProjects(observer.getCurrentResult());
		});

		return unsubscribe;
	};

	#renderConnect = (setting: Setting) => {
		setting.addButton((button) =>
			button.setButtonText("Connect").setCta().onClick(this.#handleConnect),
		);

		return undefined;
	};

	#handleConnect = async () => {
		try {
			const state = getAuthStateParameter();

			this.plugin.oauthState = state;

			const timeoutId = window.setTimeout(() => {
				this.plugin.oauthCallbackRejector?.(
					new Error("OAuth timeout - no response received"),
				);
			}, 30000);

			const code = await new Promise<string>((resolve, reject) => {
				this.plugin.oauthCallbackResolver = (code: string) => {
					window.clearTimeout(timeoutId);
					resolve(code);
				};
				this.plugin.oauthCallbackRejector = (error: Error) => {
					window.clearTimeout(timeoutId);
					reject(error);
				};

				activeWindow.open(generateAuthUrl(state));
			});

			const { accessToken } = await getAccessToken(code);

			this.plugin.oauthAccessToken = accessToken;

			this.#refresh();

			new Notice("Successfully connected to Todoist!");
		} catch (error) {
			new Notice(
				`Failed to connect to Todoist: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	};
}
