<script lang="ts">
	import { enhance } from "$app/forms";
	import { getI18n } from "$lib/i18n";
	import { untrack } from "svelte";
	import type { Actions } from "./$types";

	const i18n = getI18n();
	let { form }: { form: Awaited<ReturnType<Actions["default"]>> | undefined } = $props();
	let username = $state(untrack(() => form?.username ?? ""));
	let password = $state("");
</script>

<svelte:head>
	<title>{i18n.t("login.title")}</title>
</svelte:head>

<div class="flex min-h-[70vh] items-center justify-center px-4">
	<div class="bg-surface-200-500 w-full max-w-sm rounded-lg border border-surface-300 p-6 shadow-lg">
		<h1 class="mb-6 text-center text-2xl font-bold">{i18n.t("nav.login")}</h1>

		<form method="POST" use:enhance>
			{#if form?.messageKey}
				<div class="mb-4 rounded border border-error-400 bg-error-300-700 px-4 py-2 text-sm text-error-50">
					{i18n.t(form.messageKey)}
				</div>
			{/if}

			<div class="mb-4">
				<label for="username" class="mb-1 block text-sm font-medium">{i18n.t("login.username")}</label>
				<input
					id="username"
					name="username"
					type="text"
					class="input w-full"
					autocomplete="username"
					required
					bind:value={username}
				/>
				<p class="field-message">{i18n.t("login.usernameRequired")}</p>
			</div>

			<div class="mb-6">
				<label for="password" class="mb-1 block text-sm font-medium">{i18n.t("login.password")}</label>
				<input
					id="password"
					name="password"
					type="password"
					class="input w-full"
					autocomplete="current-password"
					required
					bind:value={password}
				/>
				<p class="field-message">{i18n.t("login.passwordRequired")}</p>
			</div>

			<button type="submit" class="btn w-full preset-filled">{i18n.t("nav.login")}</button>
		</form>
	</div>
</div>

<style>
	@reference 'tailwindcss';
	@reference '@skeletonlabs/skeleton';

	.input:user-invalid {
		@apply border-error-500 ring-2 ring-error-500/20;
	}

	.field-message {
		@apply mt-1 hidden text-xs text-error-500;
	}

	.input:user-invalid ~ .field-message {
		display: block;
	}
</style>
