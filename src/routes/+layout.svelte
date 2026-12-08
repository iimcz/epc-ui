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
	import { localeCookie, useI18n } from "$lib/i18n";
	import type { LayoutProps } from "./$types";

	let { children, data }: LayoutProps = $props();
	const i18n = useI18n(() => data);
	let theme = $state("");

	$effect(() => {
		if (theme == "") theme = localStorage.getItem("mode") || "light";
		document.documentElement.setAttribute("data-mode", theme);
		localStorage.setItem("mode", theme);
	});

	const navLinks = [
		{ label: "nav.home", href: resolve("/"), icon: HouseIcon },
		{ label: "nav.games", href: resolve("/games"), icon: Gamepad2Icon }
	];

	async function changeLocale(locale: string) {
		if (locale !== "en" && locale !== "cs") return;
		document.cookie = `${localeCookie}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
		await i18n.setLocale(locale);
	}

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
	<AppBar.Toolbar class="container mx-auto grid-cols-[1fr_auto] sm:grid-cols-[auto_1fr_auto]">
		<AppBar.Lead>
			<a href={resolve("/")} class="text-lg font-bold sm:text-xl">{i18n.t("app.name")}</a>
		</AppBar.Lead>
		<AppBar.Headline class="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:ml-4">
			<div class="flex gap-2">
				{#each navLinks as link (link)}
					{@const Icon = link.icon}
					<a href={link.href} class="btn hover:preset-tonal">
						<Icon class="size-5" />
						<span>{i18n.t(link.label)}</span>
					</a>
				{/each}
			</div>
		</AppBar.Headline>
		<AppBar.Trail class="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-1 sm:col-start-3">
			<select
				class="select w-auto min-w-28 shrink-0"
				aria-label={i18n.t("nav.language")}
				value={i18n.locale}
				onchange={(event) => changeLocale(event.currentTarget.value)}
			>
				<option value="en" lang="en">{i18n.t("nav.languageEnglish")}</option>
				<option value="cs" lang="cs">{i18n.t("nav.languageCzech")}</option>
			</select>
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
			{i18n.t("footer.version", {
				app: i18n.t("app.name"),
				version: import.meta.env.VITE_VERSION ?? i18n.t("footer.unknownVersion")
			})}
			{#if data.stationInfo}
				· {i18n.t("footer.device", { id: data.stationInfo.deviceId.slice(0, 8) })}
			{/if}
		</span>
		{#if data.stationInfo}
			<span
				>{i18n.t("footer.counts", { games: data.stationInfo.packageCount, kiosks: data.stationInfo.kioskCount })}</span
			>
		{/if}
	</div>
</footer>
