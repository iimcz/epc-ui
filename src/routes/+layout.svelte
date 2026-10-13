<script lang="ts">
	import "./layout.css";
	import favicon from "$lib/assets/favicon.svg";
	import { resolve } from "$app/paths";
	import { beforeNavigate, goto } from "$app/navigation";
	import { PUBLIC_ROUTES } from "$lib/auth";

	import { AppBar } from "@skeletonlabs/skeleton-svelte";

	import HouseIcon from "@lucide/svelte/icons/house";
	import Gamepad2Icon from "@lucide/svelte/icons/gamepad-2";
	import ThemeSwitcher from "$lib/components/ThemeSwitcher.svelte";
	import LoginButton from "$lib/components/LoginButton.svelte";
	import type { StationInfoDto } from "$lib/api-types";

	let {
		children,
		data
	}: {
		children: import("svelte").Snippet;
		data: { isLoggedIn: boolean; authMode: "None" | "Jwt"; stationInfo: StationInfoDto | null };
	} = $props();
	let theme = $state("");

	$effect(() => {
		if (theme == "") theme = localStorage.getItem("mode") || "light";
		document.documentElement.setAttribute("data-mode", theme);
		localStorage.setItem("mode", theme);
	});

	const navLinks = [
		{ label: "Home", href: resolve("/"), icon: HouseIcon },
		{ label: "Games", href: resolve("/games"), icon: Gamepad2Icon }
	];

	beforeNavigate(async ({ to }) => {
		// SSR navigation
		if (to?.route == null) return;

		if (to.route.id === "/login" && data.isLoggedIn) {
			goto(resolve("/"));
		} else if (!PUBLIC_ROUTES.includes(to!.route.id!) && !data.isLoggedIn) {
			goto(resolve("/login"));
		}
	});
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

<AppBar>
	<AppBar.Toolbar class="container mx-auto grid-cols-[auto_1fr_auto]">
		<AppBar.Lead>
			<a href={resolve("/")} class="text-xl font-bold">Emulation Station</a>
		</AppBar.Lead>
		<AppBar.Headline class="ml-4">
			<div class="flex gap-2">
				{#each navLinks as link (link)}
					{@const Icon = link.icon}
					<a href={link.href} class="btn hover:preset-tonal">
						<Icon class="size-5" />
						<span>{link.label}</span>
					</a>
				{/each}
			</div>
		</AppBar.Headline>
		<AppBar.Trail>
			<ThemeSwitcher bind:theme />
			<LoginButton isLoggedIn={data.isLoggedIn} authMode={data.authMode} />
		</AppBar.Trail>
	</AppBar.Toolbar>
</AppBar>

<main class="flex min-h-[calc(100vh-8rem)] flex-col">
	<div class="container mx-auto flex-1 px-4 py-6">
		{@render children()}
	</div>
</main>

<footer class="border-t py-4">
	<div class="container flex items-center justify-between px-4 text-sm opacity-60">
		<span>
			Emulation Station v{import.meta.env.VITE_VERSION ?? "unknown"}
			{#if data.stationInfo}
				· Device {data.stationInfo.deviceId.slice(0, 8)}
			{/if}
		</span>
		{#if data.stationInfo}
			<span>{data.stationInfo.packageCount} games · {data.stationInfo.kioskCount} kiosks</span>
		{/if}
	</div>
</footer>
