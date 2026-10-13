<script lang="ts">
	import { enhance } from "$app/forms";
	import type { Actions } from "./$types";

	let { form }: { form: Awaited<ReturnType<Actions["default"]>> | undefined } = $props();
	let username = $state(form?.username ?? "");
	let password = $state("");
</script>

<svelte:head>
	<title>Login — Emulation Station</title>
</svelte:head>

<div class="flex min-h-[70vh] items-center justify-center px-4">
	<div class="bg-surface-200-500 w-full max-w-sm rounded-lg border border-surface-300 p-6 shadow-lg">
		<h1 class="mb-6 text-center text-2xl font-bold">Login</h1>

		<form method="POST" use:enhance>
			{#if form?.message}
				<div class="mb-4 rounded border border-error-400 bg-error-300-700 px-4 py-2 text-sm text-error-50">
					{form.message}
				</div>
			{/if}

			<div class="mb-4">
				<label for="username" class="mb-1 block text-sm font-medium">Username</label>
				<input
					id="username"
					name="username"
					type="text"
					class="input w-full"
					autocomplete="username"
					required
					bind:value={username}
				/>
				<p class="field-message">A username is required</p>
			</div>

			<div class="mb-6">
				<label for="password" class="mb-1 block text-sm font-medium">Password</label>
				<input
					id="password"
					name="password"
					type="password"
					class="input w-full"
					autocomplete="current-password"
					required
					bind:value={password}
				/>
				<p class="field-message">A password is required</p>
			</div>

			<button type="submit" class="btn w-full preset-filled">Login</button>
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
