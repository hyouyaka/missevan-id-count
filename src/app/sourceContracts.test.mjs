import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { normalizeStatsHistoryReplay, resolveIdStatisticsSource, selectDramaEpisodesByMode } from "./app-utils.js";
import { isEpisodePaymentUnknown, isMemberEpisode, isPaidEpisode } from "../../shared/episodeRules.js";

function readSourceIfExists(relativeUrl) {
  const url = new URL(relativeUrl, import.meta.url);
  return existsSync(url) ? readFileSync(url, "utf8") : "";
}

const messageDialogSource = readFileSync(new URL("./MessageDialog.jsx", import.meta.url), "utf8");
const changelogDialogSource = readFileSync(new URL("./ChangelogDialog.jsx", import.meta.url), "utf8");
const cvProfileViewSource = readFileSync(new URL("./CvProfileView.jsx", import.meta.url), "utf8");
const cvSearchResultsSource = readFileSync(new URL("./CvSearchResults.jsx", import.meta.url), "utf8");
const appUtilsSource = readFileSync(new URL("./app-utils.js", import.meta.url), "utf8");
const appIconSource = readFileSync(new URL("./AppIcon.jsx", import.meta.url), "utf8");
const backgroundTaskCenterSource = readFileSync(new URL("./BackgroundTaskCenter.jsx", import.meta.url), "utf8");
const favoriteHistorySource = readFileSync(new URL("./FavoriteHistory.jsx", import.meta.url), "utf8");
const favoritesPanelSource = readFileSync(new URL("./FavoritesPanel.jsx", import.meta.url), "utf8");
const favoritesRefreshServiceSource = readFileSync(new URL("./favoritesRefreshService.js", import.meta.url), "utf8");
const favoritesStorageSource = readFileSync(new URL("./favoritesStorage.js", import.meta.url), "utf8");
const useFavoriteRefreshSource = readFileSync(new URL("./useFavoriteRefresh.js", import.meta.url), "utf8");
const feedbackViewSource = readSourceIfExists("./FeedbackView.jsx");
const rootAppSource = readFileSync(new URL("./RootApp.jsx", import.meta.url), "utf8");
const siteNoticesBoardSource = readSourceIfExists("./SiteNoticesBoard.jsx");
const siteNoticesFeedSource = readSourceIfExists("./SiteNoticesFeed.jsx");
const adminUpdatesViewSource = readSourceIfExists("./AdminUpdatesView.jsx");

test("admin logs are a public feed with matching icon and a separate unlinked editor", () => {
  assert.match(siteNoticesBoardSource, /<CardTitle>管理员日志<\/CardTitle>/);
  assert.match(siteNoticesBoardSource, /一些数据库的更新和已发现待解决的问题/);
  assert.match(siteNoticesBoardSource, /size-10 shrink-0 items-center justify-center rounded-xl bg-primary\/10 text-primary/);
  assert.match(siteNoticesBoardSource, /<LightbulbIcon aria-hidden="true" className="size-5" \/>/);
  assert.doesNotMatch(siteNoticesBoardSource, /管理员编辑|ADMIN_CACHE_REFRESH_TOKEN|adminupdate|\/admin\//);
  assert.match(siteNoticesFeedSource, /<AvatarImage src="\/icon.png"/);
  assert.match(siteNoticesFeedSource, />MMToolkit<\/span>/);
  assert.match(siteNoticesFeedSource, /max-h-\[min\(32rem,65dvh\)\]/);
  assert.match(siteNoticesFeedSource, /overflow-y-auto/);
  assert.match(siteNoticesFeedSource, /onDelete \?/);
  assert.doesNotMatch(siteNoticesFeedSource, /Accordion|entry\.type|entry\.status/);
  assert.match(rootAppSource, /import\("@\/app\/AdminUpdatesView"\)/);
  assert.match(rootAppSource, /window\.location\.pathname\) \? AdminUpdatesView : WebToolView/);
  assert.match(adminUpdatesViewSource, /type="password" autoComplete="off"/);
  assert.doesNotMatch(adminUpdatesViewSource, /localStorage|sessionStorage|记录类型|问题状态/);
});
const homeViewSource = readSourceIfExists("./HomeView.jsx");
const lazyRankTrendDialogSource = readSourceIfExists("./LazyRankTrendDialog.jsx");
const landingViewSource = readSourceIfExists("./LandingView.jsx");
const ongoingDataSource = readSourceIfExists("./ongoingData.js");
const ongoingPanelSource = readFileSync(new URL("./OngoingPanel.jsx", import.meta.url), "utf8");
const ongoingShareSource = readSourceIfExists("./ongoingShare.js");
const ranksShareSource = readSourceIfExists("./ranksShare.js");
const shareImagePreviewSource = readSourceIfExists("./ShareImagePreviewDialog.jsx");
const sharedOngoingUtilsSource = readSourceIfExists("../../shared/ongoingUtils.js");
const outputPanelSource = readFileSync(new URL("./OutputPanel.jsx", import.meta.url), "utf8");
const platformTabLabelSource = readFileSync(new URL("./platformTabLabel.jsx", import.meta.url), "utf8");
const ranksPanelSource = readFileSync(new URL("./RanksPanel.jsx", import.meta.url), "utf8");
const rankBadgeSource = readFileSync(new URL("./RankBadge.jsx", import.meta.url), "utf8");
const ranksDataSource = readFileSync(new URL("./ranksData.js", import.meta.url), "utf8");
const statsTaskClientSource = readFileSync(new URL("./statsTaskClient.js", import.meta.url), "utf8");
const statsTaskRunSource = readFileSync(new URL("./useStatsTaskRun.js", import.meta.url), "utf8");
const statsHistorySource = readFileSync(new URL("./useStatsHistory.js", import.meta.url), "utf8");
const statsHistoryListSource = readFileSync(new URL("./StatsHistoryList.jsx", import.meta.url), "utf8");
const searchCardMetricsSource = readFileSync(new URL("./useSearchCardMetrics.js", import.meta.url), "utf8");
const searchCardMetricDisplaySource = readFileSync(new URL("./searchCardMetricDisplay.js", import.meta.url), "utf8");
const dramaMetricsPreviewSource = readFileSync(new URL("./DramaMetricsPreview.jsx", import.meta.url), "utf8");
const searchResultsStateSource = readFileSync(new URL("./searchResultsState.js", import.meta.url), "utf8");
const toolNavigationSource = readFileSync(new URL("./useToolNavigation.js", import.meta.url), "utf8");
const rankTrendDataSource = readFileSync(new URL("./rankTrendData.js", import.meta.url), "utf8");
const rankTrendActionsSource = readFileSync(new URL("./rankTrendActions.jsx", import.meta.url), "utf8");
const rankTrendUiSource = readFileSync(new URL("./rankTrendUi.jsx", import.meta.url), "utf8");
const ranksTrendUtilsSource = readFileSync(new URL("../../shared/ranksTrendUtils.js", import.meta.url), "utf8");
const rankMetricUtilsSource = readFileSync(new URL("../../shared/rankMetricUtils.js", import.meta.url), "utf8");
const cvProfileUtilsSource = readFileSync(new URL("../../shared/cvProfileUtils.js", import.meta.url), "utf8");
const weeklyPlaybackUtilsSource = readFileSync(new URL("../../shared/weeklyPlaybackUtils.js", import.meta.url), "utf8");
const searchPanelSource = readFileSync(new URL("./SearchPanel.jsx", import.meta.url), "utf8");
const searchResultsSource = readFileSync(new URL("./SearchResults.jsx", import.meta.url), "utf8");
const searchWorkspaceSource = readFileSync(new URL("./SearchWorkspace.jsx", import.meta.url), "utf8");
const toolViewSource = readFileSync(new URL("./ToolView.jsx", import.meta.url), "utf8");
const dramaCompareSource = readFileSync(new URL("./DramaCompare.jsx", import.meta.url), "utf8");
const dramaCompareUtilsSource = readFileSync(new URL("./dramaCompareUtils.js", import.meta.url), "utf8");
const useDramaCompareSource = readFileSync(new URL("./useDramaCompare.js", import.meta.url), "utf8");
const navigationSource = readFileSync(new URL("./navigation.jsx", import.meta.url), "utf8");
const desktopStatisticsSource = readFileSync(new URL("./DesktopStatisticsView.jsx", import.meta.url), "utf8");
const desktopRuntimePolicySource = readFileSync(new URL("../../server/runtimePolicy.js", import.meta.url), "utf8");
const applicationSource = readFileSync(new URL("../../server/application.js", import.meta.url), "utf8");
const imageProxyRoutesSource = readFileSync(new URL("../../server/routes/imageProxyRoutes.js", import.meta.url), "utf8");
const newDramaRoutesSource = readFileSync(new URL("../../server/routes/newDramaRoutes.js", import.meta.url), "utf8");
const taskRequestServiceSource = readFileSync(new URL("../../server/stats/taskRequestService.js", import.meta.url), "utf8");
const serverSource = [
  applicationSource,
  imageProxyRoutesSource,
  newDramaRoutesSource,
  readFileSync(new URL("../../server/routes/systemRoutes.js", import.meta.url), "utf8"),
  readFileSync(new URL("../../server/routes/statsRoutes.js", import.meta.url), "utf8"),
  readFileSync(new URL("../../server/routes/missevanRoutes.js", import.meta.url), "utf8"),
  readFileSync(new URL("../../server/routes/manboRoutes.js", import.meta.url), "utf8"),
  readFileSync(new URL("../../server/stats/taskExecution.js", import.meta.url), "utf8"),
  taskRequestServiceSource,
  readFileSync(new URL("../../server/services/weeklyPlaybackService.js", import.meta.url), "utf8"),
].join("\n");
const httpSecuritySource = readFileSync(new URL("../../server/httpSecurity.js", import.meta.url), "utf8");
const statsRoutesSource = readFileSync(new URL("../../server/routes/statsRoutes.js", import.meta.url), "utf8");
const missevanRoutesSource = readFileSync(new URL("../../server/routes/missevanRoutes.js", import.meta.url), "utf8");
const manboRoutesSource = readFileSync(new URL("../../server/routes/manboRoutes.js", import.meta.url), "utf8");
const statsTaskExecutionSource = readFileSync(new URL("../../server/stats/taskExecution.js", import.meta.url), "utf8");
const weeklyPlaybackServiceSource = readFileSync(new URL("../../server/services/weeklyPlaybackService.js", import.meta.url), "utf8");
const taskEngineSource = readFileSync(new URL("../../server/stats/taskEngine.js", import.meta.url), "utf8");
const loggerSource = readFileSync(new URL("../../server/logger.js", import.meta.url), "utf8");
const taskStateSource = readFileSync(new URL("../../server/stats/taskState.js", import.meta.url), "utf8");
const envConfigSource = readFileSync(new URL("../../envConfig.js", import.meta.url), "utf8");
const packageSource = readFileSync(new URL("../../package.json", import.meta.url), "utf8");
const railwaySource = readFileSync(new URL("../../railway.json", import.meta.url), "utf8");
const indexCssSource = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const buttonSource = readFileSync(new URL("../components/ui/button.jsx", import.meta.url), "utf8");
const alertDialogSource = readFileSync(new URL("../components/ui/alert-dialog.jsx", import.meta.url), "utf8");
const badgeSource = readFileSync(new URL("../components/ui/badge.jsx", import.meta.url), "utf8");
const cardSource = readFileSync(new URL("../components/ui/card.jsx", import.meta.url), "utf8");
const carouselSource = readSourceIfExists("../components/ui/carousel.jsx");
const selectSource = readFileSync(new URL("../components/ui/select.jsx", import.meta.url), "utf8");
const tabsSource = readFileSync(new URL("../components/ui/tabs.jsx", import.meta.url), "utf8");
const checkboxSource = readFileSync(new URL("../components/ui/checkbox.jsx", import.meta.url), "utf8");
const switchSource = readFileSync(new URL("../components/ui/switch.jsx", import.meta.url), "utf8");
const dropdownMenuSource = readFileSync(new URL("../components/ui/dropdown-menu.jsx", import.meta.url), "utf8");
const sheetSource = readFileSync(new URL("../components/ui/sheet.jsx", import.meta.url), "utf8");

test("Manbo new ID registration preserves string identifiers", () => {
  assert.match(
    toolViewSource,
    /normalizedPlatform === "manbo" \? String\(item\.id\) : item\.id/
  );
  assert.match(applicationSource, /registerNewDramaRoutes\(app, \{[\s\S]*normalizeNewDramaIdsForPlatform/);
  assert.match(newDramaRoutesSource, /router\.post\("\/register-new-drama-ids"/);
  assert.match(newDramaRoutesSource, /normalizeNewDramaIdsForPlatform\(platform, req\.body\?\.drama_ids \|\| \[\]\)/);
  assert.doesNotMatch(newDramaRoutesSource, /normalizeDramaIds\(req\.body\?\.drama_ids/);
});
const lazyImageSource = readFileSync(new URL("../components/ui/lazy-image.jsx", import.meta.url), "utf8");
const indexHtmlSource = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const electronMainSource = readFileSync(new URL("../../electron/main.mjs", import.meta.url), "utf8");
const viteConfigSource = readFileSync(new URL("../../vite.config.js", import.meta.url), "utf8");
const readmeSource = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
const architectureSource = readFileSync(new URL("../../missevan-id-count_architecture.md", import.meta.url), "utf8");
const renderConfigSource = readSourceIfExists("../../render.yaml");

test("project palette uses shared OKLCH semantic colors", () => {
  [
    "--background: oklch(",
    "--card: oklch(",
    "--popover: oklch(",
    "--primary: oklch(",
    "--platform-manbo: oklch(",
    "--platform-missevan: oklch(",
    "--accent-warm: oklch(",
    "--accent-success: oklch(",
    "--rank-gold: oklch(",
  ].forEach((token) => assert.match(indexCssSource, new RegExp(token.replace(/[()*]/g, "\\$&"))));
  assert.match(indexCssSource, /body\s*\{[\s\S]*background:\s*var\(--background\)/);
  assert.doesNotMatch(indexCssSource, /body\s*\{[\s\S]*?background:\s*linear-gradient/);
  assert.match(cardSource, /bg-card[\s\S]*shadow-\[var\(--shadow-card\)\]/);
});

test("project keeps a light-only theme and semantic table headers", () => {
  assert.match(indexCssSource, /color-scheme:\s*light/);
  assert.match(indexHtmlSource, /color-scheme:\s*light/);
  assert.doesNotMatch(indexCssSource, /\.dark|dark:/);
  assert.doesNotMatch(favoritesPanelSource, /<tr[\s\S]*role=\"button\"/);
  assert.match(favoriteHistorySource, /<button[\s\S]*收起历史记录[\s\S]*<\/button>[\s\S]*favorite-history-responsive/);
  assert.match(favoriteHistorySource, /<thead[\s\S]*<tr className=\"border-b/);
  assert.match(
    changelogDialogSource,
    /data-changelog-scroll-region=\"true\"[\s\S]*role=\"region\"[\s\S]*tabIndex=\{0\}/
  );
});

test("desktop and local HTTP entrypoints keep security boundaries", () => {
  assert.match(electronMainSource, /startServer\(0, \{ host: "127\.0\.0\.1" \}\)/);
  assert.match(electronMainSource, /sandbox:\s*true/);
  assert.match(electronMainSource, /contextIsolation:\s*true/);
  assert.match(electronMainSource, /nodeIntegration:\s*false/);
  assert.match(electronMainSource, /setWindowOpenHandler/);
  assert.match(electronMainSource, /parsedUrl\.protocol === "https:"/);
  assert.doesNotMatch(electronMainSource, /data:text\/html/);

  assert.match(serverSource, /createRequestSecurityMiddleware/);
  assert.match(httpSecuritySource, /CROSS_ORIGIN_REQUEST_REJECTED/);
  assert.match(serverSource, /app\.use\(createRequestSecurityMiddleware/);
  assert.doesNotMatch(serverSource, /from "cors"/);
});

test("semantic role colors keep the requested labels and actions distinct", () => {
  assert.match(indexCssSource, /--accent-compare: oklch\(0\.54 0\.09 215\)/);
  assert.match(indexCssSource, /--accent-compare-hover: oklch\(0\.48 0\.09 215\)/);
  assert.match(indexCssSource, /--accent-compare-foreground: oklch\(0\.99 0\.004 215\)/);

  const audioDramaStart = badgeSource.indexOf("audioDrama:");
  const audioDramaEnd = badgeSource.indexOf("audioComic:", audioDramaStart);
  const audioDramaSource = badgeSource.slice(audioDramaStart, audioDramaEnd);
  assert.match(audioDramaSource, /bg-\[var\(--accent-rose\)\]/);
  assert.match(audioDramaSource, /text-\[var\(--accent-rose-foreground\)\]/);
  assert.match(audioDramaSource, /color-mix\(in_oklch,var\(--accent-rose\)_90%,var\(--foreground\)\)/);
  assert.doesNotMatch(audioDramaSource, /accent-purple|platform-manbo/);

  const compareVariantStart = buttonSource.indexOf("compare:");
  const compareVariantEnd = buttonSource.indexOf("destructive:", compareVariantStart);
  const compareVariantSource = buttonSource.slice(compareVariantStart, compareVariantEnd);
  assert.match(compareVariantSource, /bg-\[var\(--accent-compare\)\]/);
  assert.match(compareVariantSource, /text-\[var\(--accent-compare-foreground\)\]/);
  assert.match(compareVariantSource, /hover:bg-\[var\(--accent-compare-hover\)\]/);

  for (const actionSource of [rankTrendUiSource]) {
    const compareActionStart = actionSource.indexOf("const compareActionButtonClassName");
    const compareActionEnd = actionSource.indexOf("const trendActionHitAreaClassName", compareActionStart);
    const compareActionSource = actionSource.slice(compareActionStart, compareActionEnd);
    assert.match(compareActionSource, /var\(--accent-compare\)/);
    assert.match(compareActionSource, /var\(--accent-compare-foreground\)/);
    assert.match(compareActionSource, /var\(--accent-compare-hover\)/);
    assert.doesNotMatch(compareActionSource, /bg-primary|text-primary-foreground|primary-hover/);
    assert.match(actionSource, /const trendActionButtonClassName[\s\S]*var\(--accent-success\)/);
  }

  assert.equal(dramaCompareSource.match(/variant="compare"/g)?.length ?? 0, 2);
});

test("platform pills use globally distinct selected surfaces", () => {
  assert.match(indexCssSource, /--control-track: oklch\(0\.945 0\.01 255\)/);
  assert.match(indexCssSource, /--platform-missevan-soft: oklch\(0\.875 0\.02 255\)/);
  assert.match(indexCssSource, /--platform-manbo-soft: oklch\(0\.91 0\.055 295\)/);
  assert.match(tabsSource, /data-\[platform=missevan\]:data-\[state=active\]:bg-\[var\(--platform-missevan-soft\)\]/);
  assert.match(tabsSource, /data-\[platform=manbo\]:data-\[state=active\]:bg-\[var\(--platform-manbo-soft\)\]/);
});

test("home headings, cards, and compact action rows use the unified layout", () => {
  assert.match(indexCssSource, /\.home-editorial-section-heading h2 \{[\s\S]*font-size: clamp\(1\.25rem, 2vw, 1\.65rem\)/);
  assert.match(indexCssSource, /\.home-editorial-section-icon \{[\s\S]*width: 1\.2rem;[\s\S]*height: 1\.2rem/);
  assert.doesNotMatch(homeViewSource, /五类榜单的前三名概览/);
  assert.doesNotMatch(indexCssSource, /\.home-editorial-rank-slot\[data-featured="true"\] \.home-editorial-rank-card \{[\s\S]*background:/);
  assert.match(indexCssSource, /\.home-editorial-cover-stack,[\s\S]*gap: 0/);
  assert.match(indexCssSource, /\.home-editorial-trend-cover-static \{[\s\S]*display: flex/);
  assert.doesNotMatch(indexCssSource, /\.home-editorial-trend-cover-action/);
  assert.doesNotMatch(homeViewSource, /home-editorial-trend-cue|home-editorial-trend-line/);
  assert.doesNotMatch(indexCssSource, /\.home-editorial-trend-cue|\.home-editorial-trend-line/);
  assert.match(homeViewSource, /className="size-16 overflow-hidden rounded-md border border-border bg-muted\/55"/);
  assert.match(homeViewSource, /grid-cols-\[4rem_minmax\(0,1fr\)\]/);
  assert.match(homeViewSource, /<RankWatermark rank=\{item\?\.rank\} placement="row"/);
  assert.match(indexCssSource, /\.home-editorial-update-meta \{[\s\S]*display: flex;[\s\S]*flex-wrap: wrap;/);
  assert.match(
    homeViewSource,
    /home-editorial-update-meta[\s\S]*inline-flex flex-none items-center gap-1 whitespace-nowrap[\s\S]*inline-flex flex-none items-center gap-1 whitespace-nowrap/
  );
});

test("search result platform tabs avoid WebKit intrinsic grid sizing", () => {
  assert.match(searchResultsSource, /<Tabs className="w-fit max-w-full shrink-0" value=\{activePlatform\}/);
  assert.match(searchResultsSource, /<TabsList className="h-9 max-w-full justify-start">/);
  assert.match(
    searchResultsSource,
    /data-platform=\{item\.key\}\s+className="h-7 min-w-\[3\.75rem\] flex-none px-1 text-xs sm:min-w-\[5\.25rem\] sm:px-2 sm:text-sm"/
  );
  const resultsHeaderStart = searchResultsSource.indexOf("{showResultsHeader ? (");
  const resultsHeaderEnd = searchResultsSource.indexOf("{showingCvResults ? (", resultsHeaderStart);
  const resultsHeaderSource = searchResultsSource.slice(resultsHeaderStart, resultsHeaderEnd);
  // Search uses this same compact tab row at both phone and wide touch widths.
  assert.match(resultsHeaderSource, /<TabsTrigger[\s\S]*data-touch="compact"[\s\S]*data-platform=\{item\.key\}/);
  assert.doesNotMatch(resultsHeaderSource, /grid-cols-2|grid-template-columns/);
  assert.doesNotMatch(resultsHeaderSource, /flex-1/);
});

test("home first content section omits the redundant top divider", () => {
  const firstSectionClass = 'className="home-editorial-section home-editorial-section-first"';
  assert.equal(homeViewSource.split(firstSectionClass).length - 1, 2);
  const skeletonStart = homeViewSource.indexOf("function HomeSkeleton()");
  const skeletonEnd = homeViewSource.indexOf("function RankDramaItem", skeletonStart);
  const liveContentStart = homeViewSource.indexOf("const hasVisibleContent");
  const skeletonSource = homeViewSource.slice(skeletonStart, skeletonEnd);
  const liveContentSource = homeViewSource.slice(liveContentStart);
  assert.match(
    skeletonSource,
    /<section className="home-editorial-section home-editorial-section-first">[\s\S]*home-editorial-updates-grid/
  );
  assert.match(
    skeletonSource,
    /home-editorial-updates-grid[\s\S]*<\/section>\s*<section className="home-editorial-section home-editorial-ranks-section">[\s\S]*home-editorial-ranks-layout/
  );
  assert.match(
    liveContentSource,
    /<section className="home-editorial-section home-editorial-section-first">[\s\S]*home-editorial-updates-grid/
  );
  assert.match(
    liveContentSource,
    /home-editorial-updates-grid[\s\S]*<\/section>\s*<section className="home-editorial-section home-editorial-ranks-section">[\s\S]*home-editorial-ranks-header/
  );
  assert.match(
    indexCssSource,
    /\.home-editorial-section-first \{[\s\S]*border-top: 0;[\s\S]*padding-top: 0;[\s\S]*\}/
  );
  assert.match(indexCssSource, /\.home-editorial-section \{[\s\S]*border-top: 1px solid var\(--home-rule-strong\)/);
});

test("ongoing platform pills include both cached platform counts", () => {
  assert.match(ongoingPanelSource, /const \[platformCounts, setPlatformCounts\] = useState/);
  assert.match(ongoingPanelSource, /getCachedOngoingData\(\{[\s\S]*platform,[\s\S]*frontendVersion/);
  assert.match(ongoingPanelSource, /fetchOngoingData\(\{[\s\S]*platform,[\s\S]*frontendVersion,[\s\S]*revalidate: false/);
  assert.match(ongoingPanelSource, /<PlatformTabLabel platform=\{platform\} \/>[\s\S]*platformCounts\[platform\] \?\? "—"/);
  assert.doesNotMatch(ongoingPanelSource, /\{platformLabel\}一周内更新：共\{sortedItems\.length\}部/);
  assert.match(ongoingPanelSource, /按7日增量排列，更新于：\{formatOngoingUpdatedAt\(currentOngoingData\?\.updatedAt\)\}/);
  assert.match(ongoingPanelSource, /sortOngoingItemsByMetricDelta\(currentOngoingItems, selectedPlatform, selectedMetric\)/);
  assert.match(ongoingPanelSource, /const activeWindow = "7d"/);
  assert.match(ongoingPanelSource, /platform: nextPlatform,[\s\S]*metric: selectedMetric/);
  assert.match(appUtilsSource, /export function normalizeOngoingMetric\(value\)/);
  assert.match(appUtilsSource, /metric: desktopApp \? "playback" : normalizeOngoingMetric\(routeState\.metric\)/);
  assert.match(appUtilsSource, /metric: params\.get\(TOOL_ROUTE_QUERY_PARAMS\.metric\)/);
  assert.match(appUtilsSource, /if \(nextState\.metric !== "playback"\)[\s\S]*params\.set\(TOOL_ROUTE_QUERY_PARAMS\.metric, nextState\.metric\)/);
  assert.doesNotMatch(appUtilsSource, /params\.set\(TOOL_ROUTE_QUERY_PARAMS\.window, nextState\.window\)/);
});

test("desktop rank toolbar keeps pills left and compact legend right", () => {
  assert.match(ranksPanelSource, /const desktopRankToolbarClassName = "flex min-w-0 flex-nowrap items-center gap-3"/);
  assert.match(ranksPanelSource, /const desktopRankControlsClassName = "flex shrink-0 items-center gap-3"/);
  assert.match(ranksPanelSource, /className=\{desktopRankToolbarClassName\}[\s\S]*className=\{desktopRankControlsClassName[^}]*\}[\s\S]*<MetricLegend[\s\S]*variant="compact"/);
  assert.match(ranksPanelSource, /className="ml-auto w-max min-w-0 max-w-full shrink overflow-x-auto/);
  assert.doesNotMatch(ranksPanelSource, /className="ml-auto min-w-0 flex-1 overflow-x-auto/);
  assert.match(ranksPanelSource, /isCompact\s*\n\s*\? "w-max min-w-full flex-nowrap justify-end gap-x-2/);
});

test("dialogs use neutral floating surfaces instead of coral paper", () => {
  assert.match(alertDialogSource, /bg-\[var\(--surface-floating\)\]/);
  assert.match(alertDialogSource, /bg-\[var\(--surface-subtle\)\]/);
  assert.match(alertDialogSource, /shadow-\[var\(--shadow-panel\)\]/);
  assert.doesNotMatch(alertDialogSource, /255,240,233|255,250,243|accent-warm/);
});

test("switch controls use borderless lightweight pills", () => {
  assert.match(tabsSource, /rounded-full border-0 bg-\[var\(--control-track\)\] p-1/);
  assert.match(tabsSource, /border-0/);
  assert.match(tabsSource, /data-\[state=active\]:bg-\[var\(--control-selected\)\]/);
  assert.match(tabsSource, /data-\[platform=manbo\]:data-\[state=active\]:bg-\[var\(--platform-manbo-soft\)\]/);
  assert.match(tabsSource, /data-\[platform=missevan\]:data-\[state=active\]:bg-\[var\(--platform-missevan-soft\)\]/);
});

test("platform labels tint mask icons by semantic platform color", () => {
  assert.match(platformTabLabelSource, /function PlatformGlyph/);
  assert.match(platformTabLabelSource, /WebkitMaskImage/);
  assert.match(platformTabLabelSource, /tone = "brand"/);
  assert.match(platformTabLabelSource, /data-platform=\{key\}/);
  assert.match(indexCssSource, /\[data-platform="manbo"\][\s\S]*--platform-current:\s*var\(--platform-manbo\)/);
  assert.match(indexCssSource, /\[data-platform="missevan"\][\s\S]*--platform-current:\s*var\(--platform-missevan\)/);
});

test("home drama covers stay static while more menus expose shared trend actions", () => {
  assert.match(homeViewSource, /fetchRankTrendAvailabilityData/);
  assert.match(homeViewSource, /fetchRankTrendData/);
  assert.doesNotMatch(homeViewSource, /function HomeTrendCoverAction/);
  assert.match(homeViewSource, /<TrendingUpIcon aria-hidden="true" \/>趋势/);
  assert.match(homeViewSource, /RankTrendDialog/);
  assert.match(homeViewSource, /logRankTrendOpen/);
  assert.match(homeViewSource, /className="home-editorial-trend-cover-static"/);
  assert.doesNotMatch(homeViewSource, /home-editorial-trend-cover-action|查看\$\{title \|\| "剧集"\}趋势/);
  assert.doesNotMatch(homeViewSource, /RankTrendButton/);

  const cvItemStart = homeViewSource.indexOf("function RankCvItem");
  const cvItemEnd = homeViewSource.indexOf("function HomeRankCard", cvItemStart);
  assert.ok(cvItemStart >= 0 && cvItemEnd > cvItemStart);
  assert.doesNotMatch(homeViewSource.slice(cvItemStart, cvItemEnd), /HomeTrendCoverAction/);
  assert.doesNotMatch(homeViewSource.slice(cvItemStart, cvItemEnd), /onOpenTrend|HomeMoreMenu/);
});

test("shared badges avoid component-level RGB and HEX color literals", () => {
  assert.doesNotMatch(badgeSource, /#[\da-f]{3,8}|rgba?\(/i);
  assert.match(badgeSource, /color-mix\(in_oklch/);
});

test("message dialog keeps horizontal confirm actions", () => {
  assert.match(messageDialogSource, /AlertDialogFooter\s+className=/);
  assert.match(messageDialogSource, /grid-cols-2/);
});

test("Missevan fallback dialog places confirm before cancel", () => {
  const actionIndex = messageDialogSource.indexOf("<AlertDialogAction");
  const cancelIndex = messageDialogSource.indexOf("<AlertDialogCancel");

  assert.ok(actionIndex >= 0, "expected an action button");
  assert.ok(cancelIndex >= 0, "expected a cancel button");
  assert.ok(actionIndex < cancelIndex, "expected confirm button to render before cancel button");
});

test("Manbo numeric import only accepts 18 to 20 digit IDs", () => {
  assert.match(appUtilsSource, /\\d\{18,20\}/, "Manbo numeric import should use an 18-20 digit range");
  assert.doesNotMatch(appUtilsSource, /if \(\^\\d\+\$\.test\(raw\)\) \{\s*return true;/, "Manbo import should not accept any numeric token");
});

test("Manbo API search results are the only Manbo search results registered as new ids", () => {
  assert.match(toolViewSource, /expectedSource = normalizedPlatform === "manbo" \? "manbo_api" : "missevan_api"/);
  assert.match(toolViewSource, /item\?\.search_source === expectedSource/);
  assert.match(toolViewSource, /platform: normalizedPlatform/);
});

test("Missevan play count writes regular watch_count usage logs", () => {
  assert.match(serverSource, /action:\s*"watch_count"/);
  assert.match(serverSource, /soundid:/);
  assert.match(serverSource, /title:/);
  assert.match(serverSource, /calculationMode:/);
});

test("Manbo search supports local-only fallback mode", () => {
  const routeStart = serverSource.indexOf('router.get("/manbo/search"');
  assert.notEqual(routeStart, -1, "Manbo search route should exist");
  const routeEnd = serverSource.indexOf('router.post("/manbo/getdramacards"', routeStart);
  assert.notEqual(routeEnd, -1, "Manbo search route end marker should exist");
  const routeSource = manboRoutesSource.slice(
    manboRoutesSource.indexOf('router.get("/manbo/search"'),
    manboRoutesSource.indexOf('router.post("/manbo/getdramacards"')
  );
  const localOnlyIndex = routeSource.indexOf('source: "library_only"');
  const apiCallIndex = routeSource.indexOf("fetchManboSearchApiRecords");

  assert.match(routeSource, /req\.query\.apiFallback/);
  assert.match(routeSource, /searchLibraryWithFallback\(\{/);
  assert.match(routeSource, /libraryOnly: true/);
  assert.match(routeSource, /mode === "compatible"[\s\S]*buildCompatibilitySearchUsageLog\("manbo", keyword\)/);
  assert.match(routeSource, /searchManboLibraryRecords\([\s\S]*searchKeyword,[\s\S]*SEARCH_RESULT_LIMIT,[\s\S]*mode/);
  assert.ok(localOnlyIndex >= 0, "Manbo search should return library_only when API fallback is disabled");
  assert.ok(apiCallIndex > localOnlyIndex, "Manbo API fetch should occur after local-only branch");
});

test("Missevan search logs compatibility fallback before API fallback", () => {
  const routeStart = serverSource.indexOf('app.get("/search"');
  assert.notEqual(routeStart, -1, "Missevan search route should exist");
  const routeEnd = serverSource.indexOf('router.post("/getdramacards"', routeStart);
  assert.notEqual(routeEnd, -1, "Missevan search route end marker should exist");
  const routeSource = serverSource.slice(routeStart, routeEnd);

  assert.match(routeSource, /searchLibraryWithFallback\(\{/);
  assert.match(routeSource, /libraryOnly: true/);
  assert.match(routeSource, /mode === "compatible"[\s\S]*buildCompatibilitySearchUsageLog\("missevan", normalizedKeyword\)/);
  assert.match(routeSource, /searchMissevanLibraryRecords\([\s\S]*searchKeyword,[\s\S]*SEARCH_RESULT_LIMIT,[\s\S]*mode/);
});

test("search result cards show original author between ID and main CV with a distinct icon", () => {
  assert.match(searchResultsSource, /FeatherIcon/, "search result author row should use a distinct author icon");
  assert.match(searchResultsSource, /aria-label="原作名"/, "author icon should expose the original-author label");
  assert.match(searchResultsSource, /const originalAuthorText = String\(item\.author \?\? ""\)\.trim\(\);/);
  assert.match(searchResultsSource, /originalAuthorText \|\| "暂无"/);

  const idRowIndex = searchResultsSource.indexOf('aria-label={`${idLabel}: ${item.id}`}');
  const authorRowIndex = searchResultsSource.indexOf('aria-label="原作名"');
  const cvRowIndex = searchResultsSource.indexOf('aria-label="主要CV"');

  assert.ok(idRowIndex >= 0, "ID row should exist");
  assert.ok(authorRowIndex > idRowIndex, "author row should render below ID");
  assert.ok(cvRowIndex > authorRowIndex, "CV row should render below author");
});

test("search result data actions use intrinsic-width responsive controls and reveal selection toggles only after import", () => {
  assert.match(searchResultsSource, /function SearchResultActionLayout\(\{ imported, children, \.\.\.props \}\)/);
  assert.match(searchResultsSource, /const labels = \["trend", "paid-id", "import", "more"\]/);
  assert.match(searchResultsSource, /button\.getBoundingClientRect\(\)\.width/);
  assert.match(searchResultsSource, /container\.dataset\.wrap = String\(requiredWidth\(\) > width \+ 0\.5\)/);
  assert.match(searchResultsSource, /<SearchResultActionLayout data-search-card-actions="true" imported=\{Boolean\(importedDrama\)\}>/);
  assert.doesNotMatch(searchResultsSource, /max-\[360px\]:flex-wrap|data-search-card-actions[\s\S]{0,240}(?:overflow-x-auto|overflow-y-auto|no-scrollbar)/);
  assert.match(searchResultsSource, /resultActionButtonClass = "relative h-8 min-w-11 shrink-0 justify-center/);
  assert.match(searchResultsSource, /variant=\{importedDrama \? "outline" : "default"\}/);
  assert.match(searchResultsSource, /\{importedDrama \? <Button[\s\S]*aria-pressed=\{allEpisodesSelected\}[\s\S]*>全选<\/span>/);
  assert.match(searchResultsSource, /\{importedDrama \? <Button[\s\S]*aria-pressed=\{paidEpisodesSelected\}[\s\S]*>付费<\/span>/);
  assert.doesNotMatch(searchResultsSource, /importedDrama && "hidden lg:inline"/);
  assert.match(searchResultsSource, /min-w-0 truncate whitespace-nowrap/);
  assert.match(searchResultsSource, /className=\{trendResultActionButtonClass\}[\s\S]*趋势[\s\S]*variant="secondary"[\s\S]*付费ID/);
  assert.match(searchResultsSource, /resultActionButtonClass[\s\S]*after:-inset-y-1\.5/);
  assert.match(searchResultsSource, /data-touch="compact"[\s\S]*className=\{trendResultActionButtonClass\}/);
  assert.match(searchResultsSource, /data-touch="compact"[\s\S]*variant="secondary"[\s\S]*className=\{resultActionButtonClass\}/);
  assert.doesNotMatch(searchResultsSource, /const resultActionControlClass/);
});

test("search result metrics stay compact below the CV row without inflating the action rail", () => {
  assert.match(searchResultsSource, /<CardContent className="relative flex min-w-0 flex-col gap-2/);
  assert.match(searchResultsSource, /flex min-w-0 flex-nowrap items-center gap-x-2 text-xs sm:gap-x-3/);
  assert.match(searchResultsSource, /min-w-0 whitespace-nowrap font-medium tabular-nums/);
  const metricTypographyStart = searchResultsSource.indexOf('flex min-w-0 flex-nowrap items-center gap-x-2 text-xs');
  const metricTypographyEnd = searchResultsSource.indexOf('{metricsFailed ? (', metricTypographyStart);
  assert.notEqual(metricTypographyStart, -1);
  assert.notEqual(metricTypographyEnd, -1);
  assert.doesNotMatch(searchResultsSource.slice(metricTypographyStart, metricTypographyEnd), /text-\[0\.7rem\]|sm:text-sm/);
  assert.equal(searchResultsSource.match(/text-xs leading-5 text-muted-foreground/g)?.length ?? 0, 3);
  assert.doesNotMatch(searchResultsSource, /grid min-w-0 grid-cols-3 items-center/);

  const cvRowIndex = searchResultsSource.indexOf('aria-label="主要CV"');
  const metricsRowIndex = searchResultsSource.indexOf('flex min-w-0 flex-nowrap items-center gap-x-2', cvRowIndex);
  assert.ok(metricsRowIndex > cvRowIndex, "metrics should render immediately after the top information grid");
});

test("search card selection covers non-action card space while selected cards gain a strong blue border", () => {
  assert.match(searchResultsSource, /data-selected=\{item\.checked \? "true" : "false"\}/);
  assert.match(searchResultsSource, /item\.checked \? "border-2 border-primary" : "border-border"/);
  assert.match(searchResultsSource, /aria-label=\{`\$\{item\.checked \? "取消选择" : "选择"\}\$\{item\.name\}`\}/);
  assert.match(searchResultsSource, /aria-pressed=\{Boolean\(item\.checked\)\}/);
  assert.match(searchResultsSource, /event\.target\.closest\("button, a, input, label, select, textarea, \[role='menuitem'\], \[role='switch'\], \[data-search-card-actions\]"\)/);
  assert.match(searchResultsSource, /className="pointer-events-none absolute inset-0 z-0 rounded-\[inherit\]/);
  assert.equal(searchResultsSource.match(/onClick=\{\(\) => updateResultChecked\(item\.id, !item\.checked\)\}/g)?.length ?? 0, 1);
  assert.doesNotMatch(searchResultsSource, /<Checkbox aria-label=\{`选择\$\{item\.name\}`\}/);
  assert.match(searchResultsSource, /grid-cols-\[6rem_minmax\(0,1fr\)\] items-start/);
  assert.match(searchResultsSource, /relative size-24 shrink-0 self-center overflow-hidden/);
  assert.doesNotMatch(searchResultsSource, /grid-cols-\[5rem_minmax\(0,1fr\)\]|lg:size-\[6rem\]/);
});

test("search result card gives metadata full width and moves all actions beside the metrics", () => {
  const titleSelectionStart = searchResultsSource.indexOf('aria-pressed={Boolean(item.checked)}');
  const titleStart = searchResultsSource.indexOf('<SearchResultTitle', titleSelectionStart);
  const metadataStart = searchResultsSource.indexOf('<div data-search-card-metadata className="min-w-0">', titleStart);
  const actionStart = searchResultsSource.indexOf('data-search-card-actions', metadataStart);
  assert.notEqual(titleSelectionStart, -1, "search card should expose an accessible selection control");
  assert.notEqual(titleStart, -1, "search result title should remain above metadata");
  assert.notEqual(metadataStart, -1, "search result metadata should use its complete content width");
  assert.ok(actionStart > metadataStart, "search result actions should move below metadata beside the metrics");
  assert.match(searchResultsSource.slice(titleStart, metadataStart), /titleClassName=\{getTitleClassName\(item\.name\)\}/);
  assert.match(searchResultsSource, /function SearchResultTitle\(/);
  assert.match(searchResultsSource, /className=\{cn\("min-w-0", hasTags \? "block overflow-hidden" : "line-clamp-2"\)\}/);
  assert.doesNotMatch(searchResultsSource, /<span className="line-clamp-2 min-w-0">/);
  assert.match(searchResultsSource, /data-search-card-title-tags className="ml-1\.5 inline-flex shrink-0 items-center gap-1 whitespace-nowrap align-middle"/);
  assert.match(searchResultsSource, /fitsWithinTwoLines/);
  assert.match(searchResultsSource, /new ResizeObserver\(scheduleUpdate\)/);
  assert.doesNotMatch(searchResultsSource, /data-search-card-title className="flex min-w-0/);
  assert.doesNotMatch(searchResultsSource, /data-search-card-metadata className="relative min-w-0 pr-/);
  assert.doesNotMatch(searchResultsSource, /absolute right-0 top-1\/2 flex shrink-0 -translate-y-1\/2 flex-col/);
  const actionEnd = searchResultsSource.indexOf('</DropdownMenu>', actionStart);
  assert.notEqual(actionEnd, -1, "search result action row should end after the more menu");
  const actionSource = searchResultsSource.slice(actionStart, actionEnd);

  const importIndex = actionSource.indexOf("<ImportIcon");
  const selectAllIndex = actionSource.indexOf(">全选</span>");
  const paidIndex = actionSource.indexOf(">付费</span>");
  const trendIndex = actionSource.indexOf("<TrendingUpIcon");
  const paidIdIndex = actionSource.indexOf("<UserSearchIcon");
  const moreIndex = actionSource.indexOf("<MoreHorizontalIcon");
  const favoriteIndex = actionSource.indexOf("<StarIcon");
  const compareIndex = actionSource.indexOf("<ArrowLeftRightIcon");
  const revenueIndex = actionSource.indexOf("<HandCoinsIcon");
  const listenIndex = actionSource.indexOf("<PlatformDramaLink");
  assert.doesNotMatch(actionSource, /<Switch|<Checkbox/, "card actions should use compact buttons instead of switches or checkboxes");
  assert.ok(importIndex >= 0, "import action should start the action row");
  assert.ok(selectAllIndex > importIndex, "select-all should follow import after a drama is imported");
  assert.ok(paidIndex > selectAllIndex, "paid selection should follow select-all");
  assert.ok(trendIndex > paidIndex, "trend should follow selection controls");
  assert.ok(paidIdIndex > trendIndex, "paid ID should follow trend");
  assert.ok(moreIndex > paidIdIndex, "more should finish the visible action row");
  assert.ok(favoriteIndex > moreIndex, "favorite should live inside the more menu");
  assert.ok(compareIndex > favoriteIndex, "compare should follow favorite in the more menu");
  assert.ok(revenueIndex > compareIndex, "revenue should follow compare in the more menu");
  assert.ok(listenIndex > revenueIndex, "listen jump should be the last more-menu action");
  assert.match(actionSource, /data-touch="compact"/);
  assert.match(actionSource, /variant="outline"[\s\S]*MoreHorizontalIcon/);
  assert.doesNotMatch(searchResultsSource.slice(titleStart, actionEnd), /<Separator|border-b|border-t/);
});

test("ongoing and rank cards share the rank watermark while favorites live in more", () => {
  assert.match(rankBadgeSource, /export function RankWatermark\(\{ rank/);
  assert.match(rankBadgeSource, /<span className="sr-only">第\{rank\}名<\/span>/);
  assert.match(rankBadgeSource, /placement === "row"[\s\S]*right-3 top-2[\s\S]*rank-watermark[\s\S]*\{rank\}/);
  assert.match(rankBadgeSource, /font-bold leading-none tabular-nums/);
  assert.match(indexCssSource, /@import "@fontsource-variable\/geist-mono\/wght-italic\.css"/);
  assert.match(indexCssSource, /\.rank-watermark \{[\s\S]*font-family: "Geist Mono Variable"[\s\S]*font-style: italic;[\s\S]*font-weight: 700;/);
  assert.match(packageSource, /"@fontsource-variable\/geist-mono": "\^5\.3\.0"/);
  assert.doesNotMatch(packageSource, /@fontsource\/kalam/);
  assert.match(rankBadgeSource, /rankWatermarkClassNames = \{[\s\S]*--rank-gold[\s\S]*--rank-silver[\s\S]*--rank-bronze/);
  assert.doesNotMatch(ongoingPanelSource, /<RankBadge rank=\{rank\}/);
  assert.match(ongoingPanelSource, /<RankWatermark rank=\{rank\} \/>/);
  assert.match(ranksPanelSource, /<RankWatermark rank=\{item\.rank\} \/>/);
  assert.match(ongoingPanelSource, /<DropdownMenuItem disabled=\{favoriteActionsDisabled\} onSelect=\{toggleFavorite\}>[\s\S]*<StarIcon/);
  assert.match(ranksPanelSource, /<DropdownMenuItem disabled=\{favoriteActionsDisabled\} onSelect=\{toggleFavorite\}>[\s\S]*<StarIcon/);
  assert.doesNotMatch(ranksPanelSource, /<RankBadge rank=\{item\.rank\}/);
});

test("Missevan peak rank cards do not expose favorite actions", () => {
  assert.match(
    ranksPanelSource,
    /const canToggleFavorite = !isMissevanPeak && Boolean\(favoriteDramaId\)/,
    "Missevan peak rank cards should not allow favorites because they are aggregate trend entries"
  );
  assert.match(
    ranksPanelSource,
    /if \(!canToggleFavorite\) return;/,
    "rank favorite handler should no-op for peak aggregate cards"
  );
  assert.match(
    ranksPanelSource,
    /isMissevanPeak \? <PeakRankFourthRow[\s\S]*: \([\s\S]*renderNormalActions/,
    "peak aggregate cards should not render the normal more menu"
  );
});

test("web navigation keeps platform drawer roots and favorites with statistics label", () => {
  const platformStart = toolViewSource.indexOf("const webPlatforms = [");
  assert.notEqual(platformStart, -1, "web platform list should exist");
  const platformEnd = toolViewSource.indexOf("];", platformStart);
  assert.notEqual(platformEnd, -1, "web platform list should end before semicolon");
  const platformSource = toolViewSource.slice(platformStart, platformEnd);

  assert.match(navigationSource, /CalculatorIcon/);
  assert.match(navigationSource, /search: CalculatorIcon/);
  assert.match(navigationSource, /favorites: StarIcon/);
  assert.match(platformSource, /\{ key: "search", label: "计算与统计" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "search", label: "搜索" \}/);
  assert.match(platformSource, /\{ key: "missevan", label: "猫耳" \}/);
  assert.match(platformSource, /\{ key: "manbo", label: "漫播" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "ongoing", label: "更新" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "ranks", label: "榜单" \}/);
  assert.match(platformSource, /\{ key: "favorites", label: "收藏" \}/);
});

test("tool routes default to the new home view", () => {
  assert.match(appUtilsSource, /return desktopApp\s*\?\s*\["search"\]\s*:\s*\["home", "search", "cv", "ongoing", "ranks", "favorites", "feedback"\]/);
  assert.match(appUtilsSource, /const defaultView = options\?\.desktopApp \? "search" : "home"/);
  assert.match(appUtilsSource, /if \(nextState\.view === "home"\) \{\s*params\.delete\(TOOL_ROUTE_QUERY_PARAMS\.view\);/);
  assert.match(appUtilsSource, /else if \(nextState\.view === "ongoing"\) \{\s*params\.set\(TOOL_ROUTE_QUERY_PARAMS\.view, "ongoing"\);/);
});

test("home navigation appears before statistics on web only and uses the House icon", () => {
  const webStart = toolViewSource.indexOf("const webPlatforms = [");
  const webEnd = toolViewSource.indexOf("];", webStart);
  const desktopStart = toolViewSource.indexOf("const desktopPlatforms = [");
  const desktopEnd = toolViewSource.indexOf("];", desktopStart);
  assert.notEqual(webStart, -1, "web platform list should exist");
  assert.notEqual(desktopStart, -1, "desktop platform list should exist");

  const webSource = toolViewSource.slice(webStart, webEnd);
  const desktopSource = toolViewSource.slice(desktopStart, desktopEnd);

  assert.match(navigationSource, /HouseIcon/);
  assert.match(navigationSource, /home: HouseIcon/);
  assert.ok(webSource.indexOf('{ key: "home", label: "首页" }') < webSource.indexOf('{ key: "search", label: "计算与统计" }'));
  assert.doesNotMatch(desktopSource, /\{ key: "home", label: "首页" \}/);
  assert.match(toolViewSource, /<HomeView[\s\S]*onNavigateRoute=\{navigateHomeRoute\}/);
  assert.match(toolViewSource, /function openHomeFromHeader\(\)/);
  assert.doesNotMatch(toolViewSource, /function openSearchHomeFromHeader\(\)/);
});

test("home view reuses ranks and ongoing data clients", () => {
  assert.match(ongoingDataSource, /export async function fetchOngoingData/);
  assert.match(ongoingDataSource, /export function getCachedOngoingData/);
  assert.match(ongoingPanelSource, /from "@\/app\/ongoingData"/);
  assert.match(homeViewSource, /from "@\/app\/ongoingData"/);
  assert.match(homeViewSource, /from "@\/app\/ranksData"/);
  assert.doesNotMatch(homeViewSource, /fetch\(buildVersionedUrl\(`?\/ongoing/);
  assert.doesNotMatch(homeViewSource, /fetch\(buildVersionedUrl\(`?\/ranks/);
});

test("home view maps requested sections and see-more routes", () => {
  assert.match(homeViewSource, /HOME_RANK_CONFIG/);
  assert.match(homeViewSource, /categoryKey: "new"[\s\S]*rankKey: "new_daily"/);
  assert.match(homeViewSource, /categoryKey: "popular"[\s\S]*rankKey: "popular_weekly"/);
  assert.match(homeViewSource, /categoryKey: "bestseller"[\s\S]*rankKey: "bestseller_weekly"/);
  assert.match(homeViewSource, /categoryKey: "box_office"[\s\S]*rankKey: "box_office_total"/);
  assert.match(homeViewSource, /categoryKey: "diamond"[\s\S]*rankKey: "diamond_monthly"/);
  assert.match(homeViewSource, /猫耳巅峰榜[\s\S]*猫耳7日飙升榜/);
  assert.match(homeViewSource, /漫播巅峰榜[\s\S]*漫播7日飙升榜/);
  assert.match(homeViewSource, /categoryKey: "growth"[\s\S]*rankKey: "growth_weekly"/);
  for (const category of ["total", "paid", "labor"]) {
    assert.ok(homeViewSource.includes('categoryKey: "' + category + '", rankKey: "combined"'));
  }
  assert.match(homeViewSource, /categoryKey: "partner", rankKey: "workCount"/);
  assert.match(homeViewSource, /metric: "playback"/);
  assert.match(homeViewSource, /onNavigateRoute\(\{\s*view: "ongoing",\s*platform,\s*metric: "playback"/);
  assert.match(homeViewSource, /sortOngoingItemsByWindowDelta\(ongoingByPlatform\.missevan\?\.items \|\| \[\], "7d"\)/);
  assert.match(homeViewSource, /sortOngoingItemsByWindowDelta\(ongoingByPlatform\.manbo\?\.items \|\| \[\], "7d"\)/);
  assert.match(homeViewSource, /onNavigateRoute\(\{\s*view: "ranks",\s*platform,\s*category: rankConfig\.categoryKey,\s*rank: rankConfig\.rankKey/);
});

test("home single-drama titles preview metrics while series titles retain direct navigation", () => {
  const ongoingItemStart = homeViewSource.indexOf("function OngoingMiniItem");
  const ongoingItemEnd = homeViewSource.indexOf("function OngoingPlatformList", ongoingItemStart);
  const rankItemStart = homeViewSource.indexOf("function RankDramaItem");
  const rankItemEnd = homeViewSource.indexOf("function RankCvItem", rankItemStart);

  assert.notEqual(ongoingItemStart, -1, "home ongoing item should exist");
  assert.notEqual(ongoingItemEnd, -1, "home ongoing item end marker should exist");
  assert.notEqual(rankItemStart, -1, "home rank item should exist");
  assert.notEqual(rankItemEnd, -1, "home rank item end marker should exist");

  const ongoingItemSource = homeViewSource.slice(ongoingItemStart, ongoingItemEnd);
  const rankItemSource = homeViewSource.slice(rankItemStart, rankItemEnd);

  assert.match(toolViewSource, /<HomeView[\s\S]*onOpenSearchResult=\{openDramaInSearch\}/);
  assert.match(homeViewSource, /export function HomeView\(\{[\s\S]*onOpenSearchResult[\s\S]*\}\)/);
  assert.match(ongoingItemSource, /function OngoingMiniItem\(\{[\s\S]*onOpenSearchResult,[\s\S]*featured = false/);
  assert.match(ongoingItemSource, /usageAction: options\.suppressUsageLog \? undefined : "ongoing_open_search_result"/);
  assert.match(ongoingItemSource, /usageSource: "homeview"/);
  assert.match(ongoingItemSource, /<DramaMetricsPreview[\s\S]*source="homeview"[\s\S]*onEnterStatistics=\{\(\) => openSearchResult\(\{ suppressUsageLog: true \}\)\}/);
  assert.match(rankItemSource, /function RankDramaItem\(\{[\s\S]*item,[\s\S]*platform,[\s\S]*onOpenSearchResult/);
  assert.match(rankItemSource, /const searchDramaIds = isMissevanPeak[\s\S]*item\.drama_ids[\s\S]*\[item\.id\]/);
  assert.match(rankItemSource, /usageAction: options\.suppressUsageLog \? undefined : "ranks_open_search_result"/);
  assert.match(rankItemSource, /usageSource: "homeview"/);
  assert.match(rankItemSource, /onClick=\{isMissevanPeak \? openSearchResult : undefined\}/);
  assert.match(rankItemSource, /isMissevanPeak \? titleButton : \([\s\S]*<DramaMetricsPreview/);
  assert.match(homeViewSource, /onOpenSearchResult=\{onOpenSearchResult\}/);
  assert.match(homeViewSource, /underline underline-offset-4 hover:text-primary/);
  assert.match(homeViewSource, /className="line-clamp-1 rounded-sm text-left text-sm font-semibold! leading-5 text-foreground underline underline-offset-4 hover:text-primary/);
});

test("home title and trend logs keep homeview while CV rank links use ranks", () => {
  assert.match(homeViewSource, /usageSource: "homeview"/);
  assert.match(homeViewSource, /logRankTrendOpen\(\{[\s\S]*source: "homeview"/);
  assert.match(homeViewSource, /logRankTrendOpen\(\{[\s\S]*name: item\?\.name/);
  assert.match(homeViewSource, /onOpenCv\?\.\([\s\S]*source: "ranks"/);
  assert.match(homeViewSource, /profileId: buildCvRankProfileId\(platform, item\)/);
  assert.match(serverSource, /export function buildTrendOpenUsageLog/);
  assert.match(serverSource, /platform === "cv" && \["cv", "cv-paid", "cv-series-count"\]\.includes\(rankKey\)/);
  assert.match(serverSource, /if \(action === "trend"\) \{[\s\S]*buildTrendOpenUsageLog\(payload\)[\s\S]*await writeUsageLog\(entry\)/);
});

test("home compact more menus reuse rank actions with homeview logging", () => {
  const menuStart = homeViewSource.indexOf("function HomeMoreMenu");
  const menuEnd = homeViewSource.indexOf("function OngoingMiniItem", menuStart);
  const menuSource = homeViewSource.slice(menuStart, menuEnd);
  assert.ok(menuStart >= 0 && menuEnd > menuStart);
  const trendIndex = menuSource.indexOf("<TrendingUpIcon");
  const compareIndex = menuSource.indexOf("<ArrowLeftRightIcon");
  const favoriteIndex = menuSource.indexOf("<StarIcon");
  const paidIdIndex = menuSource.indexOf("<UserSearchIcon");
  const revenueIndex = menuSource.indexOf("<HandCoinsIcon");
  const listenIndex = menuSource.indexOf("<PlatformDramaLink");
  assert.ok(trendIndex >= 0 && compareIndex > trendIndex);
  assert.ok(favoriteIndex > compareIndex && paidIdIndex > favoriteIndex);
  assert.ok(revenueIndex > paidIdIndex && listenIndex > revenueIndex);
  assert.match(menuSource, /kind === "drama"/);
  assert.match(menuSource, /<DropdownMenuItem[^>]*onSelect=\{addCompareItem\}[\s\S]*对比/);
  assert.match(menuSource, /source: "homeview", success: true/);
  assert.match(menuSource, /source="homeview"/);
  assert.match(menuSource, /const opened = await openSearchResult\(\{ suppressUsageLog: true \}\);[\s\S]*if \(!opened\) return;/);
  assert.match(menuSource, /source: `\$\{dramaId\}payID`/);
  assert.match(menuSource, /source: `\$\{dramaId\}earn`/);
  assert.match(homeViewSource, /homeMoreButtonClassName[\s\S]*h-8 min-h-8 min-w-11[\s\S]*after:-inset-y-1\.5/);
  assert.match(homeViewSource, /homeMoreButtonClassName[\s\S]*border-0 bg-transparent[\s\S]*hover:bg-accent/);
  assert.match(menuSource, /variant="ghost"[\s\S]*homeMoreButtonClassName/);
  assert.match(menuSource, /overlay = false[\s\S]*overlay \? "absolute right-0 top-1\/2 -translate-y-1\/2[\s\S]*"relative ml-auto/);
  assert.match(homeViewSource, /home-editorial-update-meta[\s\S]*rankKey="ongoing"[\s\S]*overlay/);
  assert.match(homeViewSource, /relative mt-0\.5 flex min-w-0 flex-wrap items-center[\s\S]*pr-12[\s\S]*kind=\{isMissevanPeak \? "peak" : "drama"\}[\s\S]*overlay/);
  assert.match(indexCssSource, /\.home-editorial-update-meta \{[\s\S]*position: relative;[\s\S]*padding-right: 3rem;/);
  assert.match(toolViewSource, /<HomeView[\s\S]*favoriteKeys=\{favoriteKeySet\}[\s\S]*onAddCompareItem=\{addDramaToCompareBasket\}[\s\S]*onStartDramaPaidIdStatistics=\{startDramaPaidIdStatistics\}[\s\S]*onStartRevenueEstimate=\{startRevenueEstimate\}/);
});

test("home section subtitles show platform, growth periods, and shared rank refresh times", () => {
  const ongoingListStart = homeViewSource.indexOf("function OngoingPlatformList");
  const ongoingListEnd = homeViewSource.indexOf("function RankDramaItem", ongoingListStart);
  const rankCardStart = homeViewSource.indexOf("function HomeRankCard");
  const rankCardEnd = homeViewSource.indexOf("export function HomeView", rankCardStart);

  assert.notEqual(ongoingListStart, -1, "home ongoing platform list should exist");
  assert.notEqual(ongoingListEnd, -1, "home ongoing platform list end marker should exist");
  assert.notEqual(rankCardStart, -1, "home rank card should exist");
  assert.notEqual(rankCardEnd, -1, "home rank card end marker should exist");

  const ongoingListSource = homeViewSource.slice(ongoingListStart, ongoingListEnd);
  const rankCardSource = homeViewSource.slice(rankCardStart, rankCardEnd);

  assert.match(homeViewSource, /formatDeviceDateTime,/);
  assert.match(homeViewSource, /formatPlainNumber,/);
  assert.match(homeViewSource, /getBackendVersionFromResponse,/);
  assert.match(homeViewSource, /from "@\/app\/app-utils"/);
  assert.match(homeViewSource, /function formatHomeUpdatedLabel\(value\)/);
  assert.match(homeViewSource, /return `\$\{formatDeviceDateTime\(date\)\} 更新`/);
  assert.match(homeViewSource, /function formatHomeStatisticsPeriod\(period\)/);
  assert.match(ongoingListSource, /function OngoingPlatformList\(\{[\s\S]*platform,[\s\S]*items,[\s\S]*updatedAt,/);
  assert.match(ongoingListSource, /inline-flex shrink-0 items-center gap-2 whitespace-nowrap/);
  assert.match(ongoingListSource, /home-editorial-updated-at/);
  assert.match(ongoingListSource, /\{formatHomeUpdatedLabel\(updatedAt\)\}/);
  assert.match(homeViewSource, /updatedAt=\{ongoingByPlatform\.missevan\?\.updatedAt\}/);
  assert.match(homeViewSource, /updatedAt=\{ongoingByPlatform\.manbo\?\.updatedAt\}/);
  assert.match(rankCardSource, /function HomeRankCard\(\{[\s\S]*platform,[\s\S]*rankConfig,[\s\S]*updatedAt,/);
  assert.match(rankCardSource, /home-editorial-updated-at/);
  assert.match(rankCardSource, /rankConfig\.categoryKey === "growth"[\s\S]*formatHomeStatisticsPeriod\(rank\?\.statisticsPeriod\)/);
  assert.match(rankCardSource, /\{statisticsPeriodText\}[\s\S]*formatHomeUpdatedLabel\(updatedAt\)/);
  assert.doesNotMatch(rankCardSource, /统计区间：/);
  assert.match(rankCardSource, /\{formatHomeUpdatedLabel\(updatedAt\)\}/);
  assert.match(ranksDataSource, /export function resolveRankRefreshAt\(rankData, categoryKey, rank\)/);
  assert.match(ranksDataSource, /categoryKey === "cv"[\s\S]*rankData\?\.cvSummary\?\.updatedAt \|\| rank\?\.fetchedAt[\s\S]*rankData\?\.updatedAt/);
  assert.match(homeViewSource, /updatedAt=\{resolveRankRefreshAt\(rankData, rankConfig\.categoryKey, rank\)\}/);
  assert.match(ranksPanelSource, /const rankRefreshAt = resolveRankRefreshAt\(rankData, category\?\.key, activeRank\)/);
  assert.doesNotMatch(homeViewSource, /rankData\?\.meta\?\.(?:normal|cv)\?\.publishedAt/);
  assert.doesNotMatch(homeViewSource, /未知更新/);
});

test("home view keeps see-more links below lists instead of top-right actions", () => {
  assert.match(homeViewSource, /title="一周内更新"/);
  assert.match(homeViewSource, /title="榜单速览"/);
  assert.match(homeViewSource, /ariaLabel=\{`查看更多\$\{platformMeta\[platform\]\.label\}一周内更新`\}/);
  assert.match(homeViewSource, /ariaLabel=\{`\$\{isCvRank \? "查看完整" : "查看更多"\}\$\{rankConfig\.title\}`\}/);
  assert.match(homeViewSource, /text-sm!/);
  assert.doesNotMatch(homeViewSource, /查看全部/);
  assert.doesNotMatch(homeViewSource, /absolute right-.*查看更多/);
});

test("home view displays the platform glyph on rank card headings", () => {
  assert.match(homeViewSource, /CalendarClockIcon/);
  assert.match(homeViewSource, /ChartNoAxesColumnIcon/);
  assert.doesNotMatch(homeViewSource, /CalendarSyncIcon/);
  assert.doesNotMatch(homeViewSource, /SignalHighIcon/);
  assert.match(homeViewSource, /sectionIcon=\{CalendarClockIcon\}/);
  assert.match(homeViewSource, /sectionIcon=\{ChartNoAxesColumnIcon\}/);
  assert.doesNotMatch(homeViewSource, />0[12]</);
  assert.doesNotMatch(homeViewSource, /titleSize="compact"/);
  assert.doesNotMatch(homeViewSource, /titleSize="dense"/);
  assert.match(homeViewSource, /<h3[^>]*data-platform=\{platform\}[^>]*>\s*<PlatformGlyph platform=\{platform\} tone="inherit" \/>/);
  assert.doesNotMatch(homeViewSource, /ariaLabel="选择榜单平台"/);
  assert.match(homeViewSource, /text-sm!/);
  assert.doesNotMatch(homeViewSource, /text-shadow:0_1px_6px_color-mix/);
});

test("home update and rank sections use editorial responsive layouts", () => {
  assert.match(homeViewSource, /RefreshCwIcon/);
  assert.match(homeViewSource, /getViewCountValue/);
  assert.match(homeViewSource, /getOngoingMetricDisplay\(\{\s*currentValue: getViewCountValue\(item\),\s*metricKey: "view_count",\s*windowMetric: item\?\.windows\?\.\["7d"\]\?\.metrics\?\.view_count/);
  assert.match(homeViewSource, /ongoingCounts/);
  assert.match(homeViewSource, /ongoingCounts\.missevan/);
  assert.match(homeViewSource, /ongoingCounts\.manbo/);
  assert.match(homeViewSource, /function OngoingPlatformList\(\{[\s\S]*platform,[\s\S]*items,[\s\S]*onOpenSearchResult,[\s\S]*onOpenTrend/);
  assert.match(homeViewSource, /<PlatformTabLabel platform=\{platform\} \/>[\s\S]*\{totalCount\}/);
  assert.match(homeViewSource, /const \[featuredItem, \.\.\.compactItems\] = items/);
  assert.match(homeViewSource, /featured=\{true\}/);
  assert.match(homeViewSource, /compactItems\.map/);
  assert.doesNotMatch(homeViewSource, /selectedOngoingPlatform/);
  assert.doesNotMatch(homeViewSource, /ariaLabel="选择更新平台"/);
  assert.match(homeViewSource, /home-editorial-updates-grid/);
  assert.match(homeViewSource, /Object\.entries\(HOME_RANK_CONFIG\)\.map\(\(\[platform, rankConfigs\], index\) => \(\s*<HomeRankCarousel/);
  assert.match(homeViewSource, /<CarouselContent className="-ml-\[12px\]">\{children\(onOverlayOpenChange\)\}<\/CarouselContent>/);
  assert.match(homeViewSource, /<HomeRankCarousel[\s\S]*<CarouselItem/);
  assert.match(homeViewSource, /className="home-editorial-ranks-layout">\s*\{Object\.entries\(HOME_RANK_CONFIG\)/);
  assert.match(homeViewSource, /home-editorial-rank-card/);
  assert.doesNotMatch(homeViewSource, /home-editorial-ranks-grid/);
  assert.doesNotMatch(homeViewSource, /data-featured=/);
  assert.doesNotMatch(indexCssSource, /\.home-editorial-rank-slot\[data-featured=/);
  assert.match(homeViewSource, /title: "播放总榜", categoryKey: "total"/);
});

test("home rank carousel uses the shared Embla composition without replacing shared buttons", () => {
  assert.match(homeViewSource, /from "@\/components\/ui\/carousel"/);
  assert.match(carouselSource, /useEmblaCarousel from "embla-carousel-react"/);
  assert.match(carouselSource, /role="region"/);
  assert.match(carouselSource, /aria-roledescription="carousel"/);
  assert.match(carouselSource, /event\.key === "ArrowLeft"/);
  assert.match(carouselSource, /event\.key === "ArrowRight"/);
  assert.match(carouselSource, /disabled=\{!canScrollPrev\}/);
  assert.match(carouselSource, /disabled=\{!canScrollNext\}/);
  assert.match(packageSource, /"embla-carousel-react"/);
});

test("home rank carousels show two cards only when stacked and keep their centered overlay controls", () => {
  const rankCardCss = indexCssSource.match(/\.home-editorial-rank-card \{[^}]*\}/)?.[0] ?? "";

  assert.match(homeViewSource, /<CarouselContent className="-ml-\[12px\]">/);
  assert.match(homeViewSource, /<CarouselItem[\s\S]*className="home-editorial-rank-slide flex pl-\[12px\]"/);
  assert.match(indexCssSource, /\.home-editorial-ranks-section \{\s*container: home-ranks \/ inline-size;/);
  assert.match(indexCssSource, /\.home-editorial-ranks-layout \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(indexCssSource, /@container home-ranks \(652px <= width < 992px\) \{\s*\.home-editorial-rank-slide \{\s*flex-basis: 50%;/);
  assert.match(indexCssSource, /@container home-ranks \(width >= 992px\) \{\s*\.home-editorial-ranks-layout \{\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
  assert.doesNotMatch(homeViewSource, /sm:pl-4/);
  assert.match(homeViewSource, /<CarouselPrevious className="left-2" aria-label=/);
  assert.match(homeViewSource, /<CarouselNext className="right-2" aria-label=/);
  assert.doesNotMatch(homeViewSource, /sm:-left-|lg:-left-|sm:-right-|lg:-right-/);
  assert.match(rankCardCss, /width: 100%;/);
});

test("home update cards show three items without a scroll region", () => {
  assert.doesNotMatch(homeViewSource, /HOME_ONGOING_LIMIT/);
  const ongoingItemsStart = homeViewSource.indexOf("const ongoingItems = useMemo");
  const ongoingItemsEnd = homeViewSource.indexOf("const ongoingCounts = useMemo", ongoingItemsStart);
  const ongoingItemsSource = homeViewSource.slice(ongoingItemsStart, ongoingItemsEnd);
  assert.equal(
    ongoingItemsSource.match(/slice\(0, 3\)/g)?.length ?? 0,
    2
  );

  const updateListCss = indexCssSource.match(/\.home-editorial-update-list \{[^}]*\}/)?.[0] ?? "";
  assert.match(updateListCss, /min-height: 15\.75rem;/);
  assert.match(updateListCss, /flex: 1;/);
  assert.doesNotMatch(
    updateListCss,
    /(?:height: 2[34]\.\d+rem|overflow-y: auto|overscroll-behavior-y: contain|scrollbar-width: thin)/
  );
});

test("home section hints stay intact and wrap as complete units", () => {
  assert.match(
    homeViewSource,
    /function SectionHeader\(\{ title, description, sectionIcon: SectionIcon \}\)/
  );
  assert.match(
    homeViewSource,
    /<div className="home-editorial-section-title">[\s\S]*<h2>\{title\}<\/h2>[\s\S]*<\/div>/
  );
  assert.doesNotMatch(homeViewSource, /<span className="home-editorial-section-title">/);
  assert.match(
    homeViewSource,
    /\{description \? <p className="home-editorial-section-note">\{description\}<\/p> : null\}/
  );
  assert.match(
    homeViewSource,
    /title="一周内更新"[\s\S]*description="按近七日播放量增量排列"/
  );
  assert.doesNotMatch(homeViewSource, /点击封面可查看趋势/);
  assert.doesNotMatch(homeViewSource, /<p>按近七日播放增量排列<\/p>/);
  assert.match(
    indexCssSource,
    /\.home-editorial-section-heading \{[\s\S]*align-items: flex-end;[\s\S]*flex-wrap: wrap;/
  );
  assert.match(
    indexCssSource,
    /\.home-editorial-section-title \{[\s\S]*align-items: center;/
  );
  assert.match(
    indexCssSource,
    /\.home-editorial-section-note \{[\s\S]*flex: none;[\s\S]*white-space: nowrap;/
  );
  assert.doesNotMatch(
    indexCssSource,
    /\.home-editorial-section-note \{[\s\S]*text-overflow: ellipsis;/
  );
});

test("home rank previews keep titles compact and expose formatted playback context", () => {
  const dramaItemStart = homeViewSource.indexOf("function RankDramaItem");
  const cvItemStart = homeViewSource.indexOf("function RankCvItem", dramaItemStart);
  const cvItemEnd = homeViewSource.indexOf("function HomeRankCard", cvItemStart);

  assert.notEqual(dramaItemStart, -1, "home drama rank item should exist");
  assert.notEqual(cvItemStart, -1, "home CV rank item should exist");
  assert.notEqual(cvItemEnd, -1, "home CV rank item end marker should exist");

  const dramaItemSource = homeViewSource.slice(dramaItemStart, cvItemStart);
  const cvItemSource = homeViewSource.slice(cvItemStart, cvItemEnd);

  assert.match(homeViewSource, /formatRankCompactCount,[\s\S]*from "@\/app\/app-utils"/);
  assert.match(
    homeViewSource,
    /const homeRankItemTitleClassName =\s*"min-w-0 truncate whitespace-nowrap text-base! font-semibold! leading-6! text-foreground"/
  );
  assert.match(
    dramaItemSource,
    /className=\{`\$\{homeRankItemTitleClassName\} block w-full rounded-sm text-left underline underline-offset-4/
  );
  assert.match(dramaItemSource, /className=\{`\$\{homeRankItemTitleClassName\} w-full`\}/);
  assert.match(dramaItemSource, /formatRankCompactCount\(getViewCountValue\(item\)\)/);
  assert.match(dramaItemSource, /<PlayCircleIcon[\s\S]*tabular-nums/);
  assert.match(homeViewSource, /function getHomeCvWorksPreviewText\(works\)/);
  assert.match(homeViewSource, /titles\.map\(\(title\) => `《\$\{title\}》`\)\.join\(""\)/);
  assert.match(dramaItemSource, /<MicIcon[\s\S]*className="min-w-0 break-words"/);
  assert.doesNotMatch(
    dramaItemSource.slice(dramaItemSource.indexOf("<MicIcon"), dramaItemSource.indexOf("<PlayCircleIcon")),
    /truncate|whitespace-nowrap/
  );
  assert.doesNotMatch(dramaItemSource.slice(dramaItemSource.indexOf("<PlayCircleIcon")), /truncate|whitespace-nowrap/);
  assert.match(cvItemSource, /break-words[^"]*text-base! font-semibold! leading-6! text-foreground/);
  assert.doesNotMatch(cvItemSource, /className=\{homeRankItemTitleClassName\}/);
  assert.doesNotMatch(cvItemSource, /whitespace-nowrap/);
  assert.match(cvItemSource, /underline underline-offset-4/);
  assert.match(cvItemSource, /formatRankCompactCount\(item\.totalViewCount\)/);
  assert.match(cvItemSource, /getHomeCvWorksPreviewText\(item\.topSeries \|\| item\.topWorks \|\| item\.works\)/);
  assert.match(cvItemSource, /className="[^"]*line-clamp-2[^"]*" title=\{topWorksText\}/);
  assert.doesNotMatch(cvItemSource, /\btruncate\b/);
  assert.doesNotMatch(cvItemSource, /formatCompactCount\(item\?\.totalViewCount\)/);
});

test("home view uses stable skeletons only when no cached content is available", () => {
  assert.match(homeViewSource, /function HomeSkeleton\(\)/);
  assert.match(homeViewSource, /const hasVisibleContent = Boolean/);
  assert.match(homeViewSource, /isLoading && !hasVisibleContent \? <HomeSkeleton \/> : null/);
  assert.match(homeViewSource, /aria-busy=\{isLoading\}/);
});

test("home editorial palette consumes the project-wide semantic roles", () => {
  assert.match(indexCssSource, /--home-paper: var\(--surface-subtle\)/);
  assert.match(indexCssSource, /--home-paper-strong: var\(--card\)/);
  assert.match(indexCssSource, /--home-ink: var\(--foreground\)/);
  assert.match(indexCssSource, /--home-muted: var\(--muted-foreground\)/);
  assert.match(indexCssSource, /--home-accent: var\(--primary\)/);
  assert.match(indexCssSource, /--home-warm: var\(--accent-warm\)/);
  assert.match(indexCssSource, /--home-success: var\(--accent-success\)/);
  assert.match(indexCssSource, /\.home-editorial-updates-grid > \.home-editorial-platform:nth-child\(2\)[\s\S]*--home-accent: var\(--home-warm\)/);
  assert.match(indexCssSource, /\.home-editorial-ranks-header \.home-editorial-section-icon[\s\S]*color: var\(--home-warm\)/);
  assert.doesNotMatch(indexCssSource, /--home-paper:\s*oklch/);
});

test("home view keeps cached data when background refresh partially fails", () => {
  assert.match(homeViewSource, /Promise\.allSettled\(\[/);
  assert.doesNotMatch(homeViewSource, /await Promise\.all\(\[/);
  assert.match(homeViewSource, /getSettledPayload\(missevanOngoingResult\)/);
  assert.match(homeViewSource, /getSettledPayload\(manboOngoingResult\)/);
  assert.match(homeViewSource, /getSettledPayload\(ranksResult\)/);
  assert.match(homeViewSource, /const nextOngoingByPlatform = \{/);
  assert.match(homeViewSource, /missevan: missevanOngoing\?\.response\?\.ok && missevanOngoing\?\.data\?\.success\s*\?\s*missevanOngoing\.data\s*:\s*cachedMissevan\?\.data\?\.success\s*\?\s*cachedMissevan\.data\s*:\s*null/);
  assert.match(homeViewSource, /manbo: manboOngoing\?\.response\?\.ok && manboOngoing\?\.data\?\.success\s*\?\s*manboOngoing\.data\s*:\s*cachedManbo\?\.data\?\.success\s*\?\s*cachedManbo\.data\s*:\s*null/);
  assert.match(homeViewSource, /const nextRankData = ranks\?\.response\?\.ok && ranks\?\.data\?\.success \? ranks\.data : cachedRanks\?\.data\?\.success \? cachedRanks\.data : null/);
  assert.match(homeViewSource, /if \(!nextOngoingByPlatform\.missevan && !nextOngoingByPlatform\.manbo && !nextRankData\)/);
});

test("ongoing page keeps usage logging route helper after data extraction", () => {
  assert.match(ongoingPanelSource, /import \{[\s\S]*buildVersionedUrl[\s\S]*\} from "@\/app\/app-utils"/);
  assert.match(ongoingPanelSource, /fetch\(buildVersionedUrl\("\/usage-log", frontendVersion\)/);
  assert.match(ongoingPanelSource, /if \(nextMetric === selectedMetric\) return;/);
  assert.match(ongoingPanelSource, /action: "ongoing_metric_change"[\s\S]*previousMetric: selectedMetric[\s\S]*metric: nextMetric/);
  assert.match(ongoingPanelSource, /action: "share_image_generate"[\s\S]*itemCount: currentRequest\.items\.length[\s\S]*isRetry[\s\S]*metric: currentRequest\.metric/);
  assert.match(ongoingPanelSource, /onRetry=\{\(\) => generateShareImage\(shareRequestRef\.current, true\)\}/);
  assert.match(ranksPanelSource, /action: "share_image_generate"[\s\S]*itemCount: currentRequest\.rank\.items\.length[\s\S]*isRetry[\s\S]*categoryKey: currentRequest\.categoryKey[\s\S]*rankKey: currentRequest\.rank\.key/);
  assert.match(ranksPanelSource, /onRetry=\{\(\) => generateShareImage\(shareRequestRef\.current, true\)\}/);
  assert.match(serverSource, /if \(action === "ongoing_metric_change"\) \{[\s\S]*buildOngoingMetricChangeUsageLog\(payload\)[\s\S]*await writeUsageLog\(entry\)/);
  assert.match(serverSource, /if \(action === "share_image_generate"\) \{[\s\S]*buildShareImageGenerateUsageLog\(payload\)[\s\S]*await writeUsageLog\(entry\)/);
});

test("desktop uses an independent statistics container without legacy feature owners", () => {
  const platformStart = toolViewSource.indexOf("const desktopPlatforms = [");
  assert.notEqual(platformStart, -1, "desktop platform list should exist");
  const platformEnd = toolViewSource.indexOf("];", platformStart);
  assert.notEqual(platformEnd, -1, "desktop platform list should end before semicolon");
  const platformSource = toolViewSource.slice(platformStart, platformEnd);

  assert.match(toolViewSource, /appConfig\.desktopApp \? desktopPlatforms : webPlatforms/);
  assert.match(platformSource, /\{ key: "search", label: "计算与统计" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "home", label: "首页" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "search", label: "搜索" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "missevan", label: "猫耳" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "manbo", label: "漫播" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "favorites", label: "收藏" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "ongoing", label: "更新" \}/);
  assert.doesNotMatch(platformSource, /\{ key: "ranks", label: "榜单" \}/);
  assert.match(rootAppSource, /versionedConfig\.desktopApp \? DesktopStatisticsView : WebView/);
  assert.match(desktopStatisticsSource, /<SearchPanel[\s\S]*<SearchWorkspace/);
  assert.match(desktopStatisticsSource, /showHistory: false/);
  assert.match(desktopStatisticsSource, /window\.addEventListener\("pagehide", notifyPageExit\)/);
  assert.match(desktopStatisticsSource, /window\.addEventListener\("beforeunload", notifyPageExit\)/);
  assert.match(desktopStatisticsSource, /notifyPageExit\(\);\s*statsTaskRun\.dispose\(\)/);
  assert.doesNotMatch(desktopStatisticsSource, /favoritesStorage|useStatsHistory|FavoritesPanel|ToolView|CvProfileView|RanksPanel|OngoingPanel|DramaCompare/);
});

test("header navigation uses one right-side semantic surface drawer", () => {
  assert.match(toolViewSource, /MenuIcon/);
  assert.match(navigationSource, /MonitorIcon/);
  assert.match(toolViewSource, /const \[mainDrawerOpen, setMainDrawerOpen\] = useState\(false\)/);
  assert.match(toolViewSource, /function closeMainDrawer\(\)/);
  assert.match(toolViewSource, /function openDrawerChangelog\(\)/);
  assert.match(toolViewSource, /function openDrawerFeedback\(\)/);
  assert.match(toolViewSource, /navigateToolRoute\(\{ view: "feedback" \}\)/);
  assert.doesNotMatch(toolViewSource, /window\.open\(appConfig\.feedbackEnabled/);
  assert.doesNotMatch(toolViewSource, /handleMainDrawerKeyDown/);
  assert.match(toolViewSource, /<Sheet open=\{mainDrawerOpen\} onOpenChange=\{setMainDrawerOpen\}>/);
  assert.equal((toolViewSource.match(/<SheetTrigger asChild>/g) || []).length, 1);
  assert.match(navigationSource, /<SheetContent[\s\S]*<SheetTitle[\s\S]*主菜单/);
  assert.match(sheetSource, /DialogPrimitive\.Root/);
  assert.match(sheetSource, /DialogPrimitive\.Portal/);
  assert.match(sheetSource, /DialogPrimitive\.Overlay/);
  assert.match(sheetSource, /DialogPrimitive\.Content/);
  assert.match(toolViewSource, /setMainDrawerOpen\(false\)/);
  assert.match(toolViewSource, /aria-controls="main-navigation-drawer"/);
  assert.match(toolViewSource, /const mainMenuButtonLabel = mainDrawerOpen \? "关闭菜单" : "打开菜单";/);
  assert.match(toolViewSource, /aria-label=\{mainMenuButtonLabel\}/);
  assert.match(toolViewSource, /sticky top-\[env\(safe-area-inset-top\)\][\s\S]*grid-cols-\[minmax\(0,1fr\)_auto\]/);
  assert.match(toolViewSource, /className="shrink-0 bg-background sm:inline-flex sm:col-start-3 sm:row-start-1"/);
  assert.match(toolViewSource, /<MenuIcon aria-hidden="true"/);
  assert.match(navigationSource, /id="main-navigation-drawer"/);
  assert.match(toolViewSource, /<MainNavigationDrawer/);
  assert.match(toolViewSource, /defaultExpandedRootKeys/);
  assert.match(toolViewSource, /isDesktopBrowser/);
  assert.match(navigationSource, /getInitialDrawerExpandedRootKeys/);
  assert.match(navigationSource, /const \[expandedRootKeys, setExpandedRootKeys\] = useState/);
  assert.doesNotMatch(toolViewSource, /expandedMobileRootKey/);
  assert.doesNotMatch(toolViewSource, /defaultExpandedRootKeys\.join\("\|"\)/);
  assert.doesNotMatch(toolViewSource, /setExpandedRootKeys\(new Set\(defaultExpandedRootKeys\)\)/);
  assert.match(navigationSource, /const wasOpenRef = useRef\(false\)/);
  assert.match(navigationSource, /if \(open && !wasOpenRef\.current\)/);
  assert.match(navigationSource, /if \(isPlatformRoot && !expandedRootKeys\.has\(key\)\) \{\s*onRequestRanksMenu\?\.\(key\);\s*\}/);
  const drawerToggleStart = navigationSource.indexOf("function toggleRoot(key)");
  const drawerUpdaterStart = navigationSource.indexOf("setExpandedRootKeys((current) => {", drawerToggleStart);
  const drawerRequestStart = navigationSource.indexOf("onRequestRanksMenu?.(key);", drawerToggleStart);
  assert.ok(drawerToggleStart >= 0 && drawerRequestStart > drawerToggleStart && drawerRequestStart < drawerUpdaterStart);
  assert.match(navigationSource, /\["missevan", "manbo", "cv"\]\.filter\(\(platform\) => platform !== key\)\.forEach/);
  assert.doesNotMatch(toolViewSource, /<DesktopMainNavigationMenu/);
  assert.doesNotMatch(toolViewSource, /<MobileMainNavigationMenu/);
  assert.doesNotMatch(toolViewSource, /buildMobileRankNavigationItems/);
  assert.match(navigationSource, /const routePatch = item\?\.routePatch \|\| item\?\.leafPatch \|\| null/);
  assert.match(navigationSource, /item=\{\{ \.\.\.item, routePatch \}\}/);
  assert.match(navigationSource, /function buildDrawerPlatformItem/);
  assert.match(navigationSource, /\["missevan", "manbo", "cv"\]\.includes\(platform\.key\)/);
  assert.doesNotMatch(toolViewSource, /expandedMobileRootKey === "ranks"/);
  assert.doesNotMatch(toolViewSource, /rankItems\.map/);
  assert.match(toolViewSource, /openDrawerChangelog/);
  assert.match(navigationSource, /更新日志/);
  assert.match(navigationSource, /桌面版/);
  assert.match(navigationSource, /<MonitorIcon aria-hidden="true"/);
  assert.match(navigationSource, /!desktopApp \? \(/);
  assert.doesNotMatch(navigationSource, /!desktopApp && feedbackEnabled/);
  assert.match(navigationSource, /label: "说明与反馈"/);
  assert.doesNotMatch(navigationSource, /label: "建议反馈"/);
  assert.doesNotMatch(toolViewSource, /功能建议/);
  assert.match(toolViewSource, /const drawerRootItemClassName = appConfig\.desktopApp/);
  assert.match(toolViewSource, /const drawerChildItemClassName = appConfig\.desktopApp/);
  assert.match(toolViewSource, /const drawerUtilityItemClassName = appConfig\.desktopApp/);
  assert.doesNotMatch(toolViewSource, /fixed inset-0 z-40 bg-black\/20 backdrop-blur-\[2px\]/);
  assert.match(sheetSource, /fixed right-0 top-0 z-50 h-dvh w-\[230px\]/);
  assert.match(sheetSource, /sm:w-\[260px\]/);
  assert.match(sheetSource, /border-l border-border bg-background p-3 shadow-\[var\(--shadow-panel\)\]/);
});

test("web feedback route uses the anonymous Resend-backed form", () => {
  assert.match(packageSource, /"resend":/);
  assert.match(
    toolViewSource,
    /const FeedbackView = lazy\(\(\) =>[\s\S]*import\("@\/app\/FeedbackView"\)[\s\S]*default: module\.FeedbackView/
  );
  assert.match(navigationSource, /feedback: MessageSquarePlusIcon/);
  assert.match(
    toolViewSource,
    /currentPlatform === "feedback" \? \([\s\S]*<Suspense[\s\S]*正在加载建议反馈[\s\S]*<FeedbackView[\s\S]*feedbackEnabled=\{Boolean\(appConfig\.feedbackEnabled && !appConfig\.desktopApp\)\}[\s\S]*frontendVersion=\{appConfig\.frontendVersion\}[\s\S]*\/>[\s\S]*<\/Suspense>/
  );

  assert.match(feedbackViewSource, /export function FeedbackView\(\{ frontendVersion, feedbackEnabled = false \}\)/);
  assert.match(feedbackViewSource, /import \{ BookOpenTextIcon, MessageSquarePlusIcon \} from "lucide-react"/);
  assert.match(feedbackViewSource, /fetch\("\/feedback"/);
  assert.match(feedbackViewSource, /credentials: "omit"/);
  assert.match(feedbackViewSource, /type,\n\s+message: trimmedMessage,\n\s+website,\n\s+frontendVersion/);
  assert.match(feedbackViewSource, /正在提交…/);
  assert.match(feedbackViewSource, /提交反馈/);
  assert.match(feedbackViewSource, /请检查反馈内容后重试。/);
  assert.match(feedbackViewSource, /提交过于频繁，请稍后再试。/);
  assert.match(feedbackViewSource, /反馈暂时无法发送，请稍后再试。/);
  assert.match(feedbackViewSource, /反馈已提交，感谢你的建议。/);
  assert.match(
    feedbackViewSource,
    /href="https:\/\/xhslink\.cn\/o\/9hUXfAAAP8I"[\s\S]*target="_blank"[\s\S]*rel="noreferrer"[\s\S]*MMToolkit/
  );
  assert.match(feedbackViewSource, /请填写表格提交反馈，也可私信小红书账号/);
  assert.match(feedbackViewSource, /<CardTitle>建议反馈<\/CardTitle>/);
  assert.match(feedbackViewSource, /<CardTitle>统计说明<\/CardTitle>/);
  assert.match(feedbackViewSource, /<SiteNoticesBoard \/>/);
  assert.ok(feedbackViewSource.indexOf("<SiteNoticesBoard />") > feedbackViewSource.indexOf("<CardTitle>统计说明</CardTitle>"));
  assert.ok(feedbackViewSource.indexOf("<SiteNoticesBoard />") < feedbackViewSource.indexOf("<CardTitle>建议反馈</CardTitle>"));
  assert.match(feedbackViewSource, /feedbackEnabled \?/);
  assert.match(feedbackViewSource, /反馈暂未启用/);
  assert.match(feedbackViewSource, /如需交流，可私信小红书账号/);
  assert.match(feedbackViewSource, /当前站点尚未配置反馈服务/);
  assert.match(
    feedbackViewSource,
    /<BookOpenTextIcon aria-hidden="true" className="size-5" \/>/
  );
  assert.match(
    feedbackViewSource,
    /<CardTitle>统计说明<\/CardTitle>[\s\S]*<AccordionTrigger>收益预估计算说明<\/AccordionTrigger>/
  );
  assert.equal((feedbackViewSource.match(/<Card className=/g) || []).length, 2);
  assert.ok(
    feedbackViewSource.indexOf("收益预估计算说明")
      < feedbackViewSource.indexOf("<CardTitle>建议反馈</CardTitle>")
  );
  assert.match(feedbackViewSource, /<form className="grid gap-4" onSubmit=\{handleSubmit\}>/);
  assert.match(feedbackViewSource, /w-fit min-w-\[7rem\] max-w-full/);
  assert.match(feedbackViewSource, /<div className="flex justify-end">[\s\S]*min-w-\[6rem\]/);
  assert.match(feedbackViewSource, /name="website"/);
  assert.match(feedbackViewSource, /tabIndex=\{-1\}/);
  assert.match(feedbackViewSource, /autoComplete="off"/);
  assert.match(feedbackViewSource, /MAX_FEEDBACK_MESSAGE_LENGTH = 3000/);
  assert.match(feedbackViewSource, /MIN_FEEDBACK_MESSAGE_LENGTH = 5/);
  assert.match(feedbackViewSource, /value: "bug"/);
  assert.match(feedbackViewSource, /value: "data"/);
  assert.match(feedbackViewSource, /value: "feature"/);
  assert.match(feedbackViewSource, /value: "other"/);
  assert.match(
    feedbackViewSource,
    /import revenueCalculationMarkdown from "\.\.\/\.\.\/REVENUE_CALCULATION\.md\?raw"/
  );
  assert.match(
    feedbackViewSource,
    /import danmakuOverflowMarkdown from "\.\.\/\.\.\/DANMAKU_OVERFLOW\.md\?raw"/
  );
  assert.match(feedbackViewSource, /import ReactMarkdown from "react-markdown"/);
  assert.match(feedbackViewSource, /import remarkGfm from "remark-gfm"/);
  assert.match(feedbackViewSource, /<Accordion[\s\S]*type="single"[\s\S]*collapsible/);
  assert.match(feedbackViewSource, /<AccordionTrigger>收益预估计算说明<\/AccordionTrigger>/);
  assert.match(feedbackViewSource, /<AccordionTrigger>弹幕溢出判断说明<\/AccordionTrigger>/);
  assert.ok(
    feedbackViewSource.indexOf("收益预估计算说明")
      < feedbackViewSource.indexOf("弹幕溢出判断说明")
  );
  assert.match(feedbackViewSource, /remarkPlugins=\{\[remarkGfm\]\}/);
  assert.match(feedbackViewSource, /h1: \(\) => null/);
  assert.match(feedbackViewSource, /<Alert role="note">/);
  assert.match(
    feedbackViewSource,
    /<AlertDescription className="!\[text-wrap:wrap\] text-left md:!\[text-wrap:wrap\]">/
  );
  assert.match(feedbackViewSource, /action: "feedback_explanation_open"/);
  assert.match(feedbackViewSource, /logExplanationOpen\("revenue_calculation", frontendVersion\)/);
  assert.match(feedbackViewSource, /logExplanationOpen\("danmaku_overflow", frontendVersion\)/);
  assert.match(serverSource, /if \(action === "feedback_explanation_open"\)/);
  assert.match(serverSource, /\["revenue_calculation", "danmaku_overflow"\]\.includes\(section\)/);
});

test("header uses plain version text, full-width desktop search, and no desktop link", () => {
  const headerStart = toolViewSource.indexOf("<header");
  assert.notEqual(headerStart, -1, "header should exist");
  const headerEnd = toolViewSource.indexOf("</header>", headerStart);
  assert.notEqual(headerEnd, -1, "header should have closing tag");
  const headerSource = toolViewSource.slice(headerStart, headerEnd);

  assert.doesNotMatch(headerSource, /<Badge[\s\S]*frontendVersion/, "version should not render as a badge capsule");
  assert.match(headerSource, /<span className="[^"]*text-muted-foreground[^"]*">\s*v\{appConfig\.frontendVersion\}/);
  assert.doesNotMatch(headerSource, /renderHeaderAccessHint/);
  assert.doesNotMatch(headerSource, />桌面版</);
  assert.match(headerSource, /sm:grid[^"]*sm:grid-cols-\[auto_minmax\(0,1fr\)_auto\]/);
  assert.match(headerSource, /className="[^"]*sm:col-start-2[^"]*sm:w-full/);
  assert.doesNotMatch(headerSource, /sm:min-w-\[16rem\]/);
  assert.doesNotMatch(headerSource, /sm:w-\[26rem\]/);
  assert.match(headerSource, /sticky top-\[env\(safe-area-inset-top\)\][\s\S]*sm:static sm:contents/);
  assert.doesNotMatch(headerSource, /fixed right-3 top-3 z-40/);
  assert.match(toolViewSource, /className="app-shell[\s\S]*sm:pt-\[6\.5rem\]/);
  assert.doesNotMatch(toolViewSource, /sm:pt-\[8\.75rem\]/);
  assert.match(headerSource, /<h1 className="mt-1 min-w-0 text-\[1\.625rem\] font-semibold leading-tight tracking-tight">/);
  assert.match(headerSource, /px-3 pb-3 pt-0[\s\S]*sm:py-3/);
});

test("app icon appears in page titles and browser chrome", () => {
  assert.match(indexHtmlSource, /<link rel="icon" type="image\/x-icon" href="\/favicon\.ico" \/>/);
  assert.match(indexHtmlSource, /<link rel="apple-touch-icon" href="\/icon\.png" \/>/);
  assert.match(indexHtmlSource, /<title>小猫小狐工具箱<\/title>/);
  assert.match(appUtilsSource, /titleZh: "小猫小狐工具箱"/);
  assert.match(serverSource, /titleZh: missevanEnabled \? "小猫小狐工具箱" : "小狐分析"/);
  assert.match(appUtilsSource, /brandName: "MMTOOLKIT\.APP"/);
  assert.match(appUtilsSource, /brandName && brandName !== "M&M Toolkit" \? brandName : defaults\.brandName/);
  assert.match(serverSource, /brandName: (?:MISSEVAN_ENABLED|missevanEnabled) \? "MMTOOLKIT\.APP" : "Manbo Toolkit"/);
  assert.match(electronMainSource, /title: "MMTOOLKIT\.APP"/);
  assert.match(appIconSource, /src="\/app-icon\.png"/);
  assert.doesNotMatch(appIconSource, /src="\/icon\.png"/);
  assert.match(appIconSource, /rounded-lg/);
  assert.match(appIconSource, /alt=""/);
  assert.match(toolNavigationSource, /document\.title = appConfig\.titleZh \|\| appConfig\.brandName/);
  assert.match(toolViewSource, /<h1 className="mt-1 min-w-0 text-\[1\.625rem\] font-semibold leading-tight tracking-tight">/);
  assert.match(toolViewSource, /const headerHomeLabel = appConfig\.desktopApp \? "返回统计页" : "返回首页";/);
  assert.match(toolViewSource, /aria-label=\{headerHomeLabel\}/);
  assert.match(toolViewSource, /onClick=\{openHomeFromHeader\}/);
  assert.match(toolViewSource, /className="relative flex min-w-0 items-start gap-3[\s\S]*className="absolute inset-0 z-10[\s\S]*<AppIcon[\s\S]*\{appConfig\.brandName\}[\s\S]*\{appConfig\.titleZh\}/);
  assert.match(toolViewSource, /<AppIcon className="pointer-events-none size-14 self-center rounded-xl sm:size-12" \/>/);
  assert.match(toolViewSource, /<span className="min-w-0">\{appConfig\.titleZh\}<\/span>/);
});

test("motion-sensitive users get reduced scrolling and animation", () => {
  assert.match(appUtilsSource, /export function prefersReducedMotion/);
  assert.match(appUtilsSource, /prefers-reduced-motion: reduce/);
  assert.match(appUtilsSource, /export function getScrollBehavior/);
  assert.match(toolViewSource, /getScrollBehavior/);
  assert.doesNotMatch(toolViewSource, /behavior: "smooth"/);
  assert.match(indexCssSource, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(indexCssSource, /scroll-behavior: auto/);
  assert.match(indexCssSource, /animation-duration: 0\.01ms !important/);
  assert.match(indexCssSource, /\[class\*="animate-spin"\]/);
});

test("mobile compact controls preserve visual density with non-layout hit areas", () => {
  assert.match(indexCssSource, /@media \(pointer: coarse\)/);
  assert.match(indexCssSource, /\[data-slot="button"\]:not\(\[data-touch="compact"\]\)/);
  assert.match(indexCssSource, /min-height: 2\.75rem/);
  assert.match(indexCssSource, /\[data-slot="tabs-trigger"\]:not\(\[data-touch="compact"\]\)/);
  assert.match(indexCssSource, /min-height: 2\.5rem/);
  assert.match(buttonSource, /data-slot="button"/);
  assert.match(tabsSource, /data-slot="tabs-trigger"/);
  assert.match(ranksPanelSource, /const mobilePlatformTabsListClassName =\s*\n\s*"inline-flex h-9 min-h-9 w-fit max-w-full justify-start"/);
  assert.doesNotMatch(ranksPanelSource, /mobilePlatformTabsListClassName =\s*\n\s*"[^"]*w-\[260px\]/);
  assert.doesNotMatch(ranksPanelSource, /mobilePlatformTabsListClassName =\s*\n\s*"[^"]*grid-cols-2/);
  assert.doesNotMatch(ranksPanelSource, /mobilePlatformTabsListClassName =\s*\n\s*"[^"]*justify-stretch/);
  assert.match(ranksPanelSource, /const mobilePlatformTabClassName =\s*\n\s*"relative h-7 min-h-7 min-w-0 px-3 text-sm!"/);
  assert.match(ranksPanelSource, /data-platform=\{platform\.key\}/);
  assert.match(ranksPanelSource, /data-touch="compact"[\s\S]*data-platform=\{platform\.key\}/);
  assert.match(ranksPanelSource, /const mobileTextTabsListClassName =\s*\n\s*"grid h-9 min-h-9/);
  assert.match(ongoingPanelSource, /const mobileOngoingTextTabsListClassName =\s*\n\s*"grid h-9 min-h-9/);
  assert.match(ranksPanelSource, /const mobileCategoryTabClassName =\s*\n\s*"h-7 min-h-7 min-w-11 justify-center/);
  assert.match(ranksPanelSource, /const mobileRankTabClassName =\s*\n\s*"h-7 min-h-7 min-w-11 justify-center/);
  assert.match(ranksPanelSource, /showAllRanks \? \([\s\S]*\) : \(\s*<div className="grid gap-1">/);
  assert.match(ranksPanelSource, /className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border\/60 pt-1"/);
  assert.match(ranksPanelSource, /className="w-fit max-w-full shrink-0 gap-0"/);
  assert.match(ranksPanelSource, /className=\{`\$\{mobileTextTabsListClassName\} w-fit`\}/);
  assert.match(ranksPanelSource, /hasCvPlatformScopes \? "ml-auto min-w-26 flex-1 gap-0" : "ml-auto w-fit shrink-0 items-end gap-0"/);
  assert.doesNotMatch(ranksPanelSource, /className="flex h-9 items-center gap-2 px-1\.5"/);
  assert.match(ongoingPanelSource, /const mobileOngoingPlatformTabClassName =\s*\n\s*"h-7 min-h-7/);
  assert.match(ongoingPanelSource, /const mobileOngoingMetricTabClassName =\s*\n\s*"h-auto min-h-8 min-w-max flex-none justify-center/);
  assert.match(ongoingPanelSource, /data-platform=\{platform\}/);
  assert.match(ongoingPanelSource, /data-touch="compact"[\s\S]*data-platform=\{platform\}/);
  assert.match(ongoingPanelSource, /className="flex min-h-8 flex-wrap items-center justify-between gap-2 sm:hidden"/);
  assert.doesNotMatch(ongoingPanelSource, /className="flex h-\[2\.375rem\] items-center gap-1\.5 px-1\.5"/);
  assert.doesNotMatch(ranksPanelSource, /grid gap-0 overflow-hidden rounded-lg border border-border\/80 bg-card\/80 shadow-sm lg:hidden/);
  assert.doesNotMatch(ongoingPanelSource, /grid gap-0 overflow-hidden rounded-lg border border-border\/80 bg-card\/80 shadow-sm sm:hidden/);
  assert.match(rankTrendUiSource, /const trendActionHitAreaClassName =\s*\n\s*"h-11 min-h-11 w-\[58px\]/);
  assert.match(rankTrendUiSource, /const trendActionInlineClassName =\s*\n\s*"relative h-\[22px\][^"]*after:-inset-y-\[11px\]/);
  assert.match(rankTrendUiSource, /density === "inline" \? trendActionInlineClassName : trendActionHitAreaClassName/);
  assert.match(rankTrendUiSource, /data-touch="compact"/);
  assert.match(rankTrendUiSource, /const trendActionVisualClassName =\s*\n\s*"pointer-events-none inline-flex/);
  assert.match(checkboxSource, /size-4[^"]*after:-inset-x-3 after:-inset-y-2/);
  assert.match(switchSource, /after:-inset-x-3 after:-inset-y-2/);
});

test("touch tab tracks expand with non-compact hit targets at desktop breakpoints", () => {
  const start = indexCssSource.indexOf("@media (pointer: coarse)");
  const coarseStyles = indexCssSource.slice(start, indexCssSource.indexOf("\n}", start) + 2);
  assert.match(coarseStyles, /\[data-slot="tabs-trigger"\]:not\(\[data-touch="compact"\]\) \{\s*min-height: 2\.5rem;/);
  assert.match(coarseStyles, /\[data-slot="tabs-list"\]:has\(> \[data-slot="tabs-trigger"\]:not\(\[data-touch="compact"\]\)\) \{\s*height: auto;\s*min-height: 3rem;/);
});

test("running statistics cancel keeps a compact visual with an expanded hit area", () => {
  assert.match(
    outputPanelSource,
    /<Button[\s\S]*variant="secondary"[\s\S]*size="sm"[\s\S]*data-touch="compact"[\s\S]*after:-inset-y-1\.5[\s\S]*onClick=\{isReplayPreparing && !isRunning \? onCancelReplayPreparation : onCancelStatistics\}/
  );
  assert.match(buttonSource, /sm: "h-8 /);
});

test("list artwork uses shared lazy image loading", () => {
  assert.match(lazyImageSource, /loading = "lazy"/);
  assert.match(lazyImageSource, /decoding = "async"/);
  assert.match(searchResultsSource, /<LazyImage alt=\{item\.name\}/);
  assert.match(ongoingPanelSource, /<LazyImage alt=\{item\.name\}/);
  assert.match(ranksPanelSource, /<LazyImage alt=\{item\.name\}/);
  assert.match(ranksPanelSource, /<LazyImage alt=\{work\.title\}/);
  assert.match(ranksPanelSource, /<LazyImage alt=\{cv\.cvName\}/);
  assert.match(favoritesPanelSource, /<LazyImage alt=\{favorite\.title\}/);
  assert.match(dramaCompareSource, /<LazyImage alt=\{item\.title\}/);
  assert.match(platformTabLabelSource, /function PlatformGlyph/);
  assert.match(platformTabLabelSource, /maskImage/);
});

test("mobile bottom layers share safe-area offsets", () => {
  assert.match(indexCssSource, /--mobile-fixed-bottom-offset/);
  assert.match(indexCssSource, /--mobile-bottom-action-height/);
  assert.match(indexCssSource, /--mobile-floating-control-size/);
  assert.match(indexCssSource, /--mobile-floating-control-gap/);
  assert.match(indexCssSource, /--mobile-compare-basket-bottom/);
  assert.match(indexCssSource, /--mobile-compare-basket-bottom: calc\([\s\S]*var\(--mobile-bottom-action-height\)/);
  assert.match(indexCssSource, /--mobile-compare-content-bottom-padding/);
  assert.match(indexCssSource, /--mobile-content-bottom-padding/);
  assert.match(indexCssSource, /--mobile-content-bottom-padding: max\(/);
  assert.match(indexCssSource, /\.app-shell/);
  assert.match(indexCssSource, /\.mobile-fixed-bottom/);
  assert.match(
    indexCssSource,
    /@media \(max-width: 1023\.98px\) \{[\s\S]*\.mobile-compare-basket \{[\s\S]*bottom: var\(--mobile-compare-basket-bottom\);[\s\S]*\}/
  );
  assert.match(toolViewSource, /className="app-shell/);
  assert.match(searchResultsSource, /fixed inset-x-3 mobile-fixed-bottom z-40 lg:hidden/);
  assert.match(dramaCompareSource, /fixed mobile-compare-basket right-3 z-30 sm:bottom-3/);
  assert.doesNotMatch(indexCssSource, /--mobile-floating-content-bottom-padding/);
  assert.doesNotMatch(toolViewSource, /pb-24/);
});

test("web deployment is Railway-only while Render remains a Missevan fallback proxy", () => {
  assert.equal(renderConfigSource, "");
  assert.equal(landingViewSource, "");
  assert.doesNotMatch(rootAppSource, /LandingView|isNodesPath|resolvedView === "landing"/);
  assert.doesNotMatch(appUtilsSource, /normalizeRegionBaseUrl|getDefaultGatewayConfig|createRegionState|pickPreferredRegion/);
  assert.doesNotMatch(serverSource, /LANDING_REGION_COOLDOWN_KEYS|buildLandingRegionSnapshot|app\.get\("\/landing\/regions"/);
  assert.doesNotMatch(viteConfigSource, /"\/landing"/);
  assert.doesNotMatch(serverSource, /RENDER_INSTANCE_ID|env\.RENDER\b|RENDER_SERVICE_ID/);
  assert.match(serverSource, /RAILWAY_REPLICA_ID|RAILWAY_PROJECT_ID|RAILWAY_SERVICE_ID/);
  assert.doesNotMatch(serverSource, /hostedDeployment:\s*isHostedDeployment\(\)/);
  assert.doesNotMatch(appUtilsSource, /hostedDeployment:\s*false|hostedDeployment:\s*config\.hostedDeployment/);
  assert.doesNotMatch(readmeSource, /Render\/Railway|Render \/ Railway|RENDER_\*|VITE_REGION_AREA[123]_URL/);
  assert.doesNotMatch(
    architectureSource,
    /LandingView|landing\/tool bootstrap|GET \/landing\/regions|cooldown:render:area[123]|Multi-Region Cooldown State/
  );
  assert.match(serverSource, /MISSEVAN_FALLBACK_DEFAULT_BASE_URL[\s\S]*msbackup\.onrender\.com\/missevan/);
  assert.match(serverSource, /fallbackRoute:\s*"render"/);
  assert.match(serverSource, /fallbackRoute:\s*"deno"/);
});

test("main navigation keeps discovery pages route-driven", () => {
  assert.match(toolViewSource, /<MainNavigationDrawer/);
  assert.match(toolViewSource, /buildOngoingNavigationMenu/);
  assert.match(toolViewSource, /buildRanksNavigationMenu/);
  assert.match(toolViewSource, /from "@\/app\/useToolNavigation"/);
  assert.match(toolViewSource, /useToolNavigation\(\{ initialAppConfig, appConfig \}\)/);
  assert.match(toolNavigationSource, /readToolRouteStateFromLocation/);
  assert.match(toolNavigationSource, /buildToolRouteUrl/);
  assert.match(toolViewSource, /<RanksPanel[\s\S]*routeState=\{toolRouteState\}[\s\S]*onRouteStateChange=\{navigateToolRoute\}/);
  assert.match(toolViewSource, /<OngoingPanel[\s\S]*routeState=\{toolRouteState\}[\s\S]*onRouteStateChange=\{navigateToolRoute\}/);
  assert.match(navigationSource, /const activeRoutePatch = item\?\.activeRoutePatch \|\| item\?\.routePatch/);
  assert.match(navigationSource, /isRoutePatchActive\(activeRoutePatch, currentRoute\)/);
  assert.match(navigationSource, /activeRoutePatch: platformOngoingItem\?\.activeRoutePatch/);
  assert.match(navigationSource, /activeRoutePatch: category\.activeRoutePatch/);
});

test("tool navigation centralizes URL state coordination outside ToolView", () => {
  assert.match(toolNavigationSource, /export function createToolNavigationController/);
  assert.match(toolNavigationSource, /pendingDetailRouteReplace/);
  assert.match(toolNavigationSource, /browserWindow\.history\[replace \? "replaceState" : "pushState"\]/);
  assert.match(toolNavigationSource, /window\.addEventListener\("popstate", handleToolViewPopState\)/);
  assert.match(toolNavigationSource, /appConfigRef\.current = appConfig;[\s\S]*normalizeToolRouteState\(toolRouteStateRef\.current, appConfig\)/);
  assert.match(toolNavigationSource, /controller\.navigateToolRoute\(normalizedRoute, \{ replace: true \}\)/);
  assert.doesNotMatch(toolViewSource, /function navigateToolRoute\(/);
  assert.doesNotMatch(toolViewSource, /window\.addEventListener\("popstate"/);
});

test("search page owns compact platform result tabs", () => {
  assert.match(toolViewSource, /const searchPlatforms = \[/);
  assert.match(toolViewSource, /\{ key: "missevan", label: "猫耳" \}/);
  assert.match(toolViewSource, /\{ key: "manbo", label: "漫播" \}/);
  assert.match(toolViewSource, /activeSearchPlatform/);
  assert.match(toolViewSource, /setActiveSearchPlatform/);

  assert.match(toolViewSource, /const SearchWorkspace = lazy\(\(\) => import\("@\/app\/SearchWorkspace"\)\)/);
  assert.match(searchWorkspaceSource, /<SearchResults/);
  assert.doesNotMatch(searchWorkspaceSource, /<SearchPanel/);
  assert.match(toolViewSource, /platformTabs: visibleSearchCategories/);
  assert.match(toolViewSource, /activePlatform: activeSearchCategory/);
  assert.match(toolViewSource, /onPlatformChange: changeSearchCategory/);
  assert.match(toolViewSource, /platformResultCounts: searchResultCounts/);
  assert.match(toolViewSource, /cvResults: cvSearchState\.results/);
  assert.match(toolViewSource, /onOpenCv: openCvProfile/);
});

test("CV search and profile stay library-backed and route-driven", () => {
  assert.match(searchPanelSource, /data\?\.results\?\.cv/);
  assert.match(searchPanelSource, /onUpdateCvResults/);
  assert.doesNotMatch(toolViewSource, /<CvSearchResults/);
  assert.match(searchResultsSource, /import \{ CvSearchResults \} from "@\/app\/CvSearchResults";/);
  assert.match(searchResultsSource, /showingCvResults \? \(\s*<CvSearchResults/);
  assert.match(cvSearchResultsSource, /results\.map[\s\S]*<Card[\s\S]*<CardContent/);
  assert.match(toolViewSource, /<CvProfileView/);
  assert.match(toolViewSource, /view: "cv",[\s\S]*cv: cvName,[\s\S]*cvKey:[\s\S]*platform: "all",[\s\S]*payment: "all"/);
  assert.doesNotMatch(toolViewSource, /payment: "all",\s*sort:/);
  assert.match(toolViewSource, /const visibleSearchCategories = \[[\s\S]*searchPlatforms\.filter\([\s\S]*appConfig\.missevanEnabled[\s\S]*\{ key: "cv", label: "CV" \}/);
  assert.match(serverSource, /app\.get\("\/cv-profile"/);
  assert.match(serverSource, /hasCvProfileLibraryData\([\s\S]*missevanInfoStore\.records,[\s\S]*manboInfoStore\.records[\s\S]*res\.status\(503\)/);
  assert.match(serverSource, /resolveCvCatalogEntry\([\s\S]*requestedName,[\s\S]*requestedProfileId/);
  assert.match(serverSource, /getCachedWeeklyPlaybackSnapshot\("missevan", \{[\s\S]*ids: idsByPlatform\.missevan/);
  assert.match(serverSource, /const \[missevanPlayback, manboPlayback, cvRanks\] = await Promise\.all\([\s\S]*?loadCvProfileRanks\(catalog, catalogEntry\)/);
  assert.match(serverSource, /results:\s*\{\s*missevan: missevanResult,\s*manbo: manboResult,\s*cv: cvResult,/);
  assert.match(serverSource, /"cvid-map:v1"/);
  assert.match(serverSource, /"cvid-map:meta:v1"/);
  assert.doesNotMatch(serverSource, /"cv:info:v2"|"cv:info:meta:v2"/);
  assert.match(serverSource, /return \[manboInfoStore, missevanInfoStore, cvInfoStore\]/);
  assert.match(serverSource, /INFO_META_SCHEMA_VERSIONS\[store\.platform\]/);
  assert.match(serverSource, /parseCvIdMapSnapshot\(raw\)/);
  assert.match(cvSearchResultsSource, /MicIcon/);
  assert.doesNotMatch(cvSearchResultsSource, /Mic2Icon/);
  assert.match(platformTabLabelSource, /key === "cv"[\s\S]*<MicIcon/);
  assert.match(cvSearchResultsSource, /<CvAvatar name=\{item\.name\} avatar=\{item\.avatar\}/);
  assert.match(cvSearchResultsSource, /key=\{item\.profileId \|\| item\.name\}/);
  assert.match(cvProfileViewSource, /function PlatformStatCard/);
  assert.match(cvProfileViewSource, /WORK_CATEGORY_LABELS/);
  assert.match(cvProfileViewSource, /radioDrama/);
  assert.match(cvProfileViewSource, /audioDrama/);
  assert.match(cvProfileViewSource, /md:grid-cols-2 xl:grid-cols-3/);
  assert.match(cvProfileViewSource, /cv-profile-work-grid/);
  assert.match(cvProfileViewSource, /getInlineTaggedTitleDisplayText/);
  assert.match(cvProfileViewSource, /mobileDisplayTitle/);
  assert.match(cvProfileViewSource, /desktopDisplayTitle/);
  assert.doesNotMatch(cvProfileViewSource, /line-clamp-2/);
  assert.match(cvProfileViewSource, /size-20[\s\S]*sm:size-24/);
  assert.match(cvProfileViewSource, /CalendarDaysIcon[\s\S]*aria-label="时间"/);
  assert.match(cvProfileViewSource, /UsersIcon[\s\S]*aria-label="搭档"/);
  assert.match(cvProfileViewSource, /whitespace-normal/);
  assert.match(cvProfileViewSource, /data-touch="compact"/);
  assert.match(cvProfileViewSource, /rounded-full/);
  assert.match(cvProfileViewSource, /data-cv-profile-identity="true" className="flex min-w-0 items-center gap-4"/);
  assert.doesNotMatch(cvProfileViewSource, /lg:grid-cols-\[13rem_minmax\(0,1fr\)\]|lg:flex-col/);
  assert.match(cvProfileViewSource, /cv_profile_open_search_result/);
  assert.match(cvProfileViewSource, /paymentFilter/);
  assert.match(cvProfileViewSource, /releaseFilter/);
  assert.match(cvProfileViewSource, /partnersFilter/);
  assert.match(cvProfileViewSource, /<Popover open=\{open\} onOpenChange=\{handleOpenChange\}>/);
  assert.match(cvProfileViewSource, /collisionPadding=\{8\}/);
  assert.match(cvProfileViewSource, /sticky="always"/);
  assert.match(cvProfileViewSource, /trigger\.scrollIntoView\(\{ behavior: "instant", block: "nearest", inline: "nearest" \}\)/);
  assert.match(cvProfileViewSource, /visualViewport\?\.addEventListener\("resize", keepTriggerInViewport\)/);
  assert.match(cvProfileViewSource, /max-h-\[var\(--radix-popover-content-available-height\)\]/);
  assert.match(cvProfileViewSource, /aria-pressed=\{selected\}/);
  assert.match(cvProfileViewSource, /gap-x-2 gap-y-0/);
  assert.match(cvProfileViewSource, /h-auto min-h-11 max-w-full shrink whitespace-normal border-0! bg-transparent! px-0 py-1/);
  assert.match(cvProfileViewSource, /h-auto min-h-9 min-w-0 max-w-full items-center justify-center rounded-full border px-3 py-1\.5/);
  assert.doesNotMatch(cvProfileViewSource, /<Checkbox/);
  assert.doesNotMatch(cvProfileViewSource, /components\/ui\/sheet|useIsDesktopViewport|mobileTitleRef/);
  assert.match(cvProfileViewSource, /gap-\[3px\]! rounded-full px-1\.5! text-\[13px\]!/);
  assert.match(cvProfileViewSource, /\{label\}·\{summary === "全部" \? "全" : summary\}/);
  assert.match(cvProfileViewSource, /className="flex flex-wrap items-center gap-1 sm:gap-2"/);
  assert.match(cvProfileViewSource, /搜索搭档/);
  assert.match(cvProfileViewSource, /const commitDraftSelection = useCallback/);
  assert.match(cvProfileViewSource, />\s*应用\s*<\/Button>/);
  assert.match(cvProfileViewSource, /onOpenAutoFocus=\{\(event\) => event\.preventDefault\(\)\}/);
  assert.match(cvProfileViewSource, /matchesWorkSelections\(work, appliedSelections, "platform"\)/);
  assert.match(cvProfileViewSource, /matchesWorkSelections\(work, appliedSelections, "partners"\)/);
  assert.match(cvProfileViewSource, /getReleaseYear/);
  assert.match(cvProfileViewSource, /NO_PARTNER_KEY/);
  assert.match(cvProfileViewSource, /playbackValues\.reduce/);
  assert.match(toolViewSource, /releaseFilter=\{toolRouteState\.release\}/);
  assert.match(toolViewSource, /partnersFilter=\{toolRouteState\.partners\}/);
  assert.match(toolViewSource, /profileId=\{toolRouteState\.cvKey\}/);
  assert.match(cvProfileViewSource, /播放量更新/);
  assert.doesNotMatch(indexCssSource, /\.cv-profile-work-grid::before|\.cv-profile-work-grid::after/);
  assert.match(indexCssSource, /\.cv-profile-work-grid \.cv-series-card \{[\s\S]*align-self: start/);
  assert.match(indexCssSource, /\.cv-series-works > article \{[\s\S]*padding-inline: 0\.75rem/);
  assert.match(platformTabLabelSource, /text-foreground\/70/);
  assert.match(cvProfileViewSource, /加载更多/);
  assert.match(cvProfileViewSource, /className="h-8 min-h-8 rounded-full px-4 text-sm! leading-none"/);
  assert.doesNotMatch(cvProfileViewSource, /sortOrder|plays_asc|ArrowDownIcon|ArrowUpIcon/);
  assert.doesNotMatch(cvProfileViewSource, /双平台总播放量|全部库内作品|<Table|dataDate/);
  assert.match(toolViewSource, /resetSearchFlow\("manbo"\);\s*clearCvSearchResults\(\);/);
  assert.match(toolViewSource, /buildCvProfileOpenUsagePayload\(cvName, context\)/);
  assert.match(searchCardMetricsSource, /shouldLoadSearchMetrics\(\s*options\.currentPlatform,\s*options\.activeSearchCategory,\s*options\.activeBrowsePlatform/);
  assert.match(searchCardMetricsSource, /options\.activeBrowsePlatform,\s*options\.activeSearchCategory,\s*options\.currentPlatform,/);
  assert.match(cvSearchResultsSource, /onOpenCv\?\.\(item\.name, \{[\s\S]*source: "search",[\s\S]*profileId: item\.profileId,/);
  assert.match(searchResultsSource, /if \(showingCvResults\) \{\s*return undefined;/);
  assert.match(searchResultsSource, /trendEligibilityCacheRef\.current\.get\(cacheKey\)/);
  assert.match(serverSource, /mainCvIds:[\s\S]*\.map\(normalizeCvPlatformId\)[\s\S]*\.slice\(0, 20\)/);
  assert.match(serverSource, /parseManboInfoSnapshotPreservingCvIds\(raw\)/);
  assert.match(cvProfileUtilsSource, /CV_IDENTITY_NOT_FOUND/);
  assert.match(serverSource, /CV identity is ambiguous/);
  assert.match(serverSource, /\["search", "ongoing", "ranks", "ranks_cv", "cv_profile", "homeview"\]\.includes\(requestedSource\)/);
  assert.match(serverSource, /\["cv_profile_open", "cv_rank_open_profile"\]\.includes\(action\)/);
  assert.match(serverSource, /function buildCvProfileOpenUsageLog|export function buildCvProfileOpenUsageLog/);
  assert.match(homeViewSource, /source: "ranks"/);
  assert.match(ranksPanelSource, /source: "ranks"/);
  assert.match(ranksPanelSource, /const profileId = isPartner \? "" : buildCvRankProfileId\(platform, item\)/);
  assert.match(ranksPanelSource, /fetchSharedRankTrendData\(\{\s*kind: "cv",\s*id: item\.cvName,\s*profileId: item\.cvKey,/);
  assert.match(appUtilsSource, /export function buildCvRankProfileId/);
  assert.match(appUtilsSource, /export function areToolRouteStatesEqual/);
  assert.match(appUtilsSource, /"cvKey"/);
  assert.match(toolNavigationSource, /routesEqual\(currentRouteState, nextRouteState\)/);
  assert.match(cvProfileUtilsSource, /rank-work:\(missevan\|manbo\)/);
  assert.doesNotMatch(cvProfileUtilsSource, /record\?\.cvId/);
  assert.match(cvProfileUtilsSource, /if \(!workIds \|\| typeof workIds !== "object"\) \{\s*return \[\];/);
});

test("frontend unified keyword search uses backend aggregate route", () => {
  assert.match(searchPanelSource, /classifyUnifiedSearchInput/);
  assert.match(searchPanelSource, /queryUnifiedKeywordSearch/);
  assert.match(searchPanelSource, /function buildUnifiedSearchPath/);
  assert.match(searchPanelSource, /\/unified-search\?keyword=\$\{encodeURIComponent\(keyword\)\}&offset=0&limit=5/);
  assert.match(searchPanelSource, /queryBackendUnifiedSearch\(keyword\)/);
  assert.match(searchPanelSource, /onUpdatePlatformResults\?\.\("missevan"/);
  assert.match(searchPanelSource, /onUpdatePlatformResults\?\.\("manbo"/);

  const unifiedStart = searchPanelSource.indexOf("async function queryUnifiedKeywordSearch");
  assert.notEqual(unifiedStart, -1, "unified keyword search function should exist");
  const unifiedEnd = searchPanelSource.indexOf("async function runMergedSearch", unifiedStart);
  assert.notEqual(unifiedEnd, -1, "unified keyword search should end before merged-search submit handler");
  const unifiedSource = searchPanelSource.slice(unifiedStart, unifiedEnd);
  assert.doesNotMatch(unifiedSource, /queryPlatformKeywordSearch/);
  assert.doesNotMatch(unifiedSource, /apiFallback: false/);
  assert.doesNotMatch(unifiedSource, /apiFallback: true/);
});

test("Missevan access-denied search notice takes priority over empty-result copy", () => {
  const unifiedStart = searchPanelSource.indexOf("async function queryUnifiedKeywordSearch");
  assert.notEqual(unifiedStart, -1, "unified keyword search function should exist");
  const unifiedEnd = searchPanelSource.indexOf("async function runMergedSearch", unifiedStart);
  assert.notEqual(unifiedEnd, -1, "unified keyword search should end before merged-search submit handler");
  const unifiedSource = searchPanelSource.slice(unifiedStart, unifiedEnd);

  const accessDeniedIndex = unifiedSource.indexOf("finalResults.missevan?.accessDenied");
  const emptyResultIndex = unifiedSource.indexOf("未找到结果，可尝试导入作品ID或链接。");
  assert.notEqual(accessDeniedIndex, -1, "Missevan access-denied branch should exist");
  assert.notEqual(emptyResultIndex, -1, "empty-result copy should exist");
  assert.ok(accessDeniedIndex < emptyResultIndex, "access-denied branch should run before empty-result copy");
  assert.match(unifiedSource, /if \(finalResults\.missevan\?\.accessDenied\)[\s\S]*\} else \{[\s\S]*else if \([\s\S]*!hasPlatformMatches\(finalResults\.missevan\)[\s\S]*!hasPlatformMatches\(finalResults\.manbo\)/);
});

test("merged search import branch is protected by pending state", () => {
  const submitStart = searchPanelSource.indexOf("async function runMergedSearch");
  assert.notEqual(submitStart, -1, "merged search submit handler should exist");
  const submitEnd = searchPanelSource.indexOf("return (", submitStart);
  assert.notEqual(submitEnd, -1, "merged search submit handler should end before render");
  const submitSource = searchPanelSource.slice(submitStart, submitEnd);

  assert.match(searchPanelSource, /const searchPendingRef = useRef\(false\)/);
  assert.match(searchPanelSource, /function setSearchPending\(value\)[\s\S]*searchPendingRef\.current = Boolean\(value\)[\s\S]*setIsSearchPending\(Boolean\(value\)\)/);
  assert.match(submitSource, /if \(searchPendingRef\.current\) \{\s*return;\s*\}/);
  assert.match(submitSource, /nextClassified\.action === "import"[\s\S]*setSearchPending\(true\)[\s\S]*await onCrossPlatformImport\?\./);
  assert.match(submitSource, /finally \{\s*setSearchPending\(false\);\s*\}/);
});

test("unified search distinguishes backend failures from valid empty results", () => {
  assert.match(searchPanelSource, /if \(!response\.ok\) \{\s*throw new Error/);

  const unifiedStart = searchPanelSource.indexOf("async function queryUnifiedKeywordSearch");
  const unifiedEnd = searchPanelSource.indexOf("async function runMergedSearch", unifiedStart);
  const unifiedSource = searchPanelSource.slice(unifiedStart, unifiedEnd);
  const failedIndex = unifiedSource.indexOf('showBlockingNotice("搜索失败"');
  const emptyIndex = unifiedSource.indexOf("未找到结果，可尝试导入作品ID或链接。");

  assert.notEqual(failedIndex, -1, "backend failure notice should exist");
  assert.notEqual(emptyIndex, -1, "valid empty-result notice should remain");
  assert.ok(failedIndex < emptyIndex, "backend failures should be handled before valid empty results");
  assert.match(unifiedSource, /\.every\(\(\{ result \}\) => !result\?\.success && !result\?\.accessDenied\)/);
  assert.match(unifiedSource, /部分平台搜索失败/);
  assert.match(unifiedSource, /result\?\.error \|\| result\?\.unavailable/);
  assert.doesNotMatch(unifiedSource, /isDesktopApp \|\| result\?\.error/);
});

test("route-restored searches wait for the active request instead of being discarded", () => {
  const restoreEffectStart = searchPanelSource.indexOf("useEffect(() => {", searchPanelSource.indexOf("const restoreSearchCategory"));
  assert.notEqual(restoreEffectStart, -1, "route restore effect should exist");
  const restoreEffectEnd = searchPanelSource.indexOf("async function runMergedSearch", restoreEffectStart);
  assert.notEqual(restoreEffectEnd, -1, "route restore effect should end before the submit handler");
  const restoreEffectSource = searchPanelSource.slice(restoreEffectStart, restoreEffectEnd);

  assert.match(restoreEffectSource, /isSearchPending\s*\|\|\s*searchPendingRef\.current/);
  assert.match(restoreEffectSource, /lastRestoredSearchSignatureRef\.current = restoreSearchSignature/);
  assert.match(restoreEffectSource, /\[isSearchPending, restoreSearchCategory, restoreSearchKeyword, restoreSearchSignature\]/);
  assert.ok(
    restoreEffectSource.indexOf("isSearchPending") < restoreEffectSource.indexOf("lastRestoredSearchSignatureRef.current = restoreSearchSignature"),
    "pending route restores must not be marked complete before they can run",
  );
});

test("programmatic drama opens keep the search route platform aligned with injected results", () => {
  const openPlatformStart = toolViewSource.indexOf("function openSearchPlatform");
  const openPlatformEnd = toolViewSource.indexOf("function changeSearchCategory", openPlatformStart);
  assert.notEqual(openPlatformStart, -1, "search platform opener should exist");
  assert.notEqual(openPlatformEnd, -1, "search platform opener should end before category changes");
  const openPlatformSource = toolViewSource.slice(openPlatformStart, openPlatformEnd);

  assert.match(openPlatformSource, /navigateToolRoute\(\{ view: "search", q: "", platform: normalizedPlatform \}\)/);
  assert.doesNotMatch(openPlatformSource, /navigateCurrentPlatform\("search"\)/);
  assert.doesNotMatch(toolViewSource, /navigateToolRoute\(\{ view: "search" \}\);\s*openSearchPlatform/);
});

test("backend unified search uses coupled API fallback and library card details", () => {
  const routeStart = serverSource.indexOf('app.get("/unified-search"');
  assert.notEqual(routeStart, -1, "unified search route should exist");
  const routeEnd = serverSource.indexOf('app.get("/search"', routeStart);
  assert.notEqual(routeEnd, -1, "unified search route should sit before the legacy Missevan search route");
  const routeSource = serverSource.slice(routeStart, routeEnd);

  assert.match(routeSource, /Promise\.all\(\[\s*ensureInfoStoreReadyForSearch\(missevanInfoStore\),\s*ensureInfoStoreReadyForSearch\(manboInfoStore\),\s*ensureInfoStoreReadyForSearch\(cvInfoStore\),\s*\]\)/);
  assert.match(serverSource, /async function ensureInfoStoreReadyForSearch\(store\)[\s\S]*if \(!store\.loaded\)[\s\S]*void ensureInfoStoreLoaded\(store\)/);
  assert.equal(routeSource.match(/refreshMissevanCooldownState/g)?.length ?? 0, 0);
  assert.match(routeSource, /runMissevanLibraryUnifiedSearch/);
  assert.match(routeSource, /runManboLibraryUnifiedSearch/);
  assert.match(routeSource, /runMissevanLibraryUnifiedSearch\(normalizedKeyword, offset, limit, "strict"\)/);
  assert.match(routeSource, /runManboLibraryUnifiedSearch\(normalizedKeyword, offset, limit, "strict"\)/);
  assert.match(routeSource, /runMissevanLibraryUnifiedSearch\(normalizedKeyword, offset, limit, "compatible"\)/);
  assert.match(routeSource, /runManboLibraryUnifiedSearch\(normalizedKeyword, offset, limit, "compatible"\)/);
  assert.match(routeSource, /const shouldRunCompatibilitySearch = !hasUnifiedSearchMatches\(missevanLibraryResult\) &&\s*!hasUnifiedSearchMatches\(manboLibraryResult\)/);
  const strictSearchIndex = routeSource.indexOf('runMissevanLibraryUnifiedSearch(normalizedKeyword, offset, limit, "strict")');
  const compatibleSearchIndex = routeSource.indexOf('runMissevanLibraryUnifiedSearch(normalizedKeyword, offset, limit, "compatible")');
  assert.ok(strictSearchIndex >= 0 && strictSearchIndex < compatibleSearchIndex);
  assert.match(routeSource, /if \(shouldRunCompatibilitySearch\) \{/);
  assert.match(routeSource, /Promise\.allSettled\(\[\s*runMissevanLibraryUnifiedSearch\(normalizedKeyword, offset, limit, "strict"\),\s*runManboLibraryUnifiedSearch\(normalizedKeyword, offset, limit, "strict"\),\s*\]\)/);
  assert.doesNotMatch(routeSource, /buildUnifiedSearchFallbackPlan/);
  assert.match(routeSource, /const shouldRunApiFallback = !hasUnifiedSearchMatches\(missevanLibraryResult\) &&\s*!hasUnifiedSearchMatches\(manboLibraryResult\)/);
  assert.match(routeSource, /if \(!shouldRunApiFallback\)[\s\S]*usedApiFallback/);
  assert.match(routeSource, /Promise\.allSettled\(\[\s*runMissevanApiUnifiedSearch[\s\S]*runManboApiUnifiedSearch/);
  assert.match(serverSource, /async function hydrateMissevanApiSearchBaseRecord\(record\)[\s\S]*payment_label: getMissevanPaymentLabel\(card\)/);
  assert.match(serverSource, /runMissevanApiUnifiedSearch\(keyword, offset, limit\)[\s\S]*hydrateMissevanApiSearchBaseRecord/);
  assert.match(serverSource, /search_access_denied: true/);
  assert.match(serverSource, /resolvedResults\.some\(\(item\) => item\?\.search_access_denied === true\)/);
  assert.match(serverSource, /\.\.\.\(accessDenied \? \{ accessDenied: true \} : \{\}\)/);
  assert.doesNotMatch(routeSource, /hydrateMissevanSearchRecord/);
  assert.doesNotMatch(routeSource, /hydrateManboSearchRecord/);
  assert.match(routeSource, /results:\s*\{\s*missevan:[\s\S]*manbo:/);
  assert.match(routeSource, /usedApiFallback/);
  assert.match(serverSource, /results = pagedRecords\.map\(buildMissevanSearchFallbackCard\)/);
  assert.match(serverSource, /const hydratedResults = pagedRecords\.map\(buildManboSearchFallbackCard\)/);
  assert.match(serverSource, /metrics_status: "pending"/);
  assert.match(routeSource, /app\.post\("\/search-card-metrics", searchCardMetricsLimiter/);
  assert.match(routeSource, /SEARCH_CARD_METRICS_TIMEOUT_MS/);
  assert.match(routeSource, /METRICS_BUSY/);
  assert.match(routeSource, /card_patch: result\.cardPatch/);
  assert.match(serverSource, /let rewardNum = null;[\s\S]*fetchRewardDetailMeta\(id, \{[\s\S]*\.\.\.requestOptions,[\s\S]*signal,[\s\S]*\}\)[\s\S]*if \(failureFields\.failureKind === "cancelled" \|\| isMissevanAccessDenied\(error\)\)[\s\S]*reward_num: rewardNum/);
  assert.match(serverSource, /needpay: Boolean\(record\?\.needpay\)/);
  assert.match(serverSource, /vipFree: Number\(record\?\.vipFree/);
  assert.match(serverSource, /is_member: Boolean\(node\?\.is_member\)/);
  assert.match(serverSource, /cover: normalizeTextValue\(node\?\.cover\)/);
  assert.match(serverSource, /function parseLibrarySearchExpression\(keyword\)/);
  assert.match(serverSource, /const QUERY_COMMA_SEPARATOR_PATTERN = \/\[,，\]\+\/u/);
  assert.match(serverSource, /function tokenizeSearchAndTerms\(value\)/);
  assert.match(serverSource, /function buildCompoundScoredMatches\(records, keyword, buildTermMatches\)/);
  assert.match(serverSource, /isPureSeasonQueryTerm/);
});

test("search cards refresh active-platform metrics without blocking actions", () => {
  assert.match(searchPanelSource, /searchGenerationRef/);
  assert.match(toolViewSource, /useSearchCardMetrics/);
  assert.doesNotMatch(toolViewSource, /refreshSearchMetricItems/);
  assert.match(searchCardMetricsSource, /export function createSearchCardMetricsController/);
  assert.match(searchCardMetricsSource, /const concurrency = platform === "manbo" \? 2 : 1/);
  assert.match(appUtilsSource, /\["pending", "loading", "error", "access_denied"\]/);
  assert.match(searchCardMetricsSource, /String\(item\?\.metrics_status\) === "loading"[\s\S]*metrics_status: "pending"/);
  assert.match(searchCardMetricsSource, /mergeMissingSearchCardFields/);
  assert.match(searchCardMetricsSource, /typeof patch === "function" \? patch\(item\) : patch/);
  assert.match(searchCardMetricsSource, /\.\.\.mergeFields\(currentItem, payload\.card_patch\)/);
  assert.match(searchCardMetricsSource, /const queue = selectQueue\(items, resultSource\)/);
  assert.match(appUtilsSource, /return resultSource === "manual" \? candidates : candidates\.slice\(0, 5\)/);
  assert.match(searchCardMetricsSource, /code === "METRICS_RATE_LIMITED" && resultSource === "manual"/);
  assert.match(searchCardMetricsSource, /headers\?\.get\?\.\("Retry-After"\)/);
  assert.match(searchCardMetricsSource, /await waitForRetry\(controller\.signal, retryAfterSeconds \* 1000 \+ 250\)/);
  assert.match(searchCardMetricsSource, /\/search-card-metrics/);
  assert.match(searchCardMetricsSource, /const scheduledBrowseState = controller\.getCurrentBrowseState\(\)/);
  assert.match(viteConfigSource, /"\/unified-search": backendTarget/);
  assert.match(viteConfigSource, /"\/search-card-metrics": backendTarget/);
  assert.match(toolViewSource, /onRetryMetrics: retrySearchCardMetrics/);
  assert.match(searchResultsSource, /buildSearchCardMetricDisplay\(platform, item\)/);
  assert.match(searchResultsSource, /getSearchCardMetricStatus\(item\)/);
  assert.match(searchResultsSource, /hasSearchCardMetricFailure\(platform, item\)/);
  assert.match(searchResultsSource, /const metricsFailed = hasSearchCardMetricFailure\(platform, item\)/);
  assert.match(searchResultsSource, /metricsFailed \?/);
  assert.match(searchCardMetricDisplaySource, /正在获取/);
  assert.match(searchCardMetricDisplaySource, /获取失败/);
  assert.match(searchCardMetricDisplaySource, /暂不可用/);
  assert.match(searchCardMetricDisplaySource, /return String\(item\?\.metrics_status \|\| "pending"\)/);
  assert.match(searchCardMetricDisplaySource, /field: "view_count", label: "总播放量"/);
  assert.match(searchCardMetricDisplaySource, /field: "subscription_num", label: "追剧人数"/);
  assert.match(searchCardMetricDisplaySource, /field: "reward_num", label: "打赏人数"/);
  assert.match(searchCardMetricDisplaySource, /field: "subscription_num", label: "收藏数"/);
  assert.match(searchCardMetricDisplaySource, /field: "diamond_value", label: "投喂总数"/);
  assert.match(searchCardMetricDisplaySource, /field: "pay_count", label: "付费人数"/);
  assert.match(searchCardMetricDisplaySource, /field: "member_listen_count", label: "收听人数"/);
  assert.match(searchCardMetricDisplaySource, /item\?\.revenue_type !== "episode"/);
  assert.match(searchCardMetricDisplaySource, /status === "pending" \|\| status === "loading"/);
  assert.match(searchCardMetricDisplaySource, /status === "access_denied"/);
  assert.match(searchCardMetricDisplaySource, /isValidSearchCardMetricNumber\(value\)/);
  assert.match(searchCardMetricDisplaySource, /field === "pay_count" \|\| field === "member_listen_count"/);
  assert.match(searchCardMetricDisplaySource, /Number\(value\) === 0/);
  assert.match(searchCardMetricDisplaySource, /value: valid \? formatPlainNumber\(value\) : getUnavailableSearchCardMetricText\(field\)/);
  assert.match(searchCardMetricsSource, /export function clearSearchCardDynamicMetrics\(\)/);
  assert.match(searchCardMetricsSource, /view_count[\s\S]*subscription_num[\s\S]*reward_num[\s\S]*diamond_value[\s\S]*pay_count[\s\S]*member_listen_count/);
  assert.match(searchCardMetricsSource, /playCountWan: ""/);
  assert.match(searchCardMetricsSource, /if \(isAborted\) \{\s*continue;\s*\}/);
  assert.match(toolViewSource, /terminalFailureMetrics = \["error", "access_denied"\]/);
  assert.match(toolViewSource, /\.\.\.terminalFailureMetrics/);
  assert.match(indexCssSource, /metric-motion-play/);
  assert.match(indexCssSource, /metric-motion-heart/);
  assert.match(indexCssSource, /metric-motion-reward/);
  assert.match(serverSource, /const localRecord = !desktopApp && item\.type === "drama"[\s\S]*buildMissevanSearchFallbackCard\(localRecord\)/);
  assert.match(serverSource, /manboInfoStore\.byDramaId\.get\(String\(item\.raw\)\)[\s\S]*buildManboSearchFallbackCard\(localRecord\)/);
});

test("search result collection state stays in pure transforms outside ToolView", () => {
  assert.match(toolViewSource, /from "@\/app\/searchResultsState"/);
  assert.match(toolViewSource, /resetSearchResultsState\(state\)/);
  assert.match(toolViewSource, /setSearchResultsState\(state, results, source, meta\)/);
  assert.match(toolViewSource, /setManualSearchResultsState\(state, results, meta\)/);
  assert.match(toolViewSource, /setVisibleSearchResults\(state, nextResults\)/);
  assert.match(toolViewSource, /updateSearchResultsPage\(state, page, results, meta\)/);
  assert.match(toolViewSource, /appendSearchResultsPage\(current, incomingResults, \{/);
  assert.match(toolViewSource, /getSearchResultCount\(platformStates\.missevan\)/);
  assert.doesNotMatch(toolViewSource, /function getAllSearchResults\(/);
  assert.doesNotMatch(toolViewSource, /function mergeSearchResults\(/);
  assert.match(searchResultsStateSource, /export function resetSearchResultsState/);
  assert.match(searchResultsStateSource, /export function setSearchResultsState/);
  assert.match(searchResultsStateSource, /export function setManualSearchResultsState/);
  assert.match(searchResultsStateSource, /export function updateSearchResultsPage/);
  assert.match(searchResultsStateSource, /export function appendSearchResultsPage/);
});

test("Railway leaves dependency installation to the builder and starts the server directly", () => {
  assert.match(railwaySource, /"buildCommand": "npm run build"/);
  assert.doesNotMatch(railwaySource, /"buildCommand": "npm ci/);
  assert.match(railwaySource, /"startCommand": "node server\.js"/);
});

test("unified search panels are unframed", () => {
  assert.doesNotMatch(searchPanelSource, /CardContent/);
  assert.doesNotMatch(searchPanelSource, /<Card/);
  assert.match(searchPanelSource, /return \(\s*<form[\s\S]*className=\{`flex w-full flex-col gap-1\.5 \$\{className\}`\.trim\(\)\}/);
  assert.match(searchResultsSource, /TabsList className="h-9 max-w-full justify-start"/);
});

test("search result platform tabs live directly on the page background with counts", () => {
  assert.match(searchResultsSource, /platformTabs = \[\]/);
  assert.match(searchResultsSource, /activePlatform = platform/);
  assert.match(searchResultsSource, /platformResultCounts = \{\}/);
  assert.match(searchResultsSource, /onPlatformChange/);
  assert.match(searchResultsSource, /function getPlatformResultCountText\(nextPlatform\)/);
  assert.doesNotMatch(searchResultsSource, /<Card className="min-w-0 py-0 pt-2\.5 pb-4">/);
  assert.match(searchResultsSource, /<div className="mb-3">[\s\S]*<Tabs className="w-fit max-w-full shrink-0"/);
  assert.match(searchResultsSource, /<Tabs className="w-fit max-w-full shrink-0" value=\{activePlatform\} onValueChange=\{onPlatformChange\}/);
  assert.match(searchResultsSource, /PlatformTabLabel platform=\{item\.key\} iconClassName="size-3\.5"/);
  assert.match(searchResultsSource, /getPlatformResultCountText\(item\.key\)/);
  assert.doesNotMatch(searchResultsSource, /border-b border-border\/75 pb-1\.5/);
  assert.match(searchResultsSource, /<div className="grid gap-3 sm:gap-4">[\s\S]*<Card[\s\S]*key=\{item\.id\}[\s\S]*data-search-result-id/);
  assert.doesNotMatch(searchResultsSource, /showResultsHeader \? "mt-3 divide-y divide-border\/75"/);
  const platformTabsStart = searchResultsSource.indexOf('<Tabs className="w-fit max-w-full shrink-0" value={activePlatform}');
  const platformTabsEnd = searchResultsSource.indexOf("</Tabs>", platformTabsStart);
  assert.notEqual(platformTabsStart, -1, "platform tabs should render inside SearchResults");
  assert.notEqual(platformTabsEnd, -1, "platform tabs should close inside SearchResults");
  const platformTabsSource = searchResultsSource.slice(platformTabsStart, platformTabsEnd);
  assert.match(platformTabsSource, /data-platform=\{item\.key\}/);
  assert.match(platformTabsSource, /className="h-7 min-w-\[3\.75rem\] flex-none px-1 text-xs sm:min-w-\[5\.25rem\] sm:px-2 sm:text-sm"/);
});

test("global search input area supports header layout and compact controls", () => {
  assert.doesNotMatch(searchPanelSource, /Textarea/);
  assert.doesNotMatch(searchPanelSource, /Trash2Icon/);
  assert.doesNotMatch(searchPanelSource, /搜索 \/ 导入/);
  assert.match(searchPanelSource, /Popover/);
  assert.match(searchPanelSource, /searchHelpText/);
  assert.match(
    searchPanelSource,
    /空格表示 AND ，逗号表示 OR；非单独出现的“广播剧”“有声剧”可被识别为剧集类型。例如：/
  );
  assert.match(searchPanelSource, /“回信 广播剧” = 包含 “回信” 且类型为广播剧/);
  assert.match(searchPanelSource, /function blurSearchControl\(formElement\)/);
  assert.doesNotMatch(searchPanelSource, /function openSearchHelp\(\)/);
  assert.doesNotMatch(searchPanelSource, /onFocus=\{[^}]*SearchHelp/);
  assert.match(searchPanelSource, /<Popover open=\{searchHelpOpen\} onOpenChange=\{\(open\) => \{[\s\S]*closeSuggestions\(\);[\s\S]*setSearchHelpOpen\(open\)/);
  assert.match(searchPanelSource, /<PopoverTrigger asChild>[\s\S]*aria-label="搜索语法说明"[\s\S]*aria-expanded=\{searchHelpOpen\}[\s\S]*aria-controls="search-syntax-help"[\s\S]*>\s*\?/);
  assert.match(searchPanelSource, /<PopoverContent[\s\S]*id="search-syntax-help"/);
  assert.match(searchPanelSource, /className = ""/);
  assert.doesNotMatch(searchPanelSource, /descriptionClassName = ""/);
  assert.doesNotMatch(searchPanelSource, /showDescription = true/);
  assert.match(searchPanelSource, /placeholder = "请输入关键词、ID、分享链接。"/);
  assert.match(searchPanelSource, /onSearchCommit/);
  assert.match(searchPanelSource, /onSearchPendingChange/);
  assert.match(toolNavigationSource, /setSearchRouteRestoreKeyword\(nextRouteState\.view === "search" \? nextRouteState\.q : ""\)/);
  assert.match(toolViewSource, /toolRouteState\.q === searchRouteRestoreKeyword/);
  assert.match(searchPanelSource, /type="submit"[\s\S]*aria-label="搜索"/);
  assert.match(searchPanelSource, /disabled=\{isSearchPending \|\| suggestionOpenPending \|\| suggestionsDisabled\}/);
  assert.doesNotMatch(searchPanelSource, /disabled=\{isSearchPending \|\| !hasKeyword\}/);
  assert.match(searchPanelSource, /<SearchIcon className="size-5" \/>/);
  assert.match(searchPanelSource, /hasKeyword \? \(/);
  assert.match(searchPanelSource, /type="button"[\s\S]*aria-label="清空输入"[\s\S]*<XIcon className="size-5" \/>/);
  assert.match(searchPanelSource, /<input[\s\S]*className=\{`h-12 w-full rounded-lg border border-border\/80 bg-white pl-11 \$\{hasKeyword \? "pr-\[5\.25rem\]" : "pr-11"\}/);
  assert.doesNotMatch(searchPanelSource, /const searchDescription = /);
  assert.doesNotMatch(toolViewSource, /fullSearchPlaceholder/);
  assert.match(toolViewSource, /placeholder="请输入关键词、ID、分享链接。"/);
  assert.match(toolViewSource, /onSearchCommit=\{commitGlobalSearchNavigation\}/);
  assert.match(toolViewSource, /onSearchPendingChange=\{setGlobalSearchPending\}/);
  assert.match(searchPanelSource, /onSubmit=\{\(event\) => \{[\s\S]*event\.preventDefault\(\);[\s\S]*setSearchHelpOpen\(false\);[\s\S]*blurSearchControl\(event\.currentTarget\);[\s\S]*runMergedSearch\(\);/);
  assert.match(searchPanelSource, /event\.key === "Enter" && suggestions\.items\[suggestions\.selectedIndex\]/);
});

test("search suggestion drama opens preserve their usage action through frontend and backend", () => {
  assert.match(searchPanelSource, /usageAction: "search_suggestion_open_search_result"/);
  assert.match(searchPanelSource, /usageSource: "search_suggestion"/);
  assert.match(toolViewSource, /const normalizedUsageAction = \[[^\]]*"search_suggestion_open_search_result"/);
  assert.match(serverSource, /function normalizeDramaCardUsageAction\(value\)[\s\S]*?"search_suggestion_open_search_result"/);
  assert.match(serverSource, /if \(action\.endsWith\("_open_search_result"\)\) \{\s*return "search_result_open";/);
});

test("mobile batch action menu separates 44px hit areas from compact visuals", () => {
  assert.match(searchResultsSource, /const mobileActionHitAreaClass = "relative h-11 min-h-11 w-full min-w-0/);
  assert.match(searchResultsSource, /const mobileActionVisualClass = `pointer-events-none absolute -inset-x-px top-1\/2 h-9 w-auto min-w-0 -translate-y-1\/2/);
  assert.match(searchResultsSource, /const batchSwitchHitAreaClass = "relative block h-11 min-h-11 w-full min-w-0/);
  assert.match(searchResultsSource, /const batchSwitchVisualClass = "absolute inset-x-0 top-1\/2 flex h-9 w-full min-w-0 -translate-y-1\/2/);
  assert.match(searchResultsSource, /const mobileManagementVisualClass = "border-border\/70 bg-background\/84/);
  assert.match(searchResultsSource, /const mobileBatchTextClass = "text-xs! font-medium"/);
  assert.match(searchResultsSource, /function MobileBatchButton\(\{ variant = "outline", visualClassName = "", children, \.\.\.props \}\)/);
  assert.match(searchResultsSource, /cn\(buttonVariants\(\{ variant, size: "sm" \}\), mobileActionVisualClass, visualClassName\)/);
  assert.match(searchResultsSource, /grid gap-0 rounded-lg/);
  assert.match(searchResultsSource, /className="grid grid-cols-4 gap-1"/);
  assert.doesNotMatch(searchResultsSource, /hasImportedResults|importedResults|importedDramaIdSet/);
  assert.match(searchResultsSource, /<span>作品<\/span>[\s\S]*<span>付费<\/span>[\s\S]*清空[\s\S]*导入/);
  assert.match(searchResultsSource, /className="grid grid-cols-3 gap-1"/);
  assert.equal(searchResultsSource.match(/visualClassName=\{mobileManagementVisualClass\}/g)?.length ?? 0, 2);
  assert.match(searchResultsSource, /function ActionPanel\(\{ variant = "desktop" \}\)/);
});

test("ongoing titles keep content type badges visible while truncating long names", () => {
  const ongoingTitleStart = ongoingPanelSource.indexOf("function OngoingTitle");
  const ongoingTitleEnd = ongoingPanelSource.indexOf("function buildProxyImageUrl", ongoingTitleStart);
  const ongoingTitleSource = ongoingPanelSource.slice(ongoingTitleStart, ongoingTitleEnd);
  const titleButtonStart = ongoingTitleSource.search(/<button\s+type="button"/);
  assert.notEqual(titleButtonStart, -1, "title button markup should exist");
  const titleButtonEnd = ongoingTitleSource.indexOf("</button>", titleButtonStart);
  assert.notEqual(titleButtonEnd, -1, "title button should have a closing tag");
  const titleButtonMarkup = ongoingTitleSource.slice(titleButtonStart, titleButtonEnd);

  assert.doesNotMatch(ongoingPanelSource, /text-lg! font-semibold! leading-6!/);
  assert.match(ongoingPanelSource, /text-base! font-semibold! leading-5!/);
  assert.doesNotMatch(ongoingPanelSource, /grid-cols-\[minmax\(0,1fr\)_auto\]/);
  assert.match(ongoingTitleSource, /className="relative min-w-0 max-h-\[42px\] overflow-hidden"/);
  assert.match(titleButtonMarkup, /className="block w-full rounded-sm[\s\S]*underline underline-offset-4/);
  assert.match(ongoingTitleSource, /measure\.style\.width = `\$\{container\.clientWidth\}px`/);
  assert.match(ongoingTitleSource, /const maxHeight = lineHeight \* 2 \+ 2/);
  assert.match(ongoingTitleSource, /const fitsWithinTwoLines = \(candidate\) =>/);
  assert.match(ongoingTitleSource, /measure\.getBoundingClientRect\(\)\.height <= maxHeight/);
  assert.match(ongoingTitleSource, /invisible absolute left-0 top-0 block whitespace-normal/);
  assert.match(ongoingTitleSource, /if \(fitsWithinTwoLines\(normalizedTitle\)\)[\s\S]*setVisibleTitle/);
  assert.match(ongoingTitleSource, /new ResizeObserver\(scheduleUpdate\)/);
  assert.match(ongoingTitleSource, /document\.fonts\?\.ready/);
  assert.match(ongoingTitleSource, /const titleCharacters = Array\.from\(normalizedTitle\)/);
  assert.match(ongoingTitleSource, /const truncatedTitle = `\$\{titleCharacters\.slice\(0, low\)\.join\(""\)\.trimEnd\(\)\}…`/);
  assert.doesNotMatch(ongoingPanelSource, /ongoingTitleUnderlineClassName/);
  assert.doesNotMatch(ongoingPanelSource, /\[background-size:100%_2px\]/);
  assert.doesNotMatch(ongoingPanelSource, /\[box-decoration-break:clone\]/);
  assert.doesNotMatch(ongoingPanelSource, /getInlineTaggedTitleDisplayText/);
  assert.match(ranksPanelSource, /getInlineTaggedTitleDisplayText/);
  assert.match(appUtilsSource, /export function getInlineTaggedTitleDisplayText/);
  assert.match(ongoingPanelSource, /titleTags\.map/);
  assert.match(ongoingPanelSource, /ml-1 inline-flex/);
  assert.match(ongoingPanelSource, /shrink-0/);
  assert.match(ongoingPanelSource, /<span className="min-w-0 break-words">\{String\(item\.main_cv_text/);
  assert.doesNotMatch(ongoingPanelSource, /line-clamp-2 min-w-0 break-words/);
  assert.match(ongoingPanelSource, /<MicIcon aria-label="主要CV" className="mt-\[3px\] size-3\.5 shrink-0"/);
});

test("title display truncation does not replace original search payload names", () => {
  assert.match(ongoingPanelSource, /name: item\.name/);
  assert.doesNotMatch(ongoingPanelSource, /name: displayTitle/);
  assert.match(ranksPanelSource, /name: item\.name/);
  assert.doesNotMatch(ranksPanelSource, /name: displayTitle/);
});

test("ongoing mobile filter tabs use compact borderless pills", () => {
  assert.match(ongoingPanelSource, /const mobileOngoingTextTabsListClassName =\s*\n\s*"grid h-9 min-h-9 w-fit/);
  assert.match(ongoingPanelSource, /const mobileOngoingPlatformTabClassName =\s*\n\s*"h-7 min-h-7 min-w-0 px-3 text-sm!"/);
  assert.match(ongoingPanelSource, /const mobileOngoingMetricTabClassName =\s*\n\s*"h-auto min-h-8 min-w-max flex-none justify-center px-2\.5 text-xs!"/);
  assert.match(ongoingPanelSource, /variant="line"[\s\S]*className=\{`\$\{mobileOngoingTextTabsListClassName\} grid-cols-2 \[&_\.platform-tab-label-text\]:hidden`\}/);
  assert.match(ongoingPanelSource, /aria-label=\{`\$\{platformName\}平台，\$\{countLabel\}`\}/);
  assert.match(ongoingPanelSource, /count == null \? "作品数量暂未加载" : `\$\{count\}部作品`/);
  assert.match(ongoingPanelSource, /<span className="tabular-nums">\{count \?\? "—"\}<\/span>/);
  assert.match(ongoingPanelSource, /aria-label="选择排序指标"[\s\S]*className="flex h-auto min-h-9 max-w-full flex-wrap justify-end gap-1 p-0\.5"/);
  assert.match(ongoingPanelSource, /sortMetricOptions\.map\(\(\{ key, label \}\)/);
  assert.match(ongoingPanelSource, /selectedPlatform === "manbo" \? "付费\/收听" : "追剧"/);
  assert.doesNotMatch(ongoingPanelSource, /选择增量周期|"3d": "3日"|"30d": "30日"/);
  assert.match(ongoingPanelSource, /data-platform=\{platform\}/);
  assert.doesNotMatch(ongoingPanelSource, /text-shadow:0_1px_6px_color-mix/);
  assert.match(ongoingPanelSource, /className="flex min-h-8 flex-wrap items-center justify-between gap-2 sm:hidden"/);
  assert.match(ongoingPanelSource, /data-touch="compact"[\s\S]*className=\{`\$\{mobileOngoingPlatformTabClassName\}/);
  assert.match(ongoingPanelSource, /data-touch="compact"[\s\S]*className=\{mobileOngoingMetricTabClassName\}/);
});

test("web ongoing and ranks filters use shared lightweight capsules", () => {
  assert.match(ongoingPanelSource, /const desktopOngoingTextTabsListClassName =\s*\n\s*"inline-flex h-9 min-h-9 w-fit justify-start"/);
  assert.match(ongoingPanelSource, /const desktopOngoingTabClassName =\s*\n\s*"h-7 min-h-7 min-w-max px-3 text-sm!"/);
  assert.match(ongoingPanelSource, /platform === selectedPlatform \? desktopOngoingSelectedPlatformTabClassName : ""/);
  assert.match(ongoingPanelSource, /<Tabs value=\{selectedMetric\} onValueChange=\{updateMetric\}/);
  assert.match(ongoingPanelSource, /aria-label="选择排序指标" className=\{`\$\{desktopOngoingTextTabsListClassName\} gap-2`\}/);
  assert.match(ongoingPanelSource, /sm:gap-10[\s\S]*lg:gap-12/);
  assert.match(ongoingPanelSource, /className=\{`\$\{desktopOngoingTextTabsListClassName\} gap-4`\}/);
  assert.doesNotMatch(ongoingPanelSource, /className=\{`\$\{desktopOngoingTextTabsListClassName\} gap-6`\}/);
  assert.doesNotMatch(ongoingPanelSource, /className=\{`\$\{desktopOngoingTextTabsListClassName\} gap-5`\}/);
  assert.doesNotMatch(ongoingPanelSource, /className="grid w-full grid-cols-2 sm:w-fit"/);
  assert.doesNotMatch(ongoingPanelSource, /className="grid w-full grid-cols-3 sm:w-fit"/);

  assert.match(ranksPanelSource, /const desktopTextTabsListClassName =\s*\n\s*"inline-flex h-9 min-h-9 w-fit justify-start"/);
  assert.match(ranksPanelSource, /const desktopTextTabClassName =\s*\n\s*"h-7 min-h-7 min-w-0 px-3 text-sm!"/);
  assert.match(ranksPanelSource, /platform\.key === selectedPlatform \? desktopSelectedPlatformTabClassName : ""/);
  assert.match(ranksPanelSource, /item\.key === category\?\.key \? desktopSelectedTabClassName : ""/);
  assert.match(ranksPanelSource, /const desktopRankToolbarClassName = "flex min-w-0 flex-nowrap items-center gap-3"/);
  assert.match(ranksPanelSource, /const desktopRankControlsClassName = "flex shrink-0 items-center gap-3"/);
  assert.match(ranksPanelSource, /className=\{`\$\{desktopTextTabsListClassName\} gap-1`\}/);
  assert.doesNotMatch(ranksPanelSource, /className=\{`\$\{desktopTextTabsListClassName\} gap-6`\}/);
  assert.doesNotMatch(ranksPanelSource, /className=\{`\$\{desktopTextTabsListClassName\} gap-5`\}/);
  assert.doesNotMatch(ranksPanelSource, /className="grid w-full grid-cols-2 justify-stretch sm:w-fit lg:inline-flex lg:justify-start"/);
  assert.doesNotMatch(ranksPanelSource, /className="grid w-full justify-stretch sm:w-fit lg:inline-flex lg:justify-start"/);
});

test("batch action counters remain scoped to the active result platform", () => {
  assert.match(searchResultsSource, /const actionResults = allResults\.length \? allResults : results/);
  assert.match(searchResultsSource, /const selectedDramaCount = actionResults\.filter/);
  assert.match(searchResultsSource, /const selectedEpisodeCount = selectedEpisodes\.length/);
  assert.doesNotMatch(searchResultsSource, /const importedDramaCount/);
  assert.match(searchResultsSource, /function areAllResultsSelected\(\) \{\s*return results\.length > 0 && results\.every\(\(result\) => result\.checked\);/);
  assert.match(searchResultsSource, /function setAllResultsChecked\(checked\)[\s\S]*nextResults\.forEach\(\(result\) => \{\s*result\.checked = Boolean\(checked\);/);
  assert.match(searchResultsSource, /<span>作品全选<\/span>[\s\S]*<span>付费全选<\/span>/);
  assert.doesNotMatch(searchResultsSource, /\{hasImportedResults \? <div className="grid gap-2">/);

  assert.match(toolViewSource, /dramas: currentBrowseState\?\.dramas \|\| \[\]/);
  assert.match(toolViewSource, /allResults: getAllSearchResults\(currentBrowseState\)/);
  assert.match(toolViewSource, /selectedEpisodes: currentBrowseState\?\.selectedEpisodesSnapshot \|\| \[\]/);
  assert.match(toolViewSource, /platform: activeBrowsePlatform/);
});

test("search metric legend is permanent on web and toggled on mobile", () => {
  assert.match(searchResultsSource, /export function MetricLegend/);
  assert.match(searchWorkspaceSource, /import \{ MetricLegend, SearchResults \} from "@\/app\/SearchResults";/);
  assert.match(toolViewSource, /const \[searchMetricLegendOpen, setSearchMetricLegendOpen\] = useState\(false\)/);
  assert.match(searchWorkspaceSource, /<div className="hidden sm:block">\s*<MetricLegend \/>/);
  assert.match(searchWorkspaceSource, /legend\.open \? \(\s*<div id="search-metric-legend" className="sm:hidden">\s*<MetricLegend \/>/);
  assert.match(searchWorkspaceSource, /metricLegendOpen=\{legend\.open\}/);
  assert.match(searchWorkspaceSource, /onToggleMetricLegend=\{legend\.onToggle\}/);
  assert.doesNotMatch(searchPanelSource, /aria-controls="search-metric-legend"/);
  assert.match(searchResultsSource, /aria-controls="search-metric-legend"/);
  assert.match(searchResultsSource, /aria-expanded=\{metricLegendOpen\}/);
  assert.match(searchResultsSource, /className="shrink-0 text-sm! font-semibold leading-5 text-primary underline-offset-4 hover:underline sm:hidden"/);
  assert.match(searchResultsSource, /aria-label=\{metricLegendOpen \? "收起统计图例" : "展开统计图例"\}/);
  assert.match(searchResultsSource, />\s*图例\s*<\/button>/);
  assert.match(searchResultsSource, /const showResultsHeader = platformTabs\.length > 1 \|\| canToggleMetricLegend/);

  const searchPanelIndex = toolViewSource.indexOf("<SearchPanel");
  const workspaceIndex = toolViewSource.indexOf("<SearchWorkspace");
  assert.notEqual(workspaceIndex, -1, "search workspace should render");
  assert.notEqual(searchPanelIndex, -1, "global search panel should render before search workspace");
  const legendIndex = searchWorkspaceSource.indexOf("<MetricLegend");
  const searchResultsIndex = searchWorkspaceSource.indexOf("<SearchResults", legendIndex);
  assert.notEqual(legendIndex, -1, "metric legend should render in search page branch");
  assert.notEqual(searchResultsIndex, -1, "search results should render after the metric legend");
  assert.ok(searchPanelIndex < workspaceIndex, "search panel should live above the lazy search workspace");
  assert.ok(legendIndex < searchResultsIndex, "metric legend should render above search results");

  assert.doesNotMatch(searchResultsSource, /results\.length \? <MetricLegend className="lg:hidden"/);
  const asideStart = searchResultsSource.indexOf("<aside");
  const asideEnd = searchResultsSource.indexOf("</aside>", asideStart);
  assert.notEqual(asideStart, -1, "search results desktop aside should still exist");
  assert.notEqual(asideEnd, -1, "search results desktop aside should close");
  const asideSource = searchResultsSource.slice(asideStart, asideEnd);
  assert.doesNotMatch(asideSource, /<MetricLegend/);
});

test("drama previews share responsive surfaces and preserve the intrinsic blue statistics action", () => {
  assert.match(dramaMetricsPreviewSource, /<PopoverContent[\s\S]*w-\[380px\]/);
  assert.match(dramaMetricsPreviewSource, /<SheetContent side="bottom"[\s\S]*max-h-\[80dvh\]/);
  assert.match(dramaMetricsPreviewSource, /data-preview-footer[\s\S]*justify-between[\s\S]*updatedText[\s\S]*ml-auto flex shrink-0 items-center/);
  assert.match(dramaMetricsPreviewSource, /<Button type="button" size="sm"[\s\S]*w-fit[\s\S]*<ArrowRightIcon data-icon="inline-start"/);
  assert.doesNotMatch(dramaMetricsPreviewSource, /formatCompact|formatRankCompact|stat-tasks|getdramas|bg-blue-/);
  assert.match(ongoingPanelSource, /<DramaMetricsPreview[\s\S]*onEnterStatistics=\{\(\) => onClick\(\{ suppressUsageLog: true \}\)\}/);
  assert.match(cvProfileViewSource, /<DramaMetricsPreview[\s\S]*source="cv_profile"/);
  assert.doesNotMatch(dramaMetricsPreviewSource, /RefreshCwIcon|drama_preview_refresh/);
  assert.match(dramaMetricsPreviewSource, /数据获取于：/);
  assert.match(dramaMetricsPreviewSource, /<PopoverContent[\s\S]*data-drama-preview[\s\S]*bg-card/);
  assert.match(dramaMetricsPreviewSource, /<SheetContent[\s\S]*data-drama-preview[\s\S]*bg-card/);
  assert.match(applicationSource, /if \(\["drama_preview_open", "drama_preview_enter_statistics"\]\.includes\(action\)\)[\s\S]*Invalid drama preview usage log payload/);
});

test("CV series retain their darker headers while work panels share the outer card surface", () => {
  const seriesSource = readSourceIfExists("./CvSeriesGroup.jsx");
  assert.match(seriesSource, /multiple \? "bg-background" : "bg-card"/);
  assert.match(seriesSource, /data-cv-series-panel="inline" className="[^"]*bg-card/);
  assert.match(seriesSource, /compact \? "text-sm font-semibold leading-5 sm:text-base" : "text-base! font-semibold! leading-5!"/);
  assert.match(seriesSource, /document\.addEventListener\("click", prepareClick, true\)/);
  assert.match(seriesSource, /document\.addEventListener\("click", dismiss\)/);
  assert.match(cvProfileViewSource, /<DropdownMenu modal=\{false\}>/);
  assert.match(cvProfileViewSource, /className="cv-series-works divide-y divide-border\/70 bg-card"/);
});

test("preview telemetry accepts every supported origin and rejects invalid drama action payloads", async () => {
  const start = applicationSource.indexOf('if (!DESKTOP_APP) app.post("/usage-log"');
  const end = applicationSource.indexOf("\n});", start) + 4;
  const entries = [];
  let handler;
  runInNewContext(applicationSource.slice(start, end), {
    DESKTOP_APP: false,
    app: { post: (_route, callback) => { handler = callback; } },
    isSameHostUsageLogRequest: () => true,
    normalizeTextValue: (value) => String(value ?? "").trim(),
    isNumericId: (value) => /^\d+$/.test(value),
    writeUsageLog: async (entry) => entries.push(entry),
  });
  async function send(body) {
    let status = 200;
    await handler({ body }, { status(code) { status = code; return this; }, json() {} });
    return status;
  }
  const valid = { platform: "manbo", dramaId: "1467142227078676553", dramaName: "作品", source: "ranks", success: true, action: "drama_preview_open" };
  for (const source of ["ongoing", "ranks", "ranks_cv", "cv_profile", "homeview"]) {
    for (const action of ["drama_preview_open", "drama_preview_enter_statistics"]) {
      assert.equal(await send({ ...valid, source, action }), 200);
      assert.equal(entries.at(-1).source, source);
      assert.equal(entries.at(-1).action, action);
    }
  }
  const count = entries.length;
  for (const invalid of [{ platform: "other" }, { dramaId: "invalid" }, { dramaName: "" }, { source: "search" }, { success: false }]) {
    assert.equal(await send({ ...valid, ...invalid }), 400);
  }
  assert.equal(entries.length, count);
});

test("external drama title jump clears both search result panes before injecting target import", () => {
  const openStart = toolViewSource.indexOf("async function openDramaInSearch");
  assert.notEqual(openStart, -1, "openDramaInSearch should exist");
  const openEnd = toolViewSource.indexOf("function beginRun", openStart);
  assert.notEqual(openEnd, -1, "openDramaInSearch should end before stats run helpers");
  const openSource = toolViewSource.slice(openStart, openEnd);

  assert.match(toolViewSource, /onOpenSearchResult=\{openDramaInSearch\}/);
  assert.match(openSource, /resetSearchFlow\("missevan"\);[\s\S]*resetSearchFlow\("manbo"\);/);
  assert.ok(
    openSource.indexOf('resetSearchFlow("missevan");') < openSource.indexOf("setManualSearchResults(targetPlatform"),
    "both search panes should clear before target manual results are set"
  );
  assert.doesNotMatch(openSource, /visibleImportInput/);
  assert.match(openSource, /updateSharedSearchForm\(\{[\s\S]*keyword: "",[\s\S]*manualInput,/);
  assert.match(openSource, /updateSearchFormForPlatform\(targetPlatform, \{[\s\S]*keyword: "",[\s\S]*manualInput,/);
  assert.doesNotMatch(openSource, /keyword: String\(name \?\? ""\)\.trim\(\)/);
  assert.match(openSource, /setManualSearchResults\(targetPlatform, results, \{ limit: dramaIds\.length, scroll: false \}\)/);
  assert.match(openSource, /openSearchPlatform\(targetPlatform\)/);
  assert.doesNotMatch(openSource, /navigateToolRoute\(\{ view: "search" \}\)/);
  assert.doesNotMatch(toolViewSource, /openDramaResultDialog/);
  assert.doesNotMatch(toolViewSource, /resultDialog/);
});

test("external drama title jump includes titles in import usage logs", () => {
  const openStart = toolViewSource.indexOf("async function openDramaInSearch");
  assert.notEqual(openStart, -1, "openDramaInSearch should exist");
  const openEnd = toolViewSource.indexOf("function beginRun", openStart);
  assert.notEqual(openEnd, -1, "openDramaInSearch should end before stats run helpers");
  const openSource = toolViewSource.slice(openStart, openEnd);
  const missevanRouteStart = missevanRoutesSource.indexOf('router.post("/getdramacards"');
  const missevanRouteEnd = missevanRoutesSource.indexOf('router.post("/getdramas"', missevanRouteStart);
  const manboRouteStart = manboRoutesSource.indexOf('router.post("/manbo/getdramacards"');
  const manboRouteEnd = manboRoutesSource.indexOf('router.post("/manbo/getdramas"', manboRouteStart);

  assert.notEqual(missevanRouteStart, -1, "Missevan dramacards route should exist");
  assert.notEqual(missevanRouteEnd, -1, "Missevan dramacards route end marker should exist");
  assert.notEqual(manboRouteStart, -1, "Manbo dramacards route should exist");
  assert.notEqual(manboRouteEnd, -1, "Manbo dramacards route end marker should exist");

  const missevanRouteSource = missevanRoutesSource.slice(missevanRouteStart, missevanRouteEnd);
  const manboRouteSource = manboRoutesSource.slice(manboRouteStart, manboRouteEnd);

  assert.match(openSource, /titles,/);
  assert.match(openSource, /usageSource/);
  assert.match(openSource, /const dramaTitles = normalizeDramaSearchTitles\(titles, dramaIds, dramaName\)/);
  assert.match(openSource, /const normalizedUsageSource = String\(usageSource \?\? ""\)\.trim\(\)\.slice\(0, 40\)/);
  assert.match(openSource, /titles: dramaTitles/);
  assert.match(openSource, /source: normalizedUsageSource/);
  assert.match(ranksPanelSource, /titles: searchDramaIds\.map\(\(\) => item\.name\)/);
  assert.match(ranksPanelSource, /titles: \[work\.title\]/);
  assert.match(ongoingPanelSource, /titles: \[item\.name\]/);
  assert.match(missevanRouteSource, /const usageTitles = normalizeStringArray\(req\.body\?\.titles, inputItems\.length\)/);
  assert.match(missevanRouteSource, /const usageSource = normalizeStatsTaskSource\(req\.body\?\.source\)/);
  assert.match(missevanRouteSource, /const resolvedUsageTitles = normalizeStringArray\(\[[\s\S]*\.\.\.usageTitles,[\s\S]*\.\.\.dedupedResults\.map\(\(item\) => item\?\.name \?\? item\?\.title\)/);
  assert.match(missevanRouteSource, /\.\.\.\(resolvedUsageTitles\.length \? \{ titles: resolvedUsageTitles \} : \{\}\)/);
  assert.match(missevanRouteSource, /\.\.\.\(usageSource \? \{ source: usageSource \} : \{\}\)/);
  assert.match(manboRouteSource, /const usageTitles = normalizeStringArray\(req\.body\?\.titles, items\.length\)/);
  assert.match(manboRouteSource, /const usageSource = normalizeStatsTaskSource\(req\.body\?\.source\)/);
  assert.match(manboRouteSource, /const resolvedUsageTitles = normalizeStringArray\(\[[\s\S]*\.\.\.usageTitles,[\s\S]*\.\.\.dedupedResults\.map\(\(item\) => item\?\.name \?\? item\?\.title\)/);
  assert.match(manboRouteSource, /\.\.\.\(resolvedUsageTitles\.length \? \{ titles: resolvedUsageTitles \} : \{\}\)/);
  assert.match(manboRouteSource, /\.\.\.\(usageSource \? \{ source: usageSource \} : \{\}\)/);
  assert.ok(
    missevanRouteSource.indexOf("const resolvedUsageTitles") > missevanRouteSource.indexOf("const dedupedResults"),
    "Missevan usage titles should be resolved after drama cards"
  );
  assert.ok(
    manboRouteSource.indexOf("const resolvedUsageTitles") > manboRouteSource.indexOf("const dedupedResults"),
    "Manbo usage titles should be resolved after drama cards"
  );
});

test("Manbo drama card imports use the info store before external detail hydration", () => {
  const routeStart = manboRoutesSource.indexOf('router.post("/manbo/getdramacards"');
  const routeEnd = manboRoutesSource.indexOf('router.post("/manbo/getdramas"', routeStart);
  assert.notEqual(routeStart, -1, "Manbo dramacards route should exist");
  assert.notEqual(routeEnd, -1, "Manbo dramacards route should have an end marker");

  const routeSource = manboRoutesSource.slice(routeStart, routeEnd);
  const localLookupIndex = routeSource.indexOf("manboInfoStore.byDramaId.get(String(item.raw))");
  const externalResolveIndex = routeSource.indexOf("resolveManboItem(item)");
  const externalDetailIndex = routeSource.indexOf("dramaService.getManboDrama(resolved.dramaId)");

  assert.ok(localLookupIndex >= 0, "Manbo dramacards should check the info store");
  assert.ok(externalResolveIndex > localLookupIndex, "local lookup should happen before input resolution");
  assert.ok(externalDetailIndex > externalResolveIndex, "external detail hydration should remain the fallback");
  assert.match(routeSource, /if \(localRecord\) \{[\s\S]*buildManboSearchFallbackCard\(localRecord\)[\s\S]*checked: true,[\s\S]*continue;/);
});

test("rank and ongoing panels render cached data before background refresh", () => {
  assert.match(ranksDataSource, /export function getCachedRanksData\(frontendVersion\)/);
  assert.match(ranksPanelSource, /getCachedRanksData\(frontendVersion\)/);
  assert.match(ranksPanelSource, /setIsLoading\(!cachedPayload\)/);
  assert.match(toolViewSource, /getCachedRanksData\(appConfigRef\.current\.frontendVersion\)/);

  assert.match(ongoingDataSource, /export function getCachedOngoingData\(\{ platform, frontendVersion \}\)/);
  assert.match(ongoingDataSource, /ongoingClientCache\.set\(cacheKey, \{[\s\S]*data: payload/);
  assert.doesNotMatch(ongoingPanelSource, /ongoingClientCache\.delete\(cacheKey\)/);
  assert.doesNotMatch(ongoingPanelSource, /const ongoingClientCache = new Map\(\)/);
  assert.match(ongoingPanelSource, /from "@\/app\/ongoingData"/);
  assert.match(ongoingPanelSource, /const cachedPayload = getCachedOngoingData\(\{/);
  assert.match(ongoingPanelSource, /setIsLoading\(!cachedPayload\)/);
});

test("external drama title jump permits library hits and handles backend cooldown failures", () => {
  const openStart = toolViewSource.indexOf("async function openDramaInSearch");
  assert.notEqual(openStart, -1, "openDramaInSearch should exist");
  const openEnd = toolViewSource.indexOf("function beginRun", openStart);
  assert.notEqual(openEnd, -1, "openDramaInSearch should end before stats run helpers");
  const openSource = toolViewSource.slice(openStart, openEnd);
  const precheckStart = openSource.indexOf("Number(appConfigRef.current.cooldownUntil");
  assert.equal(precheckStart, -1, "openDramaInSearch should allow a local library hit during cooldown");
  const accessDeniedStart = openSource.indexOf("data?.accessDenied");
  assert.notEqual(accessDeniedStart, -1, "openDramaInSearch should handle backend access-denied responses");
  const genericFailureStart = openSource.indexOf('toast.error("打开搜索结果失败，请稍后重试。")', accessDeniedStart);

  assert.match(openSource, /getMissevanAccessDeniedMessage\(appConfigRef\.current\)/);
  assert.match(openSource, /renderMissevanAccessDeniedMessage\(appConfigRef\.current\)/);
  assert.match(openSource, /toast\.error\(renderMissevanAccessDeniedMessage\(appConfigRef\.current\)\)/);
  assert.ok(
    genericFailureStart === -1 || genericFailureStart > openSource.indexOf("return;", accessDeniedStart),
    "access-denied branch should return before the generic jump failure toast"
  );
});

test("addDramas imports missing dramas with one batch request for the active platform", () => {
  const addStart = toolViewSource.indexOf("async function addDramas");
  assert.notEqual(addStart, -1, "addDramas should exist");
  const addEnd = toolViewSource.indexOf("async function loadMoreSearchResults", addStart);
  assert.notEqual(addEnd, -1, "addDramas should end before loadMoreSearchResults");
  const addSource = toolViewSource.slice(addStart, addEnd);

  assert.match(addSource, /const missingIds = ids[\s\S]*filter\(\(id\) => !existingDramaMap\.has\(id\)/);
  assert.match(addSource, /const batchResult = await fetchDramasByIds\(platform, missingIds, undefined, \{/);
  assert.doesNotMatch(addSource, /for \(let index = 0; index < ids\.length; index \+= 1\)[\s\S]*await fetchDramaById\(platform, id\)/);
  assert.match(toolViewSource, /async function fetchDramasByIds\(platform, dramaIds, signal, options = \{\}\)/);
  assert.match(toolViewSource, /postJson\(getDramasEndpoint\(platform\), payload, signal, "Failed to load dramas"\)/);
});

test("SearchResults keeps only page layout after dialog rollback", () => {
  assert.doesNotMatch(searchResultsSource, /variant = "page"/);
  assert.doesNotMatch(searchResultsSource, /isDialogVariant/);
  assert.match(searchResultsSource, /<div className="grid gap-4 lg:grid-cols-\[minmax\(0,1fr\)_150px\] lg:items-start">/);
  assert.match(searchResultsSource, /results\.length \? \(/);
  assert.match(searchResultsSource, /className="fixed inset-x-3 mobile-fixed-bottom z-40 lg:hidden"/);
});

test("batch summaries omit imported count and all import actions share ImportIcon", () => {
  assert.match(searchResultsSource, /grid grid-cols-2 gap-2 lg:grid-cols-1/);
  assert.match(searchResultsSource, /grid-cols-\[repeat\(2,minmax\(0,1fr\)\)_auto\]/);
  assert.match(searchResultsSource, /flex h-11 min-w-0 items-center justify-center gap-1/);
  assert.equal(searchResultsSource.match(/<ImportIcon data-icon="inline-start" \/>/g)?.length ?? 0, 3);
  assert.doesNotMatch(searchResultsSource, /<ListChecksIcon/);
  assert.match(searchResultsSource, /<ImportIcon data-icon="inline-start" \/>\s*导入/);
});

test("platform id icon is globally reusable", () => {
  assert.match(platformTabLabelSource, /platform-tab-label-text/);
  assert.match(platformTabLabelSource, /export function PlatformIdIcon/);
  assert.match(platformTabLabelSource, /export function PlatformDramaLink/);
  assert.match(platformTabLabelSource, /platformTabMeta\[key\]/);
  assert.match(platformTabLabelSource, /export function PlatformIdIcon\(\{[\s\S]*tone = "inherit"/);
  assert.match(platformTabLabelSource, /export function PlatformTabLabel\(\{[\s\S]*tone = "brand"/);
  assert.match(platformTabLabelSource, /aria-label=\{label \|\| `\$\{meta\?\.label \|\| "平台"\} ID`\}/);
});

test("web drawer typography is one step larger without changing the desktop app", () => {
  assert.match(
    toolViewSource,
    /const drawerRootItemClassName = appConfig\.desktopApp[\s\S]*text-sm![\s\S]*text-base!/
  );
  assert.match(
    toolViewSource,
    /const drawerChildItemClassName = appConfig\.desktopApp[\s\S]*text-\[0\.82rem\]![\s\S]*text-sm!/
  );
  assert.match(
    toolViewSource,
    /const drawerUtilityItemClassName = appConfig\.desktopApp[\s\S]*text-\[0\.82rem\]![\s\S]*text-sm!/
  );
});

test("search cards keep a non-link work ID with its platform icon and move the shared link into the more menu", () => {
  assert.match(appUtilsSource, /https:\/\/www\.missevan\.com\/mdrama\/\$\{encodedDramaId\}/);
  assert.match(appUtilsSource, /https:\/\/manbo\.kilaaudio\.com\/Activecard\/radioplay\?id=\$\{encodedDramaId\}/);
  assert.match(platformTabLabelSource, /SquareArrowOutUpRightIcon/);
  assert.match(
    platformTabLabelSource,
    /<PlatformIdIcon[\s\S]*\{visibleId\}<\/span>[\s\S]*<SquareArrowOutUpRightIcon/
  );
  assert.match(platformTabLabelSource, /rel="noopener noreferrer"/);
  assert.match(platformTabLabelSource, /target="_blank"/);
  assert.match(platformTabLabelSource, /inline-flex w-fit max-w-full[\s\S]*self-start/);
  assert.match(platformTabLabelSource, /-mt-0\.5 -mb-2[\s\S]*pt-0\.5 pb-2/);
  assert.match(searchResultsSource, /<PlatformDramaLink[\s\S]*dramaId=\{item\.id\}[\s\S]*source="search"[\s\S]*dramaTitle=\{item\.name\}[\s\S]*frontendVersion=\{frontendVersion\}/);
  assert.match(searchResultsSource, /aria-label=\{`\$\{idLabel\}: \$\{item\.id\}`\}[\s\S]*<PlatformIdIcon[\s\S]*platform=\{platform\}[\s\S]*>\{item\.id\}<\/span>/);
  assert.match(searchResultsSource, /appearance="menu"[\s\S]*platform=\{platform\}[\s\S]*source="search"/);
  assert.match(platformTabLabelSource, /<PlatformGlyph platform=\{key\}[\s\S]*tone="inherit"[\s\S]*`\$\{meta\.label\}收听`/);
  assert.match(platformTabLabelSource, /appearance === "menu"[\s\S]*hover:bg-accent[\s\S]*data-\[highlighted\]:bg-accent/);
  assert.match(ongoingPanelSource, /aria-label=\{`\$\{platformLabels\[platform\] \|\| "平台"\}作品ID：\$\{item\.id\}`\}[\s\S]*<PlatformIdIcon[\s\S]*>\{item\.id\}<\/span>/);
  assert.match(ongoingPanelSource, /<PlatformDramaLink[\s\S]*appearance="menu"[\s\S]*dramaId=\{item\.id\}[\s\S]*source="ongoing"/);
  assert.match(
    ranksPanelSource,
    /aria-label=\{`作品ID：\$\{detailIdText\}`\}[\s\S]*<PlatformIdIcon[\s\S]*platform=\{platform\}[\s\S]*\{detailIdText\}/
  );
  assert.match(ranksPanelSource, /appearance="menu" platform=\{platform\} dramaId=\{favoriteDramaId\} source="ranks"/);
  assert.match(
    ranksPanelSource,
    /aria-label=\{`作品ID：\$\{work\.dramaId\}`\}[\s\S]*<PlatformIdIcon[\s\S]*\{work\.dramaId\}<\/span>/
  );
  assert.match(rankTrendUiSource, /PlatformIdIcon platform=\{platform\} aria-label="作品ID"/);

  const searchWorkIdLine = searchResultsSource.slice(searchResultsSource.indexOf("dramaId={item.id}") - 140, searchResultsSource.indexOf("dramaId={item.id}") + 240);
  assert.doesNotMatch(searchWorkIdLine, /HashIcon/);
  const ongoingWorkIdLine = ongoingPanelSource.slice(ongoingPanelSource.indexOf("dramaId={item.id}") - 140, ongoingPanelSource.indexOf("dramaId={item.id}") + 180);
  assert.doesNotMatch(ongoingWorkIdLine, /HashIcon/);
  const ranksWorkIdLine = ranksPanelSource.slice(ranksPanelSource.indexOf("displayId={detailIdText}") - 180, ranksPanelSource.indexOf("displayId={detailIdText}") + 280);
  assert.doesNotMatch(ranksWorkIdLine, /HashIcon/);
  assert.match(rankTrendUiSource, /\#\{rank\.position\}/, "rank position text should keep hash semantics");
});

test("platform drama links log a validated external-open action without blocking navigation", () => {
  assert.match(appUtilsSource, /action: "external_open"/);
  assert.match(appUtilsSource, /dramaExternalUsageSources = new Set\(\["search", "ongoing", "ranks", "ranks_cv", "cv_profile", "homeview"\]\)/);
  assert.match(platformTabLabelSource, /buildDramaExternalUsagePayload\(key, normalizedDramaId, source, dramaTitle\)/);
  assert.match(platformTabLabelSource, /fetch\(buildVersionedUrl\("\/usage-log", frontendVersion\)/);
  assert.match(platformTabLabelSource, /keepalive: true/);
  assert.match(platformTabLabelSource, /onClick=\{handleExternalOpen\}/);
  assert.doesNotMatch(platformTabLabelSource, /preventDefault/);
  assert.match(serverSource, /if \(action === "external_open"\)/);
  assert.match(serverSource, /if \(!isNumericId\(dramaId\)\)/);
  assert.match(serverSource, /\["search", "ongoing", "ranks", "ranks_cv", "cv_profile", "homeview"\]\.includes\(requestedSource\)/);
  assert.match(serverSource, /normalizeTextValue\(payload\.title\)\.slice\(0, 200\)/);
  assert.match(serverSource, /message: "Missing external drama title"/);
  assert.match(serverSource, /action,[\s\S]*dramaId,[\s\S]*source,[\s\S]*title,[\s\S]*success: true/);
});

test("platform listening links preserve Radix menu semantics and composed events", () => {
  assert.match(platformTabLabelSource, /children,\s*onClick,\s*\.\.\.anchorProps/);
  assert.match(platformTabLabelSource, /<a\s*\{\.\.\.anchorProps\}/);
  assert.match(platformTabLabelSource, /function handleExternalOpen\(event\)[\s\S]*onClick\?\.\(event\)[\s\S]*event\?\.defaultPrevented/);
  assert.match(platformTabLabelSource, /onClick=\{handleExternalOpen\}/);
});

test("shared dropdown menu items keep mobile-safe touch targets", () => {
  assert.match(dropdownMenuSource, /dropdown-menu-item[\s\S]*min-h-11/);
  assert.match(dropdownMenuSource, /dropdown-menu-checkbox-item[\s\S]*min-h-11/);
  assert.match(dropdownMenuSource, /dropdown-menu-sub-trigger[\s\S]*min-h-11/);
  assert.match(platformTabLabelSource, /appearance === "menu" \? "flex min-h-11/);
});

test("search empty state uses concise shared copy", () => {
  assert.match(searchResultsSource, /<div className="text-base font-semibold">\{searchError \? "该平台搜索失败" : "还没有结果"\}<\/div>/);
  assert.match(searchResultsSource, /isSearchPending = false/);
  assert.match(searchResultsSource, /LoaderCircleIcon/);
  assert.match(searchResultsSource, /正在搜索\/导入……/);
  assert.doesNotMatch(searchResultsSource, /还没有导入结果/);
  assert.doesNotMatch(searchResultsSource, /先搜索关键词/);
  assert.doesNotMatch(searchResultsSource, /继续粘贴作品ID/);
});

test("search form is shared while tabs only switch result panes", () => {
  assert.match(toolViewSource, /const \[sharedSearchForm, setSharedSearchForm\] = useState\(\{\s*keyword: initialToolRouteState\.q,\s*manualInput: "",\s*\}\)/);
  assert.match(toolViewSource, /const \[globalSearchPending, setGlobalSearchPending\] = useState\(\(\) => Boolean\(initialToolRouteState\.q\)\)/);
  assert.match(toolViewSource, /function updateSharedSearchForm\(patch\)/);
  assert.match(toolViewSource, /formState=\{sharedSearchForm\}/);
  assert.match(toolViewSource, /onUpdateFormState=\{updateSharedSearchForm\}/);
  assert.doesNotMatch(toolViewSource, /formState=\{currentBrowseState\?\.searchForm\}/);
  assert.doesNotMatch(toolViewSource, /onUpdatePlatformFormState=\{updateSearchFormForPlatform\}/);

  assert.match(searchWorkspaceSource, /<SearchResults/);
  assert.match(searchWorkspaceSource, /<OutputPanel/);
  assert.match(toolViewSource, /results: currentBrowseState\?\.searchResults \|\| \[\]/);
  assert.match(toolViewSource, /isSearchPending: globalSearchPending/);
  assert.match(toolViewSource, /platform: activeBrowsePlatform/);
});

test("output stats and history are shared across platform tab switching", () => {
  assert.match(toolViewSource, /const \[sharedOutputPlatform, setSharedOutputPlatform\] = useState/);
  assert.match(toolViewSource, /const sharedOutputState = platformStates\[sharedOutputPlatform\]/);
  assert.match(toolViewSource, /const sharedStatsState = sharedOutputState\?\.stats \|\| null/);
  assert.match(toolViewSource, /from "@\/app\/useStatsHistory"/);
  assert.match(toolViewSource, /const statsHistory = useStatsHistory\(\{/);
  assert.match(toolViewSource, /const sharedHistoryEntries = statsHistory\.getMergedHistoryEntries\(\)/);
  assert.match(statsHistorySource, /export function getMergedStatsHistoryEntries/);
  assert.match(statsHistorySource, /platformLabel: entryPlatform === "manbo" \? "漫播" : "猫耳"/);
  assert.match(toolViewSource, /setSharedOutputPlatform\(platform\)/);

  assert.match(searchWorkspaceSource, /<OutputPanel \{\.\.\.output\} \/>/);
  assert.match(toolViewSource, /historyEntries: sharedHistoryEntries/);
  assert.match(toolViewSource, /platform: sharedOutputPlatform/);
  assert.match(toolViewSource, /currentAction: sharedStatsState\?\.currentAction/);
  assert.doesNotMatch(toolViewSource, /currentBrowseState\?\.historyEntries/);
  assert.doesNotMatch(toolViewSource, /currentStatsState/);
  assert.match(toolViewSource, /onClearHistory: statsHistory\.clearAllHistoryEntries/);
  assert.match(toolViewSource, /onDeleteHistoryEntry: \(entry\) => statsHistory\.deleteHistoryEntry\(entry\.platform, entry\.id\)/);
});

test("statistics output uses a compact completed state and semantic metric grid", () => {
  assert.match(outputPanelSource, /!isRunning && hasAnyResults/);
  assert.match(outputPanelSource, /role="status" aria-live="polite"/);
  assert.match(outputPanelSource, /<dl className=/);
  assert.match(outputPanelSource, /<dt className=/);
  assert.match(outputPanelSource, /<dd className=/);
  assert.match(outputPanelSource, /new ResizeObserver/);
  assert.match(outputPanelSource, /calculateResultMetricGridLayout\(width, metrics\.length\)/);
  assert.match(outputPanelSource, /gridTemplateColumns:[\s\S]*repeat\(\$\{layout\.columns\}, \$\{layout\.columnWidth\}px\)/);
  assert.match(outputPanelSource, /border border-border\/70 bg-muted\/35/);
  assert.doesNotMatch(outputPanelSource, /grid-cols-2/);
  assert.doesNotMatch(outputPanelSource, /lg:grid-cols-4/);
  assert.doesNotMatch(outputPanelSource, /lg:w-1\/2|lg:w-3\/4/);
  assert.doesNotMatch(outputPanelSource, />空闲</);
});

test("revenue result cards append reward and revenue after paid calculation metrics", () => {
  assert.match(
    outputPanelSource,
    /buildRevenuePaidMetricSegments\(drama\)[\s\S]*getRewardLabel\(drama\)[\s\S]*getRevenueLabel\(drama\)/
  );
});

test("running statistics keep long mobile progress copy visible", () => {
  const runningStart = outputPanelSource.indexOf("{isRunning || isReplayPreparing ? (");
  const runningEnd = outputPanelSource.indexOf("{!isRunning && hasAnyResults", runningStart);
  const runningSource = outputPanelSource.slice(runningStart, runningEnd);

  assert.match(runningSource, /break-words text-sm font-semibold leading-5/);
  assert.match(runningSource, /sm:grid-cols-\[minmax\(0,1fr\)_auto\]/);
  assert.doesNotMatch(runningSource, /truncate/);
  assert.match(runningSource, /处理用时：\$\{formatElapsed\(elapsedMs\)\}/);
  assert.match(runningSource, /\{progress\}%/);
});

test("history toolbar keeps desktop density with mobile touch targets", () => {
  assert.match(
    statsHistoryListSource,
    /data-touch="compact"[\s\S]*className="relative h-7 overflow-visible px-1\.5 text-\[10px\][\s\S]*\{collapsed \? "展开" : "收起"\}/
  );
  assert.match(
    statsHistoryListSource,
    /data-touch="compact"[\s\S]*className="relative h-7 overflow-visible px-1\.5 text-\[10px\][\s\S]*after:-inset-y-2[\s\S]*onClick=\{onClearHistory\}/
  );
  assert.doesNotMatch(
    indexCssSource,
    /button,\s*input,\s*textarea\s*\{\s*font:\s*inherit;/
  );
});

test("episode details use the requested column order and an accessible responsive table", () => {
  const helperStart = outputPanelSource.indexOf("function getEpisodeDetailsForDrama");
  const helperEnd = outputPanelSource.indexOf("export function OutputPanel", helperStart);
  const helperSource = outputPanelSource.slice(helperStart, helperEnd);
  const detailListStart = outputPanelSource.indexOf("function EpisodeDetailList");
  const detailListEnd = outputPanelSource.indexOf("function getEpisodeDetailsForDrama", detailListStart);
  const detailListSource = outputPanelSource.slice(detailListStart, detailListEnd);

  assert.match(outputPanelSource, /aria-controls=\{regionId\}/);
  assert.match(outputPanelSource, /aria-expanded=\{expanded\}/);
  assert.match(detailListSource, /<table/);
  assert.match(detailListSource, /分集明细 \{episodes\.length\} 集/);
  assert.match(detailListSource, /（弹幕溢出时额外显示总弹幕）/);
  assert.match(detailListSource, /truncate text-\[10px\] font-normal text-muted-foreground/);
  const titleIndex = detailListSource.indexOf("分集标题");
  const uniqueIndex = detailListSource.indexOf("去重ID", titleIndex);
  const fetchedIndex = detailListSource.indexOf("抓取弹幕", uniqueIndex);
  const totalIndex = detailListSource.indexOf("总弹幕", fetchedIndex);
  assert.ok(titleIndex >= 0 && uniqueIndex > titleIndex && fetchedIndex > uniqueIndex && totalIndex > fetchedIndex);
  assert.match(outputPanelSource, /return "-"/);
  assert.match(outputPanelSource, /item\?\.status === "failed"[\s\S]*return "失败"/);
  assert.match(detailListSource, /w-full max-w-full table-fixed/);
  assert.match(detailListSource, /sm:table-auto/);
  assert.doesNotMatch(detailListSource, /sm:w-fit/);
  assert.match(detailListSource, /max-h-\[28rem\]/);
  assert.match(detailListSource, /overflow-y-auto/);
  assert.match(detailListSource, /sticky top-0/);
  assert.match(detailListSource, /calc\(7ch \+ 1rem\)/);
  assert.match(detailListSource, /\[overflow-wrap:anywhere\]/);
  assert.match(detailListSource, /break-all/);
  assert.doesNotMatch(detailListSource, /overflow-x-auto/);
  const expandedRegionIndex = detailListSource.indexOf("id={regionId}");
  const tableIndex = detailListSource.indexOf("<table", expandedRegionIndex);
  assert.ok(expandedRegionIndex >= 0 && tableIndex > expandedRegionIndex);
  assert.doesNotMatch(detailListSource.slice(expandedRegionIndex, tableIndex), /<div/);
  assert.match(helperSource, /details\.flatMap/);
  assert.match(helperSource, /typeof item === "string"/);
  assert.doesNotMatch(helperSource, /\.sort\(/);
  assert.match(outputPanelSource, /label: "抓取弹幕"/);
});

test("episode detail collection keeps request limits and reuses platform totals", () => {
  assert.match(serverSource, /sound\.comment_count/);
  assert.doesNotMatch(serverSource, /const SOUND_SUMMARY_CACHE_TTL_MS/);
  assert.match(
    serverSource,
    /Number\(danmakuCount \?\? 0\) <= totalDanmaku \* 0\.9/
  );
  assert.match(statsTaskExecutionSource, /forceRefresh: true/);
  assert.match(
    statsTaskExecutionSource,
    /if \(isMissevanLikelyDanmakuOverflow\([\s\S]*?getMissevanOverflowTotalDanmaku/
  );
  assert.match(
    statsTaskExecutionSource,
    /const overflowAssessment = await isLikelyManboDanmakuOverflow[\s\S]*?totalDanmaku: overflowAssessment\.totalDanmaku/
  );
  assert.match(statsTaskExecutionSource, /fetchedDanmaku: result\.danmaku/);
  assert.match(statsTaskExecutionSource, /fetchedDanmaku: danmakuResult\.danmaku/);
  assert.match(statsTaskExecutionSource, /uniqueUsers: episodeUserSet\.size/);
  assert.match(statsTaskExecutionSource, /episodeDetails:/);
  assert.match(toolViewSource, /result\.episodeDetails/);
  assert.match(
    outputPanelSource,
    /function formatEpisodeTotalCount[\s\S]*platform === "manbo"[\s\S]*fetchedDanmaku <= totalDanmaku \* 0\.9/
  );
  assert.match(outputPanelSource, /formatEpisodeTotalCount\(item, platform\)/);
  assert.match(
    outputPanelSource,
    /size="xs"[\s\S]*data-touch="compact"[\s\S]*className="relative h-7 max-w-full overflow-visible[\s\S]*after:-inset-y-2/
  );
});

test("only danmaku is cached in live statistics requests, for 15 minutes on both platforms", () => {
  assert.match(serverSource, /const EPISODE_DANMAKU_CACHE_TTL_MS = 15 \* 60 \* 1000;/);
  for (const cache of ["danmakuCache", "manboDanmakuCache"]) {
    assert.match(serverSource, new RegExp(`const ${cache} = new TtlLruCache\\(\\{\\s*ttlMs: EPISODE_DANMAKU_CACHE_TTL_MS,`));
  }
  assert.doesNotMatch(serverSource, /\b(?:dramaCache|soundSummaryCache|rewardSummaryCache|rewardDetailCache|manboDramaCache|manboSetCache|manboSetV530Cache|findCachedManboEpisodeBySetId)\b/);
});

test("completed background tasks collapse and dismiss after opening results", () => {
  const openResultStart = toolViewSource.indexOf("function openBackgroundTaskResult");
  const openResultEnd = toolViewSource.indexOf("function updateSearchPage", openResultStart);
  const openResultSource = toolViewSource.slice(openResultStart, openResultEnd);

  assert.match(backgroundTaskCenterSource, /!task\?\.isRunning && wasRunningRef\.current[\s\S]*setDesktopCollapsed\(true\)/);
  assert.match(openResultSource, /scrollToPanel\(outputPanelRef\)[\s\S]*setBackgroundTask\(createIdleBackgroundTask\(\)\)/);
});

test("history timestamps include platform label", () => {
  assert.match(statsHistoryListSource, /function getHistoryPlatformLabel\(entry\)/);
  assert.match(statsHistoryListSource, /entry\.createdAtLabel\}[\s\S]*getHistoryPlatformLabel\(entry\)/);
  assert.match(statsHistoryListSource, /onDeleteHistoryEntry\?\.\(entry\)/);
  assert.match(statsHistoryListSource, /aria-label=\{`删除 \$\{entry\.createdAtLabel\} \$\{getHistoryPlatformLabel\(entry\)\} 这条历史`\}/);
});

test("header omits description and desktop link while access notices keep desktop guidance", () => {
  assert.doesNotMatch(toolViewSource, /\{appConfig\.description\}/);
  assert.doesNotMatch(toolViewSource, /renderHeaderAccessHint/);
  assert.match(appUtilsSource, /export function getRemainingCooldownMinutes/);
  assert.match(appUtilsSource, /export function getMissevanAccessDeniedMessage/);
  assert.match(appUtilsSource, /当前所有备份节点都在冷却中，请\$\{getRemainingCooldownMinutes\(config, fallbackHours\)\}分钟之后再来，或使用桌面版。/);
  assert.match(toolViewSource, /renderMissevanAccessDeniedMessage/);
  assert.match(toolViewSource, /当前所有备份节点都在冷却中，请\{getRemainingCooldownMinutes\(config, appConfig\.cooldownHours\)\}分钟之后再来，或使用/);
  assert.doesNotMatch(toolViewSource, /href="\/nodes"[\s\S]*其他节点/);
  assert.match(toolViewSource, /href=\{desktopAppUrl\}[\s\S]*桌面版/);
  assert.doesNotMatch(toolViewSource, /如果猫耳接口暂时受限，请/);
  assert.doesNotMatch(toolViewSource, /节点页/);
});

test("SearchPanel uses linked web access-denied notice while desktop keeps browser verification copy", () => {
  assert.match(searchPanelSource, /desktopAppUrl/);
  assert.match(searchPanelSource, /getMissevanAccessDeniedMessage/);
  assert.match(searchPanelSource, /renderMissevanAccessDeniedMessage/);
  assert.match(searchPanelSource, /当前所有备份节点都在冷却中，请\{getRemainingCooldownMinutes\(config, cooldownHours\)\}分钟之后再来，或使用/);
  assert.doesNotMatch(searchPanelSource, /href="\/nodes"[\s\S]*其他节点/);
  assert.match(searchPanelSource, /href=\{desktopAppUrl\}[\s\S]*桌面版/);
  assert.match(favoritesPanelSource, /当前所有备份节点都在冷却中，请\{getRemainingCooldownMinutes\(\{ cooldownHours, cooldownUntil \}, cooldownHours\)\}分钟之后再来，或使用/);
  assert.doesNotMatch(favoritesPanelSource, /href="\/nodes"[\s\S]*其他节点/);
  assert.match(favoritesPanelSource, /href=\{desktopAppUrl\}[\s\S]*桌面版/);
  assert.match(searchPanelSource, /MISSEVAN_DESKTOP_ACCESS_HINT/);
  assert.match(appUtilsSource, /MISSEVAN_DESKTOP_ACCESS_HINT = "如果遇到接口受限，请使用任意浏览器打开猫耳首页按提示解锁即可。"/);
  assert.doesNotMatch(searchPanelSource, /Missevan目前受限中/);
});

test("desktop favorites skip info-store CV backfill", () => {
  assert.match(toolViewSource, /isDesktopApp=\{appConfig\.desktopApp\}/);
  assert.match(favoritesPanelSource, /isDesktopApp = false/);
  assert.match(favoritesPanelSource, /if \(isDesktopApp\) \{[\s\S]*?return undefined;[\s\S]*?\}/);
});

test("desktop favorites persistence and endpoints have been removed", () => {
  assert.doesNotMatch(serverSource, /DESKTOP_FAVORITES_FILE_NAME|function getDesktopFavoritesFilePath/);
  assert.doesNotMatch(serverSource, /router\.(get|put)\("\/desktop\/favorites-data"/);
  assert.doesNotMatch(favoritesStorageSource, /desktopFavorites|\/desktop\/favorites-data/);
  assert.match(desktopRuntimePolicySource, /desktop\\\/favorites-data/);
  assert.match(applicationSource, /isRemovedDesktopEndpoint\(req\.path\)/);
});

test("favorites panel documents local storage risk and uses responsive filtered toolbars", () => {
  assert.match(favoritesPanelSource, /收藏数据保存在当前浏览器，清除浏览器数据后可能丢失/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-toolbar"/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-toolbar-primary"/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-toolbar-secondary"/);
  assert.match(favoritesPanelSource, /data-testid="favorite-desktop-toolbar"/);
  assert.doesNotMatch(favoritesPanelSource, /favorite-mobile-action-dock|mobile-fixed-bottom/);
  assert.match(favoritesPanelSource, /导入历史/);
  assert.match(favoritesPanelSource, /导出历史/);
  assert.match(favoritesPanelSource, /下载数据/);
  assert.match(favoritesPanelSource, /logFavoriteHistoryUsage\("favorite_history_import"/);
  assert.match(favoritesPanelSource, /logFavoriteHistoryUsage\("favorite_history_export"/);
  assert.match(favoritesPanelSource, /logFavoriteHistoryUsage\("favorite_history_download"/);
  assert.match(serverSource, /FAVORITE_HISTORY_USAGE_ACTIONS/);
  assert.match(favoritesPanelSource, /filterFavorites\(sortedFavorites, filters\)/);
  assert.match(favoritesPanelSource, /filteredFavorites\.filter\(\(favorite\) => selectedKeys\.has\(favorite\.key\)\)/);
  assert.match(favoritesPanelSource, /全选当前筛选结果/);
  assert.match(favoritesPanelSource, /没有符合条件的收藏/);
  assert.match(favoritesPanelSource, /buildFavoritesHistoryCsvRows\(selectedFavorites, snapshots\)/);
  assert.match(favoritesStorageSource, /export function serializeFavoritesHistoryCsv/);
  assert.doesNotMatch(indexCssSource, /body:has\(\.favorite-mobile-action-dock\) \.mobile-background-task-center/);
  assert.match(backgroundTaskCenterSource, /mobile-background-task-center fixed mobile-fixed-bottom/);
  assert.match(favoritesPanelSource, /<AlertDescription className="!\[text-wrap:wrap\] md:!\[text-wrap:wrap\]">/);
  assert.doesNotMatch(favoritesPanelSource, /关注增量：/);
  assert.match(favoritesPanelSource, /aria-label=\{`\$\{label\}：\$\{selectedLabel\}`\}/);
});

test("favorites panel backfills missing main CV text from the info store", () => {
  const backfillStart = favoritesPanelSource.indexOf("async function backfillMissingMainCvText");
  assert.notEqual(backfillStart, -1, "favorite main CV backfill function should exist");
  const backfillEnd = favoritesPanelSource.indexOf("\n    void backfillMissingMainCvText", backfillStart);
  const backfillSource = favoritesPanelSource.slice(backfillStart, backfillEnd === -1 ? undefined : backfillEnd);

  assert.match(favoritesPanelSource, /backfilledCvKeysRef/);
  assert.match(favoritesPanelSource, /fetchFavoriteMainCvText\(favorite, frontendVersion, handleVersionResponse\)/);
  assert.match(favoritesPanelSource, /mainCvText/);
  assert.match(favoritesPanelSource, /updateFavoriteIfExists/, "main CV backfill should use conditional storage updates");
  assert.match(
    favoritesStorageSource,
    /export async function updateFavoriteIfExists/,
    "favorites storage should expose an atomic conditional update helper"
  );
  assert.match(
    backfillSource,
    /const updatedFavorite = await updateFavoriteIfExists\(favorite\.key,\s*\(activeFavorite\) => \(\{/,
    "main CV backfill should read and write in one conditional transaction"
  );
  assert.match(
    backfillSource,
    /if \(updatedFavorite\) \{[\s\S]*?changed = true;[\s\S]*?\}/,
    "main CV backfill should skip writes after cancellation removes the favorite"
  );
  assert.match(
    backfillSource,
    /\.\.\.activeFavorite[\s\S]*mainCvText[\s\S]*updatedAt: Date\.now\(\)/,
    "main CV backfill should merge into the latest stored favorite instead of a stale queue item"
  );
  assert.match(favoritesPanelSource, /onFavoritesChange\?\.\(\)/);
  assert.doesNotMatch(favoritesPanelSource, /backfilledUpdateKeysRef/);
  assert.doesNotMatch(favoritesPanelSource, /更新时间：/);
  assert.match(favoritesPanelSource, /MicIcon/);
  assert.match(favoritesPanelSource, /aria-label="主役CV"/);
  assert.match(favoritesPanelSource, /formatFavoriteMainCvText\(favorite\.mainCvText\)/);
  assert.match(serverSource, /router\.get\("\/favorites\/meta"/);
  assert.match(serverSource, /buildFavoriteMetaFromInfoStore/);
});

test("favorite payloads preserve main CV text from current cards", () => {
  assert.match(favoritesStorageSource, /mainCvText: normalizeString/);
  assert.match(searchResultsSource, /mainCvText: item\?\.main_cv_text/);
  assert.match(ongoingPanelSource, /mainCvText: item\.main_cv_text \|\| ""/);
  assert.match(ranksPanelSource, /mainCvText: item\.main_cv_text \|\| ""/);
  assert.match(toolViewSource, /mainCvText: item\?\.mainCvText \|\| item\?\.main_cv_text \|\| ""/);
});

test("favorite refresh backfills sparse main CV lists from info store once", () => {
  const refreshStart = favoritesRefreshServiceSource.indexOf("export async function refreshFavoriteSnapshot");
  assert.notEqual(refreshStart, -1, "favorite refresh function should exist");
  const refreshSource = favoritesRefreshServiceSource.slice(refreshStart);

  assert.match(favoritesRefreshServiceSource, /function countFavoriteMainCvNames/, "favorite refresh service should count saved main CV names");
  assert.match(refreshSource, /countFavoriteMainCvNames\(favorite\.mainCvText\) <= 2/);
  assert.match(refreshSource, /fetchFavoriteMainCvText\(favorite, frontendVersion, handleVersionResponse, signal\)/);
  assert.match(refreshSource, /refreshedMainCvText/);
  assert.match(refreshSource, /mainCvText: refreshedMainCvText \|\| activeFavorite\.mainCvText \|\| ""/);
});

test("favorites panel uses a static mobile two-row toolbar and a desktop two-row toolbar", () => {
  assert.match(favoritesPanelSource, /function FavoriteMobileSearchControl/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-search-control"/);
  assert.match(favoritesPanelSource, /relative h-11 min-w-11 flex-1 p-1/);
  assert.match(favoritesPanelSource, /aria-label="清除搜索"/);
  assert.match(favoritesPanelSource, /disabled=\{!String\(value \?\? ""\)\.length\}/);
  assert.doesNotMatch(favoritesPanelSource, /favorite-mobile-search-overlay|clearOnEscape/);
  assert.match(favoritesPanelSource, /width: `calc\(\$\{longestLabelLength\}em \+ 1\.625rem\)`/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-toolbar-primary"/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-toolbar-secondary"/);
  assert.match(favoritesPanelSource, /data-testid="favorite-mobile-toolbar-rows"/);
  assert.match(favoritesPanelSource, /className="grid overflow-visible"/);
  assert.match(favoritesPanelSource, /favorite-mobile-toolbar-secondary grid h-11 min-w-0 items-center gap-0/);
  assert.doesNotMatch(favoritesPanelSource, /favorite-mobile-toolbar-secondary grid[^"\n]*border-t/);
  assert.match(favoritesPanelSource, /relative block h-11 w-\[4\.6rem\] shrink-0 p-1/);
  assert.match(favoritesPanelSource, /className="h-11 w-11 shrink-0"/);
  assert.match(favoritesPanelSource, /fluidWidth = false/);
  assert.equal(favoritesPanelSource.match(/^[ \t]+fluidWidth\r?$/gm)?.length ?? 0, 2, "both mobile selects should use fluid width");
  assert.match(favoritesPanelSource, /favorite-mobile-refresh-label">\{refreshState\.isRunning \? "取消" : "刷新"\}/);
  assert.match(favoritesPanelSource, /refreshState\.isRunning \? `\$\{refreshState\.progress\}%` : selectedFavorites\.length/);
  assert.match(indexCssSource, /\.favorite-mobile-toolbar\s*\{[\s\S]*container-name: favorite-toolbar/);
  assert.match(indexCssSource, /grid-template-columns: 6rem minmax\(5\.5rem, 1fr\) minmax\(5\.5rem, 1fr\) 2\.75rem/);
  assert.match(indexCssSource, /@container favorite-toolbar \(max-width: 20rem\)/);
  assert.match(indexCssSource, /grid-template-columns: 2\.75rem minmax\(5\.5rem, 1fr\) minmax\(5\.5rem, 1fr\) 2\.75rem/);
  assert.match(indexCssSource, /\.favorite-mobile-refresh-label\s*\{\s*display: none/);
  assert.match(favoritesPanelSource, /className="absolute right-0 top-11 z-20 w-\[16\.875rem\]"/);
  assert.match(favoritesPanelSource, /className="absolute right-0 top-\[calc\(100%\+0\.25rem\)\] z-20 w-40/);
  assert.match(favoritesPanelSource, /function closeOnOutsidePointer/);
  assert.match(favoritesPanelSource, /document\.addEventListener\("pointerdown", closeOnOutsidePointer\)/);
  assert.match(favoritesPanelSource, /layout="list"/);
  assert.doesNotMatch(favoritesPanelSource, /favorite-mobile-action-dock|mobile-fixed-bottom/);
  assert.match(favoritesPanelSource, /grid-cols-\[minmax\(12rem,1\.4fr\)_repeat\(3,minmax\(6rem,\.7fr\)\)_repeat\(2,minmax\(8rem,1fr\)\)\]/);
  assert.match(favoritesPanelSource, /<FavoriteMoreMenu/);
  assert.match(favoritesPanelSource, /<PopoverContent align="end" className="w-40 p-1\.5">/);
  assert.match(favoritesPanelSource, /variant="primary"[\s\S]*?<SlidersHorizontalIcon[\s\S]*?variant="primary"[\s\S]*?<MoreHorizontalIcon/);
  assert.doesNotMatch(favoritesPanelSource, /<span className="truncate">筛选\{activeFilterCount/);
  assert.doesNotMatch(favoritesPanelSource, /<span className="truncate">更多<\/span>/);
  assert.match(favoritesPanelSource, /TrendingUpIcon/, "metric menu should use an increment icon");
  assert.match(favoritesPanelSource, /subscriptionCount: HeartIcon/, "follow/favorite metric should keep its heart icon");
  assert.match(favoritesPanelSource, /ArrowDownUpIcon/, "sort menu should use a sort icon");
});

test("favorites payment badge sits on the cover instead of after the title", () => {
  const coverClassStart = favoritesPanelSource.indexOf("const favoriteCoverPaymentBadgeClassName =");
  const coverClassEnd = favoritesPanelSource.indexOf(";", coverClassStart);
  const coverClassSource = favoritesPanelSource.slice(coverClassStart, coverClassEnd);
  assert.match(favoritesPanelSource, /const favoriteCoverPaymentBadgeClassName =/);
  assert.match(favoritesPanelSource, /absolute bottom-0 right-0/, "favorite payment badge should match the search-result cover corner pattern");
  assert.doesNotMatch(coverClassSource, /bg-\[|text-foreground|font-medium/, "favorite cover badges should preserve their semantic Badge variant colors");
  assert.match(favoritesPanelSource, /const paymentTag = favorite\.paymentLabel/);
  assert.match(favoritesPanelSource, /const titleTags = \[platformLabel, favorite\.contentTypeLabel\]\.filter\(Boolean\)/);
  assert.doesNotMatch(
    favoritesPanelSource,
    /const tags = \[platformLabel, favorite\.paymentLabel, favorite\.contentTypeLabel\]/,
    "payment status should not remain in the title badge list"
  );
  assert.match(favoritesPanelSource, /\{paymentTag \? \([\s\S]*?favoriteCoverPaymentBadgeClassName[\s\S]*?\{paymentTag\}/);
  assert.match(favoritesPanelSource, /titleTags\.map/);
  assert.match(favoritesPanelSource, /PlatformGlyph, PlatformIdIcon/);
  assert.match(favoritesPanelSource, /aria-label=\{`作品ID：\$\{favorite\.dramaId\}`\}[\s\S]*<PlatformIdIcon[\s\S]*platform=\{favorite\.platform\}[\s\S]*\{favorite\.dramaId\}/);
  assert.doesNotMatch(favoritesPanelSource, /># \{favorite\.dramaId\}</);
});

test("favorite filter controls reuse badge variants, platform glyphs, and semantic soft colors", () => {
  assert.match(badgeSource, /export \{ Badge, badgeVariants \}/);
  assert.match(favoritesPanelSource, /import \{ PlatformGlyph, PlatformIdIcon \} from "@\/app\/platformTabLabel"/);
  assert.match(favoritesPanelSource, /import \{ Badge, badgeVariants \} from "@\/components\/ui\/badge"/);
  assert.match(favoritesPanelSource, /const favoriteFilterVisualMeta = \{/);
  for (const variant of ["missevanPlatform", "manboPlatform", "radioDrama", "audioDrama", "paid", "free", "member"]) {
    assert.match(favoritesPanelSource, new RegExp(`badgeVariant: "${variant}"`));
  }

  assert.match(searchResultsSource, /<DropdownMenuItem[\s\S]*<ArrowLeftRightIcon[\s\S]*对比/);
  assert.match(favoritesPanelSource, /<PlatformGlyph platform=\{visualMeta\.platform\} tone="inherit"/);
  assert.match(favoritesPanelSource, /badgeVariants\(\{ variant: visualMeta\.badgeVariant \}\)/);
  for (const token of ["accent-cool-soft", "accent-warm-soft", "accent-success-soft", "accent-rose-soft", "accent-gold-soft"]) {
    assert.match(indexCssSource, new RegExp(`--${token}: color-mix\\(in oklch`));
  }
});

test("favorites snapshot details use text headers and a trend-style disclosure row", () => {
  const sortStart = favoritesStorageSource.indexOf("function getSortMetricValue");
  assert.notEqual(sortStart, -1, "favorite sort helper should exist");
  const sortEnd = favoritesStorageSource.indexOf("\n}", favoritesStorageSource.indexOf("return normalizeOptionalNumber", sortStart));
  const sortSource = favoritesStorageSource.slice(sortStart, sortEnd === -1 ? undefined : sortEnd);

  assert.match(favoritesStorageSource, /label: "最近刷新"/, "favorite refresh sort copy should avoid update-time ambiguity");
  assert.doesNotMatch(favoritesStorageSource, /label: "最近更新"/);
  assert.doesNotMatch(
    sortSource,
    /sortBy === "lastSnapshotAt"[\s\S]*favorite\.updatedAt/,
    "recent refresh sorting should not fall back to favorite update time"
  );
  assert.doesNotMatch(
    sortSource,
    /sortBy === "lastSnapshotAt"[\s\S]*favorite\.createdAt/,
    "recent refresh sorting should not fall back to favorite creation time"
  );
  assert.doesNotMatch(favoriteHistorySource, /function MetricHeaderIcon/, "snapshot headers should not use unclear icon-only labels");
  assert.match(favoriteHistorySource, /function MetricHeaderLabel/, "snapshot headers should render readable text labels");
  assert.match(favoriteHistorySource, /function FavoriteHistoryDetails/);
  assert.match(favoriteHistorySource, />历史记录（\{rows\.length\}）</);
  assert.match(favoriteHistorySource, /label: "追剧人数"[\s\S]*subLabel: "收藏人数"/);
  assert.match(favoriteHistorySource, /label: "打赏人数"[\s\S]*subLabel: "付费\/收听人数"/);
  assert.match(favoriteHistorySource, /label: "打赏榜总和"[\s\S]*subLabel: "总投喂"/);
  assert.doesNotMatch(favoriteHistorySource, /label: "总打赏"/);
  assert.doesNotMatch(favoriteHistorySource, /rewardTotal: "总打赏"/);
  assert.doesNotMatch(favoriteHistorySource, /label: "打赏榜总和（元）"/);
  assert.doesNotMatch(favoriteHistorySource, /subLabel: "总投喂（元）"/);
  assert.match(favoriteHistorySource, /label: "付费ID"/);
  assert.match(favoriteHistorySource, /label: `\+\$\{getDeltaMetricLabel\(deltaMetric, metricLabels\)\}`/);
  assert.doesNotMatch(favoriteHistorySource, /text-\[0\.62rem\][\s\S]*subLabel/, "second header line should keep the same font size");
  assert.match(
    favoriteHistorySource,
    /headerClassName: "favorite-history-delta text-\[color-mix\(in_oklch,var\(--accent-success\)_88%,var\(--foreground\)\)\]"/,
    "delta header should reuse the update view success color"
  );
  assert.match(favoriteHistorySource, /cellClassName: "favorite-history-delta font-medium text-\[color-mix\(in_oklch,var\(--accent-success\)_88%,var\(--foreground\)\)\]"/);
  assert.match(favoriteHistorySource, /favorite-history-delta shrink-0 text-sm font-medium tabular-nums text-\[color-mix\(in_oklch,var\(--accent-success\)_88%,var\(--foreground\)\)\]/);
});

test("favorites snapshot details use a mobile timeline and a wide-container table", () => {
  assert.match(favoritesPanelSource, /import \{ FavoriteHistoryDetails \} from "@\/app\/FavoriteHistory"/);
  assert.match(favoritesPanelSource, /<FavoriteHistoryDetails[\s\S]*formatDeltaValue=\{formatDeltaValue\}[\s\S]*formatMetricValue=\{formatMetricValue\}[\s\S]*metricLabels=\{metricLabels\}/);
  assert.match(favoriteHistorySource, /const SNAPSHOT_HISTORY_BATCH_SIZE = 5/);
  assert.match(favoriteHistorySource, /function getHistoryMetricColumns\(platform, deltaMetric, metricLabels\)/);
  assert.match(
    favoriteHistorySource,
    /key: "time"[\s\S]*key: "viewCount"[\s\S]*key: "subscriptionCount"[\s\S]*key: platform === "missevan" \? "rewardCount" : "paidOrListenCount"[\s\S]*key: platform === "missevan" \? "rewardTotal" : "giftTotal"[\s\S]*key: "paidIdCount"[\s\S]*type: "delta"/,
    "history columns should keep the requested visible order"
  );
  assert.match(favoriteHistorySource, /function FavoriteHistoryTimeline/);
  assert.match(favoriteHistorySource, /function FavoriteHistoryTable/);
  assert.match(favoriteHistorySource, /const columns = getHistoryMetricColumns\(favorite\.platform, deltaMetric, metricLabels\)/);
  assert.match(favoriteHistorySource, /favorite-history-responsive/);
  assert.match(indexCssSource, /@container \(min-width: 46rem\)/);
  assert.match(indexCssSource, /\.favorite-history-timeline[\s\S]*display: none/);
  assert.doesNotMatch(favoriteHistorySource, /overflow-x-auto/, "narrow history should not require horizontal scrolling");
  assert.match(favoriteHistorySource, /rows\.slice\(0, visibleCount\)/, "mobile history should render a bounded batch");
  assert.match(favoriteHistorySource, /再显示 \{Math\.min\(SNAPSHOT_HISTORY_BATCH_SIZE/);
  assert.match(favoriteHistorySource, /expandedSnapshotId === snapshot\.id/, "one snapshot per favorite should be expanded at a time");
  assert.match(favoriteHistorySource, /grid-cols-\[repeat\(auto-fit,minmax\(9rem,1fr\)\)\]/);
  assert.match(favoriteHistorySource, /min-w-0 odd:bg-background even:bg-muted\/45/);
  assert.match(favoriteHistorySource, /border-b border-border\/45 odd:bg-background even:bg-muted\/45 last:border-b-0/);
  assert.match(favoriteHistorySource, /id=\{detailId\} className="border-t border-border\/55 px-3 py-3"/);
  assert.match(favoriteHistorySource, /min-h-11[\s\S]*aria-controls=\{detailId\}[\s\S]*aria-expanded=\{expanded\}/);
  assert.match(favoriteHistorySource, /columnClassName: "w-\[8\.75rem\] whitespace-nowrap"/, "snapshot time column should stay on one line when there is room");
  assert.match(favoriteHistorySource, /\$\{column\.columnClassName \|\| ""\}/, "snapshot header and cells should apply per-column sizing classes");
  assert.match(favoriteHistorySource, /<table/);
  assert.doesNotMatch(favoriteHistorySource, /headerClassName: "hidden/);
  assert.doesNotMatch(favoriteHistorySource, /cellClassName: "hidden/);
});

test("favorites money metrics display as yuan without mutating stored units", () => {
  assert.match(favoritesPanelSource, /function formatFavoriteMoneyYuan/, "favorites panel should format money metrics locally");
  assert.match(favoritesPanelSource, /platform === "missevan" \? 10 : 100/, "missevan diamonds and manbo beans should convert to yuan");
  assert.match(favoritesPanelSource, /return `\$\{sign\}\$\{\(absoluteAmount \/ 100000000\)\.toFixed\(1\)\}亿元`/);
  assert.match(favoritesPanelSource, /return `\$\{sign\}\$\{\(absoluteAmount \/ 10000\)\.toFixed\(1\)\}万元`/);
  assert.match(favoritesPanelSource, /return `\$\{sign\}\$\{absoluteAmount\}元`/);
  assert.doesNotMatch(favoritesPanelSource, /\?\s*`\$\{metricLabels\[metricKey\]\}（元）`/, "metric labels should not repeat yuan unit when the value carries it");
  assert.match(favoritesPanelSource, /isFavoriteMoneyMetric/, "money metrics should be detected explicitly");
  assert.match(favoritesPanelSource, /formatFavoriteMoneyYuan\(value, platform\)/);
  assert.match(favoritesPanelSource, /formatFavoriteMoneyYuan\(number, platform\)/);
  assert.match(favoritesPanelSource, /metricKey=\{key\} value=\{metricReadings\[key\]\?\.value\} platform=\{favorite\.platform\}/);
  assert.doesNotMatch(favoritesStorageSource, /formatFavoriteMoneyYuan/, "storage should keep raw snapshot values");
});

test("favorite focus metric merges reward total and gift total into one option", () => {
  assert.match(
    favoritesStorageSource,
    /\{ key: "rewardTotal", label: "打赏\/投喂", platforms: \["missevan", "manbo"\] \}/,
    "favorite focus metric should expose one shared reward/gift option"
  );
  assert.doesNotMatch(
    favoritesStorageSource,
    /\{ key: "giftTotal", label: "总投喂", platforms: \["manbo"\] \}/,
    "favorite focus metric dropdown should not duplicate reward total and gift total"
  );
  assert.match(
    favoriteHistorySource,
    /const resolvedMetricKey = resolveFavoriteMetricKey\(platform, deltaMetric\)/,
    "snapshot deltas should map the shared metric key to the platform-specific stored field"
  );
  assert.match(
    favoritesStorageSource,
    /key === "giftTotal" && normalizedPlatform === "missevan"[\s\S]*return "rewardTotal"/,
    "old giftTotal selections should still read Missevan reward totals instead of showing empty deltas"
  );
});

test("favorites card shows Manbo paid/listen before gift total on all viewports", () => {
  assert.match(
    favoritesPanelSource,
    /\["viewCount", "subscriptionCount", "paidOrListenCount", "giftTotal", "paidIdCount"\]/,
    "Manbo favorite card metrics should place paid/listen before gift total for both desktop and mobile layouts"
  );
});

test("favorites card keeps destructive action in the left operation rail", () => {
  assert.match(favoritesPanelSource, /grid-cols-\[2rem_minmax\(0,1fr\)\]/);
  assert.match(favoritesPanelSource, /col-span-2 grid grid-cols-3 gap-2 lg:hidden/, "mobile metrics should extend to the checkbox-aligned card edge");
  assert.match(favoritesPanelSource, /col-span-2/, "snapshot details should extend to the checkbox-aligned card edge");
  assert.match(
    favoritesPanelSource,
    /<div className="flex flex-col items-center gap-2[\s\S]*?<Checkbox[\s\S]*?<Button[\s\S]*?aria-label="取消收藏"/,
    "cancel favorite button should sit below the checkbox in the left rail"
  );
  assert.doesNotMatch(
    favoritesPanelSource,
    /<div className="flex shrink-0 items-center gap-1">[\s\S]*aria-label="取消收藏"[\s\S]*aria-label=\{expanded \? "收起统计记录" : "展开统计记录"\}/,
    "title row should not keep the old delete and chevron action cluster"
  );
});

test("favorites card disables destructive action while refresh is running", () => {
  assert.match(
    favoritesPanelSource,
    /aria-label="取消收藏"[\s\S]*?disabled=\{favoriteActionsDisabled\}/,
    "favorite removal should be disabled while refresh tasks may write the same record"
  );
});

test("favorite refresh state survives navigation through ToolView ownership", () => {
  assert.match(toolViewSource, /const \[favoriteRefreshState, setFavoriteRefreshState\] = useState\(/);
  assert.match(toolViewSource, /const \[favoriteRefreshRevision, setFavoriteRefreshRevision\] = useState\(0\)/);
  assert.match(toolViewSource, /const favoriteRefreshStateRef = useRef\(favoriteRefreshState\)/);
  assert.match(toolViewSource, /favoriteRefreshStateRef\.current = favoriteRefreshState/);
  assert.match(toolViewSource, /function handleFavoriteRefreshSettled\(/);
  assert.match(toolViewSource, /setFavoriteRefreshRevision\(\(current\) => current \+ 1\)/);
  assert.match(favoritesPanelSource, /refreshState = \{/);
  assert.doesNotMatch(
    favoritesPanelSource,
    /const \[refreshState, setRefreshState\] = useState\(\{[\s\S]*?isRunning: false/,
    "FavoritesPanel should not lose refresh state when the tab unmounts"
  );
  assert.match(useFavoriteRefreshSource, /onRefreshStateChange\(\{[\s\S]*?isRunning: true/);
  assert.match(useFavoriteRefreshSource, /onRefreshSettled\?\.\(\)/);
  assert.match(favoritesPanelSource, /useEffect\(\(\) => \{[\s\S]*?reloadSnapshots\(\);[\s\S]*?\}, \[refreshRevision\]\)/);
  assert.match(
    favoritesPanelSource,
    /useEffect\(\(\) => \{[\s\S]*?mountedRef\.current = true;[\s\S]*?return \(\) => \{[\s\S]*?mountedRef\.current = false;/,
    "mountedRef should recover after React development StrictMode re-runs effects"
  );
  assert.match(
    toolViewSource,
    /<FavoritesPanel[\s\S]*?refreshState=\{favoriteRefreshState\}[\s\S]*?refreshRevision=\{favoriteRefreshRevision\}[\s\S]*?onRefreshStateChange=\{setFavoriteRefreshState\}[\s\S]*?onRefreshSettled=\{handleFavoriteRefreshSettled\}/,
    "ToolView should pass durable refresh state and completion hooks to FavoritesPanel"
  );
});

test("favorite actions are disabled globally during favorite refresh", () => {
  assert.match(toolViewSource, /const favoriteActionsDisabled = favoriteRefreshState\.isRunning/);
  assert.match(
    toolViewSource,
    /if \(favoriteRefreshStateRef\.current\.isRunning\) \{[\s\S]*?toast\.warning\("收藏刷新中，请稍后再操作。"\);[\s\S]*?return;[\s\S]*?\}/,
    "toggleFavorite should guard against hidden or stale favorite action entry points"
  );
  assert.match(toolViewSource, /<RanksPanel[\s\S]*?favoriteActionsDisabled=\{favoriteActionsDisabled\}/);
  assert.match(toolViewSource, /<OngoingPanel[\s\S]*?favoriteActionsDisabled=\{favoriteActionsDisabled\}/);
  assert.match(toolViewSource, /<FavoritesPanel[\s\S]*?favoriteActionsDisabled=\{favoriteActionsDisabled\}/);
  assert.match(toolViewSource, /results=\{\{[\s\S]*?favoriteActionsDisabled,/);
  assert.match(favoritesPanelSource, /disabled=\{!refreshState\.isRunning && \(favoriteActionsDisabled \|\| statisticsActionsDisabled \|\| selectedFavorites\.length === 0\)\}/);
  assert.match(favoritesPanelSource, /disabled=\{favoriteActionsDisabled\}/);
  assert.match(favoritesPanelSource, /onClick=\{\(\) => refreshState\.isRunning \? cancelRefresh\(\) : refreshMany\(selectedFavorites\)\}/);
  assert.match(useFavoriteRefreshSource, /const refreshLockRef = useRef\(false\)/);
  assert.match(useFavoriteRefreshSource, /if \(refreshLockRef\.current\) \{[\s\S]*?return;/);
  assert.match(useFavoriteRefreshSource, /finally \{[\s\S]*?refreshLockRef\.current = false;/);
  assert.match(favoritesPanelSource, /刷新所选/);
  assert.match(searchResultsSource, /favoriteActionsDisabled = false/);
  assert.match(searchResultsSource, /disabled=\{favoriteActionsDisabled\}[\s\S]*?onSelect=\{\(\) => onToggleFavorite\?\./);
  assert.match(ranksPanelSource, /favoriteActionsDisabled = false/);
  assert.match(ranksPanelSource, /<DropdownMenuItem disabled=\{favoriteActionsDisabled\} onSelect=\{toggleFavorite\}>/);
  assert.match(ongoingPanelSource, /favoriteActionsDisabled = false/);
  assert.match(ongoingPanelSource, /disabled=\{favoriteActionsDisabled\} onSelect=\{toggleFavorite\}/);
});

test("favorite refresh skips writes when the favorite was removed mid-refresh", () => {
  const refreshStart = favoritesRefreshServiceSource.indexOf("export async function refreshFavoriteSnapshot");
  assert.notEqual(refreshStart, -1, "favorite refresh function should exist");
  const refreshSource = favoritesRefreshServiceSource.slice(refreshStart);
  const refreshManyStart = useFavoriteRefreshSource.indexOf("async function refreshMany");
  assert.notEqual(refreshManyStart, -1, "favorite batch refresh function should exist");
  const refreshManyEnd = useFavoriteRefreshSource.indexOf("\n  return { refreshMany };", refreshManyStart);
  const refreshManySource = useFavoriteRefreshSource.slice(
    refreshManyStart,
    refreshManyEnd === -1 ? undefined : refreshManyEnd
  );

  assert.match(
    favoritesRefreshServiceSource,
    /updateFavoriteIfExists/,
    "favorite refresh should import a conditional update helper before writing"
  );
  assert.match(
    favoritesStorageSource,
    /export async function updateFavoriteIfExists/,
    "favorites storage should expose an atomic conditional update helper for refresh race checks"
  );
  assert.match(
    refreshSource,
    /const nextFavorite = await updateFavoriteIfExists\(favorite\.key,\s*\(activeFavorite\) => \(\{/,
    "favorite refresh should read the target and save refreshed data in one transaction"
  );
  assert.match(
    refreshSource,
    /if \(!nextFavorite\) \{[\s\S]*?return null;[\s\S]*?\}/,
    "favorite refresh should stop when cancellation removed the target"
  );
  assert.doesNotMatch(
    refreshSource,
    /await saveFavorite\(nextFavorite\)/,
    "refresh should not recreate a removed record with a separate saveFavorite call"
  );
  assert.match(
    refreshManySource,
    /const activeFavorite = await getFavoriteByKey\(favorite\.key\)\.catch\(\(\) => null\)/,
    "failed refresh snapshots should also confirm the favorite still exists"
  );
  assert.match(
    refreshManySource,
    /if \(!activeFavorite\) \{[\s\S]*?continue;[\s\S]*?\}[\s\S]*?await saveSnapshot/,
    "failed refresh snapshots should be skipped after cancellation removes the target"
  );
});

test("favorite refresh stops without writing snapshots when Missevan access is denied", () => {
  const refreshStart = favoritesRefreshServiceSource.indexOf("export async function refreshFavoriteSnapshot");
  assert.notEqual(refreshStart, -1, "favorite refresh function should exist");
  const refreshSource = favoritesRefreshServiceSource.slice(refreshStart);
  const refreshManyStart = useFavoriteRefreshSource.indexOf("async function refreshMany");
  assert.notEqual(refreshManyStart, -1, "favorite batch refresh function should exist");
  const refreshManyEnd = useFavoriteRefreshSource.indexOf("\n  return { refreshMany };", refreshManyStart);
  const refreshManySource = useFavoriteRefreshSource.slice(
    refreshManyStart,
    refreshManyEnd === -1 ? undefined : refreshManyEnd
  );
  const accessDeniedGuardIndex = refreshSource.indexOf("if (isFavoriteAccessDeniedError(error))");
  const updateIndex = refreshSource.indexOf("const nextFavorite = await updateFavoriteIfExists");
  const batchAccessDeniedIndex = refreshManySource.indexOf("if (isFavoriteAccessDeniedError(error))");
  const failedSnapshotIndex = refreshManySource.indexOf("await saveSnapshot", batchAccessDeniedIndex);

  assert.match(favoritesRefreshServiceSource, /class FavoriteAccessDeniedError extends Error/);
  assert.match(favoritesRefreshServiceSource, /function isFavoriteAccessDeniedError/);
  assert.match(favoritesPanelSource, /getMissevanAccessDeniedMessage/);
  assert.match(favoritesRefreshServiceSource, /if \(platform === "missevan" && snapshot\?\.accessDenied\)/);
  assert.match(favoritesRefreshServiceSource, /if \(favorite\.platform === "missevan" && \(data\?\.accessDenied \|\| result\?\.accessDenied\)\)/);
  assert.notEqual(accessDeniedGuardIndex, -1, "refreshFavoriteSnapshot should rethrow access-denied task errors");
  assert.ok(
    accessDeniedGuardIndex < updateIndex,
    "access-denied task errors should stop before updating the favorite"
  );
  assert.match(
    refreshSource,
    /if \(isFavoriteAccessDeniedError\(error\)\) \{[\s\S]*?throw error;[\s\S]*?\}[\s\S]*?addFavoriteMetricError/,
    "access-denied revenue failures should not be converted into partial snapshots"
  );
  assert.notEqual(batchAccessDeniedIndex, -1, "batch refresh should handle access-denied errors");
  assert.match(
    refreshManySource,
    /if \(isFavoriteAccessDeniedError\(error\)\) \{[\s\S]*?stoppedByAccessDenied = true;[\s\S]*?break;[\s\S]*?\}/,
    "batch refresh should stop remaining favorites when Missevan is access denied"
  );
  assert.ok(
    failedSnapshotIndex === -1 || batchAccessDeniedIndex < refreshManySource.indexOf("break;", batchAccessDeniedIndex) && refreshManySource.indexOf("break;", batchAccessDeniedIndex) < failedSnapshotIndex,
    "access-denied branch should break before failed snapshot persistence"
  );
});

test("favorite snapshots are written only while the favorite still exists", () => {
  const saveSnapshotStart = favoritesStorageSource.indexOf("async function saveIndexedDbSnapshot");
  assert.notEqual(saveSnapshotStart, -1, "favorite snapshot save helper should exist");
  const saveSnapshotEnd = favoritesStorageSource.indexOf("\nasync function loadIndexedDbFavoriteSettings", saveSnapshotStart);
  const saveSnapshotSource = favoritesStorageSource.slice(
    saveSnapshotStart,
    saveSnapshotEnd === -1 ? undefined : saveSnapshotEnd
  );

  assert.match(
    favoritesStorageSource,
    /function runStores\(storeNames, mode, runner\)/,
    "favorites storage should support one transaction across multiple object stores"
  );
  assert.match(
    saveSnapshotSource,
    /runStores\(\[FAVORITES_STORE, SNAPSHOTS_STORE\], "readwrite"/,
    "snapshot writes should share a transaction with the favorite existence check"
  );
  assert.match(
    saveSnapshotSource,
    /const request = favoritesStore\.get\(snapshot\.favoriteKey\)/,
    "snapshot writes should check the active favorite in the same transaction"
  );
  assert.match(
    saveSnapshotSource,
    /if \(!favorite\) \{[\s\S]*?resolve\(null\);[\s\S]*?return;/,
    "snapshot writes should be skipped when cancellation already removed the favorite"
  );
  assert.ok(
    saveSnapshotSource.indexOf("favoritesStore.get(snapshot.favoriteKey)") <
      saveSnapshotSource.indexOf("snapshotsStore.put(snapshot)"),
    "saveSnapshot should not put the snapshot before the favorite existence check"
  );
  assert.match(
    saveSnapshotSource,
    /snapshotsStore\.put\(snapshot\);[\s\S]*?favoritesStore\.put\(\{[\s\S]*lastSnapshotAt: snapshot\.capturedAt/,
    "snapshot and lastSnapshotAt should be committed by the same transaction"
  );
  assert.doesNotMatch(
    saveSnapshotSource,
    /runStore\(SNAPSHOTS_STORE[\s\S]*runStore\(FAVORITES_STORE/,
    "saveSnapshot should not split snapshot and favorite updates into separate transactions"
  );
});

test("favorites cancellation is confirmed and removes saved snapshots", () => {
  assert.match(toolViewSource, /removeFavoriteWithSnapshots/, "favorite cancellation should delete stored snapshots");
  assert.match(toolViewSource, /cancelFavoriteRequest/, "favorite cancellation should wait for confirmation");
  assert.match(toolViewSource, /会删除这部作品的收藏记录和历史统计数据/);
});

test("favorite stats task source flows into danmaku usage logs", () => {
  assert.match(favoritesRefreshServiceSource, /source: "favorite"/, "favorite refresh should mark stats tasks as favorite sourced");
  assert.match(serverSource, /getDanmakuSummary\([\s\S]*task\.source/, "stat task source should be passed into danmaku summary calls");
  assert.match(serverSource, /\.\.\.\(source \? \{ source \} : \{\}\)/, "danmaku usage logs should include optional source");
  assert.match(
    favoritesRefreshServiceSource,
    /taskType: "revenue"[\s\S]*payload: \{ dramaIds: \[Number\(favorite\.dramaId\)\], source: "favorite" \}/,
    "Missevan favorite revenue refresh should mark the task as favorite sourced"
  );
  assert.match(
    serverSource,
    /missevanClient\.getDanmakuSummary\(\s*episode\.sound_id,\s*title,\s*episodeTitle,\s*task\.source,/,
    "Missevan revenue danmaku logs should inherit the stats task source"
  );
  assert.match(
    serverSource,
    /manboClient\.getDanmakuSummary\(\s*episode\.sound_id,\s*title,\s*episodeTitle,\s*task\.source,/,
    "Manbo revenue danmaku logs should inherit the stats task source"
  );
});

test("Missevan external requests are paced with a shared jitter limiter", () => {
  assert.match(
    serverSource,
    /MISSEVAN_HOSTED_REQUEST_MIN_INTERVAL_MS\s*=\s*800/,
    "hosted Missevan request minimum interval should be 800ms"
  );
  assert.match(
    serverSource,
    /MISSEVAN_HOSTED_REQUEST_MAX_INTERVAL_MS\s*=\s*1400/,
    "hosted Missevan request maximum interval should be 1400ms"
  );
  assert.match(
    serverSource,
    /MISSEVAN_LOCAL_REQUEST_MIN_INTERVAL_MS\s*=\s*250/,
    "local Missevan request minimum interval should be 250ms"
  );
  assert.match(
    serverSource,
    /MISSEVAN_LOCAL_REQUEST_MAX_INTERVAL_MS\s*=\s*500/,
    "local Missevan request maximum interval should be 500ms"
  );
  assert.match(
    serverSource,
    /async function waitForMissevanRequestSlot/,
    "Missevan requests should share one limiter function"
  );
  assert.match(
    serverSource.slice(
      serverSource.indexOf("async function fetchTextWithRetry"),
      serverSource.indexOf("\nfunction formatImageProxyError")
    ),
    /await options\.beforeAttempt\?\.\(\);/,
    "text fetch retries should run the optional per-attempt hook before fetch"
  );
  assert.match(
    serverSource.slice(
      serverSource.indexOf("async function fetchJsonWithRetry"),
      serverSource.indexOf("\nasync function fetchTextWithRetry")
    ),
    /await options\.beforeAttempt\?\.\(\);/,
    "JSON Missevan requests should also run the optional per-attempt hook before fetch"
  );
  const fetchJsonSource = serverSource.slice(
    serverSource.indexOf("async function fetchJsonWithRetry"),
    serverSource.indexOf("\nasync function fetchTextWithRetry")
  );
  const fetchTextSource = serverSource.slice(
    serverSource.indexOf("async function fetchTextWithRetry"),
    serverSource.indexOf("\nfunction formatImageProxyError")
  );
  const jsonAttemptCooldownIndex = fetchJsonSource.indexOf("if (options.missevan && isInAccessDeniedCooldown())", 1);
  const jsonFetchIndex = fetchJsonSource.indexOf("const response = await fetch");
  assert.ok(
    jsonAttemptCooldownIndex >= 0 && jsonFetchIndex >= 0 && jsonAttemptCooldownIndex < jsonFetchIndex,
    "JSON Missevan requests should check cooldown inside each retry attempt before fetch"
  );
  const jsonCooldownRethrowIndex = fetchJsonSource.indexOf("if (isCooldownError(error))");
  const jsonAccessDeniedThrowIndex = fetchJsonSource.indexOf("throw error", fetchJsonSource.indexOf("if (options.missevan && isAccessDeniedError(error))"));
  const jsonRetrySleepIndex = fetchJsonSource.indexOf("await sleep(delayMs * (attempt + 1), options.signal)");
  assert.ok(
    jsonCooldownRethrowIndex >= 0 && jsonCooldownRethrowIndex < jsonRetrySleepIndex,
    "cooldown errors raised before JSON fetch should not retry"
  );
  assert.ok(
    jsonAccessDeniedThrowIndex >= 0 && jsonAccessDeniedThrowIndex < jsonRetrySleepIndex,
    "HTTP 418 JSON responses should mark cooldown and stop before retry sleep"
  );
  const cooldownRethrowIndex = fetchTextSource.indexOf("if (isCooldownError(error))");
  const retrySleepIndex = fetchTextSource.indexOf("await sleep(delayMs * (attempt + 1), options.signal)");
  assert.ok(
    cooldownRethrowIndex >= 0 && retrySleepIndex >= 0 && cooldownRethrowIndex < retrySleepIndex,
    "cooldown errors raised after waiting for a getdm slot should not retry"
  );
  const danmakuStart = serverSource.indexOf("async function fetchDanmakuSummary");
  const cacheIndex = serverSource.indexOf("return missevanEpisodeCache.get", danmakuStart);
  const limiterIndex = serverSource.indexOf("beforeAttempt: () => waitForMissevanRequestSlot(options.signal)", danmakuStart);
  const getdmCallStart = serverSource.indexOf("const text = await fetchTextWithRetry", danmakuStart);
  const getdmCallEnd = serverSource.indexOf(");", getdmCallStart);
  const getdmCallSource = serverSource.slice(getdmCallStart, getdmCallEnd);
  assert.match(getdmCallSource, /www\.missevan\.com\/sound\/getdm\?soundid=\$\{soundId\}/);
  assert.match(getdmCallSource, /missevan: true/);
  assert.match(getdmCallSource, /beforeAttempt: \(\) => waitForMissevanRequestSlot\(options\.signal\)/);
  assert.ok(cacheIndex >= 0 && limiterIndex >= 0 && cacheIndex < limiterIndex, "cached getdm summaries should not wait for a limiter slot");
});

test("Missevan external request logs are endpoint-scoped and query-free", () => {
  const logHelperSource = serverSource.slice(
    serverSource.indexOf("function writeMissevanRequestUsageLog"),
    serverSource.indexOf("\nfunction ensureMissevanFetchOptions")
  );
  const genericLogHelperSource = serverSource.slice(
    serverSource.indexOf("function recordGenericRequestAttempt"),
    serverSource.indexOf("\nfunction writeMissevanRequestUsageLog")
  );
  assert.notEqual(logHelperSource.length, 0, "Missevan request log helper should exist");
  assert.notEqual(genericLogHelperSource.length, 0, "generic request log helper should exist");
  assert.match(serverSource, /function getMissevanRequestLogEndpoint/);
  assert.match(serverSource, /action: "missevan_request"/);
  assert.match(serverSource, /endpoint/);
  assert.match(serverSource, /attempt/);
  assert.match(serverSource, /status/);
  assert.match(serverSource, /durationMs/);
  assert.match(serverSource, /cooldownBlocked/);
  assert.match(
    logHelperSource,
    /details\.success \|\| details\.cooldownBlocked[\s\S]*buildRequestFailureLogFields/
  );
  assert.match(
    genericLogHelperSource,
    /details\.success \|\| details\.cooldownBlocked[\s\S]*buildRequestFailureLogFields/
  );
  assert.doesNotMatch(
    logHelperSource,
    /\burl\s*:/,
    "Missevan request logs should not store full request URLs"
  );
  assert.doesNotMatch(
    serverSource.slice(
      serverSource.indexOf("function getMissevanRequestLogEndpoint"),
      serverSource.indexOf("\nasync function fetchJsonWithRetry")
    ),
    /searchParams/,
    "Missevan request endpoint normalization should not include query params"
  );
});

test("Missevan JSON and text requests can use Render fallback with usage log markers", () => {
  const logHelperSource = serverSource.slice(
    serverSource.indexOf("function writeMissevanRequestUsageLog"),
    serverSource.indexOf("\nfunction ensureMissevanFetchOptions")
  );
  const fetchJsonSource = serverSource.slice(
    serverSource.indexOf("async function fetchJsonWithRetry"),
    serverSource.indexOf("\nasync function fetchTextWithRetry")
  );
  const fetchTextSource = serverSource.slice(
    serverSource.indexOf("async function fetchTextWithRetry"),
    serverSource.indexOf("\nfunction formatImageProxyError")
  );

  assert.match(serverSource, /function isMissevanFallbackEnabled/);
  assert.match(serverSource, /MISSEVAN_FALLBACK_TIMEOUT_MS[\s\S]*90000/);
  assert.match(serverSource, /MISSEVAN_SECONDARY_FALLBACK_DEFAULT_BASE_URL[\s\S]*msbackup\.mmtoolkit\.deno\.net\/missevan/);
  assert.match(serverSource, /MISSEVAN_SECONDARY_FALLBACK_TIMEOUT_MS[\s\S]*15000/);
  assert.match(serverSource, /MISSEVAN_FALLBACK_ROUTES/);
  assert.match(serverSource, /fallbackRoute:\s*"deno"/);
  assert.match(serverSource, /primaryAccessDeniedUntil/);
  assert.match(serverSource, /secondaryAccessDeniedUntil/);
  assert.match(serverSource, /function isMissevanFallbackRouteInCooldown/);
  assert.match(serverSource, /function markMissevanFallbackRouteCooldown/);
  assert.match(serverSource, /function getMissevanAccessDeniedCooldownUntil/);
  assert.match(serverSource, /MISSEVAN_FORCE_FALLBACK/);
  assert.match(serverSource, /function getForcedMissevanFallbackRoute/);
  assert.match(serverSource, /forceMode === "1"/);
  assert.match(serverSource, /forceMode === "2"/);
  assert.match(serverSource, /function getEnabledMissevanFallbackRoutes/);
  assert.match(serverSource, /function buildMissevanFallbackUrl/);
  assert.match(serverSource, /isMissevanFallbackRouteInCooldown\(route\)[\s\S]*status:\s*"cooldown"[\s\S]*fallbackRoute:\s*route\.fallbackRoute/);
  assert.match(serverSource, /response\.status === 418[\s\S]*markMissevanFallbackRouteCooldown\(route\)/);
  assert.match(serverSource, /function classifyRequestFailureOutcome[\s\S]*return "timeout";[\s\S]*return "cancelled";/);
  assert.match(
    serverSource,
    /function classifyRequestFailureKind[\s\S]*error\?\.name === "SyntaxError"[\s\S]*return "invalid_payload"/
  );
  assert.match(
    serverSource,
    /kind === "http_status"[\s\S]*numericStatus < 200[\s\S]*numericStatus >= 300/
  );
  assert.match(serverSource, /const failureStatus = classifyRequestFailureOutcome\(\{[\s\S]*timeoutState: timeout/);
  assert.match(serverSource, /createMissevanFallbackError[\s\S]*failureStatus/);
  assert.match(
    serverSource,
    /function createMissevanFallbackError[\s\S]*Object\.defineProperty\(error, "cause"/
  );
  assert.match(
    serverSource,
    /const failureKind = classifyRequestFailureKind\(\{[\s\S]*responseStatus,[\s\S]*timeoutState: timeout/
  );
  assert.match(
    serverSource,
    /createMissevanFallbackError\([\s\S]*\{ cause: error, failureKind \}/
  );
  assert.match(fetchJsonSource, /fetchMissevanJsonWithFallbackChain/);
  assert.match(fetchJsonSource, /getForcedMissevanFallbackRoute/);
  assert.match(fetchJsonSource, /reason:\s*"forced"/);
  assert.match(fetchTextSource, /fetchMissevanTextWithFallbackChain/);
  assert.match(fetchTextSource, /getForcedMissevanFallbackRoute/);
  assert.match(fetchTextSource, /reason:\s*"forced"/);
  assert.match(serverSource, /"primary_failed"/);
  assert.match(logHelperSource, /fallbackUsed/);
  assert.match(logHelperSource, /fallbackRoute/);
  assert.match(logHelperSource, /fallbackReason/);
  assert.match(serverSource, /const SEARCH_CARD_METRICS_TIMEOUT_MS = 20_000/);
  assert.match(serverSource, /primary:\s*8_000/);
  assert.match(serverSource, /secondary:\s*6_000/);
  assert.match(serverSource, /function getMissevanFallbackTimeoutMs/);
  assert.match(serverSource, /function recordSkippedMissevanFallbackRoute/);
  assert.match(serverSource, /fallbackSkipReason/);
  assert.match(serverSource, /fallbackTimeoutMsByRoute/);
  assert.match(serverSource, /failureKind/);
  assert.match(serverSource, /upstreamHost/);
  assert.match(serverSource, /upstreamRoute/);
  assert.match(serverSource, /failureSamples/);
  assert.doesNotMatch(logHelperSource, /\burl\s*:/);
});

test("Missevan cooldown availability checks fallback routes in priority order", () => {
  const cooldownStart = serverSource.indexOf("function getMissevanAccessDeniedCooldownUntil");
  const cooldownEnd = serverSource.indexOf("\nfunction shouldBlockMissevanAccessForCooldown", cooldownStart);
  const cooldownSource = serverSource.slice(cooldownStart, cooldownEnd);

  assert.match(cooldownSource, /if \(!isInAccessDeniedCooldown\(\)\) \{\s*return 0;\s*\}/);
  assert.match(
    cooldownSource,
    /for \(const route of routes\) \{[\s\S]*isMissevanFallbackRouteInCooldown\(route\)[\s\S]*break;[\s\S]*\}/
  );
  assert.doesNotMatch(cooldownSource, /routes\.forEach/);
});

test("Missevan cooldown refresh does not persist the normal zero state", () => {
  const refreshStart = serverSource.indexOf("async function loadAccessDeniedCooldown");
  const refreshEnd = serverSource.indexOf("\nasync function refreshMissevanCooldownState", refreshStart);
  const refreshSource = serverSource.slice(refreshStart, refreshEnd);

  assert.match(
    refreshSource,
    /if \(accessDeniedUntil > 0 && accessDeniedUntil <= Date\.now\(\)\)/
  );
  assert.doesNotMatch(
    refreshSource,
    /if \(accessDeniedUntil <= Date\.now\(\)\)/,
    "normal accessDeniedUntil=0 must not trigger an Upstash write-back"
  );
});

test("Missevan stats tasks do not bypass fallback routes during direct cooldown", () => {
  const idTaskSource = serverSource.slice(
    serverSource.indexOf("async function executeMissevanIdTask"),
    serverSource.indexOf("\nasync function executeManboIdTask")
  );
  const playCountTaskSource = serverSource.slice(
    serverSource.indexOf("async function executeMissevanPlayCountTask"),
    serverSource.indexOf("\nasync function executeMissevanRevenueTask")
  );
  const revenueTaskSource = serverSource.slice(
    serverSource.indexOf("async function executeMissevanRevenueTask"),
    serverSource.indexOf("\nasync function executeManboRevenueTask")
  );

  [idTaskSource, playCountTaskSource, revenueTaskSource].forEach((taskSource) => {
    assert.doesNotMatch(taskSource, /if \(isInAccessDeniedCooldown\(\)\)/);
    assert.match(taskSource, /if \(shouldBlockMissevanAccessForCooldown\(\)\)/);
  });
});

test("Missevan favorite refresh avoids running duplicate danmaku tasks", () => {
  const refreshStart = favoritesRefreshServiceSource.indexOf("export async function refreshFavoriteSnapshot");
  assert.notEqual(refreshStart, -1, "favorite refresh function should exist");
  const refreshSource = favoritesRefreshServiceSource.slice(refreshStart);

  assert.doesNotMatch(
    refreshSource,
    /if \(paidEpisodes\.length > 0\)[\s\S]*?taskType: "id"[\s\S]*?if \(favorite\.platform === "missevan"\)[\s\S]*?taskType: "revenue"/,
    "Missevan favorite refresh should not run an ID task before the revenue task"
  );
  assert.match(
    refreshSource,
    /paidIdCount = getNullableFavoriteMetric\([\s\S]*revenueResult\.seasonPaidUserCount \?\? revenueResult\.paidUserCount[\s\S]*\)/,
    "Missevan favorite paid ID count should reuse revenue task results without converting missing data to zero"
  );
  assert.doesNotMatch(refreshSource, /Number\(drama\.(?:view_count|subscription_num) \?\? 0\) \|\| 0/);
});

test("drama detail normalization exposes platform update timestamps", () => {
  assert.match(serverSource, /lastupdate_time/, "Missevan getdramabysound lastupdate_time should be read");
  assert.match(serverSource, /updateTime/, "Manbo dramaDetail updateTime should be read");
  assert.match(serverSource, /needsUpdatedAtBackfill/, "Missevan detail fetch should backfill update time from getdramabysound");
  assert.match(serverSource, /bySoundNormalized\?\.drama\?\.updated_at/, "Missevan by-sound detail should provide normalized updated_at");
});

test("favorites backup format stays versioned and tool-readable", () => {
  assert.match(favoritesStorageSource, /FAVORITES_DB_NAME = "mm-toolkit-favorites"/);
  assert.match(favoritesStorageSource, /FAVORITES_BACKUP_VERSION = 1/);
  assert.match(favoritesStorageSource, /type: FAVORITES_BACKUP_TYPE/);
  assert.match(favoritesStorageSource, /favorites: favorites\.map/);
  assert.match(favoritesStorageSource, /snapshots: snapshots\.map/);
  assert.match(favoritesStorageSource, /settings: normalizeFavoriteSettings/);
});

test("merged search input submits through the single-line form", () => {
  assert.match(searchPanelSource, /<form[\s\S]*onSubmit=\{\(event\) => \{/);
  assert.match(searchPanelSource, /event\.preventDefault\(\);[\s\S]*runMergedSearch\(\);/);
  assert.match(toolViewSource, /toolRouteState\.view !== "search" \|\| !toolRouteState\.q[\s\S]*window\.requestAnimationFrame\(\(\) => \{[\s\S]*window\.scrollTo\(\{ top: 0, left: 0, behavior: "auto" \}\);[\s\S]*\[toolRouteState\.q, toolRouteState\.view\]/);
  assert.match(searchPanelSource, /await queryUnifiedKeywordSearch\(nextClassified\.keyword\);[\s\S]*window\.requestAnimationFrame\(\(\) => \{[\s\S]*window\.requestAnimationFrame\(\(\) => \{[\s\S]*window\.scrollTo\(\{ top: 0, left: 0, behavior: "auto" \}\);/);
  assert.match(searchPanelSource, /event\.key === "Enter" && suggestions\.items\[suggestions\.selectedIndex\][\s\S]*event\.preventDefault\(\);[\s\S]*setKeyword\(item\.name\)/);
  assert.doesNotMatch(searchPanelSource, /shiftKey/);
});

test("ongoing title content-type badge is rendered inside the title button", () => {
  const ongoingTitleStart = ongoingPanelSource.indexOf("function OngoingTitle");
  const ongoingTitleEnd = ongoingPanelSource.indexOf("function buildProxyImageUrl", ongoingTitleStart);
  const ongoingTitleSource = ongoingPanelSource.slice(ongoingTitleStart, ongoingTitleEnd);
  const titleButtonStart = ongoingTitleSource.search(/<button\s+type="button"/);
  assert.notEqual(titleButtonStart, -1, "title button markup should exist");

  const titleButtonEnd = ongoingTitleSource.indexOf("</button>", titleButtonStart);
  assert.notEqual(titleButtonEnd, -1, "title button should have a closing tag");

  const titleButtonMarkup = ongoingTitleSource.slice(titleButtonStart, titleButtonEnd);
  assert.match(ongoingTitleSource, /const renderTags = \(\) => titleTags\.map/);
  assert.match(titleButtonMarkup, /\{renderTags\(\)\}/, "title tags should be part of the title button inline flow");
});

test("ongoing refresh timestamp uses device timezone display", () => {
  const updatedAtStart = ongoingPanelSource.indexOf("function formatOngoingUpdatedAt");
  assert.notEqual(updatedAtStart, -1, "updated-at formatter should exist");
  const updatedAtEnd = ongoingPanelSource.indexOf("\n}", updatedAtStart);
  const updatedAtFormatter = ongoingPanelSource.slice(updatedAtStart, updatedAtEnd);

  assert.match(ongoingPanelSource, /formatDeviceDateTime/, "ongoing panel should use shared device-time formatter");
  assert.match(ongoingPanelSource, /按7日增量排列，更新于：\{formatOngoingUpdatedAt\(currentOngoingData\?\.updatedAt\)\}/);
  assert.match(ongoingPanelSource, /flex min-w-0 flex-wrap items-baseline justify-between/);
  assert.match(ongoingPanelSource, /className="min-w-0 max-w-full text-xs leading-5 text-muted-foreground"/);
  assert.doesNotMatch(ongoingPanelSource, /ml-auto shrink-0 text-right text-xs leading-5 text-muted-foreground/);
  assert.doesNotMatch(ongoingPanelSource, /数据更新：\{formatOngoingUpdatedAt/);
  assert.doesNotMatch(updatedAtFormatter, /Asia\/Shanghai/, "ongoing refresh timestamp should not force Beijing time");
});

test("rank overview copy keeps refresh time in the same compact row", () => {
  assert.match(ranksPanelSource, /InfoIcon/);
  assert.match(ranksPanelSource, /function RankInfoPopover/);
  assert.match(ranksPanelSource, /avoidCollisions/);
  assert.match(ranksPanelSource, /collisionPadding=\{12\}/);
  assert.match(ranksPanelSource, /sticky="always"/);
  assert.match(ranksPanelSource, /max-h-\[min\(16rem,calc\(100vh-2rem\)\)\]/);
  assert.match(ranksPanelSource, /width: "min\(clamp\(12rem,60vw,18rem\),calc\(100vw - 2rem\)\)"/);
  assert.match(ranksPanelSource, /maxWidth: "calc\(100vw - 2rem\)"/);
  assert.match(ranksPanelSource, /overflow-y-auto/);
  assert.doesNotMatch(ranksPanelSource, /const rankIntro = isCvCategory/);
  assert.match(ranksPanelSource, /同步猫耳和漫播榜单，每日更新。/);
  assert.match(ranksPanelSource, /统计来自猫耳\$\{formatPlainNumber\(cvSummary\.missevanDramaCount\)\}部/);
  assert.match(ranksPanelSource, /<CvRankColumn[\s\S]*?infoText=\{getCvRankInfoText\(rank\)\}[\s\S]*?refreshAt=\{resolveRankRefreshAt\(rankData, category\.key, rank\)\}/);
  assert.match(ranksPanelSource, /infoText=\{rankInfoText\}/);
  assert.match(ranksPanelSource, /<RankInfoPopover infoText=\{infoText\} \/>/);
  assert.doesNotMatch(ranksPanelSource, /className="px-1 text-sm leading-6 text-muted-foreground"[\s\S]*此次数据刷新于/);
  assert.doesNotMatch(ranksPanelSource, /\{rankIntro\}此次数据刷新于：\{formatRankUpdatedAt\(rankRefreshAt\)\}/);
  assert.match(ranksPanelSource, /refreshAt = ""/);
  assert.match(ranksPanelSource, /const rankUpdatedAtText = refreshAt \? formatRankUpdatedAt\(refreshAt\) : ""/);
  assert.doesNotMatch(ranksPanelSource, /RankColumn[\s\S]*formatRankUpdatedAt\(rank\.fetchedAt\)/);
  assert.match(ranksPanelSource, /const \[showMetricLegend, setShowMetricLegend\] = useState\(false\)/);
  assert.match(ranksPanelSource, /const renderMobileMetricLegendToggle = \(\) =>/);
  assert.match(ranksPanelSource, /aria-expanded=\{showMetricLegend\}/);
  assert.match(ranksPanelSource, /showMetricLegend \? "收起图例" : "查看图例"/);
  assert.match(ranksPanelSource, /canShowMetricLegend && showMetricLegend && !showAllRanks \? \(/);
  assert.match(ranksPanelSource, /showMetricLegend && !showAllRanks \? \(\s*<div id="rank-metric-legend" className="px-1">[\s\S]*<MetricLegend \/>/);
  assert.match(ranksPanelSource, /<MetricLegend[\s\S]*variant="compact"[\s\S]*className="ml-auto w-max min-w-0 max-w-full shrink overflow-x-auto/);
  assert.match(ranksPanelSource, /\{renderMobileMetricLegendToggle\(\)\}/);
  assert.doesNotMatch(ranksPanelSource, /className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-1 text-sm leading-6 text-muted-foreground"[\s\S]*查看图例/);
  assert.doesNotMatch(ranksPanelSource, /更新：\{formatRankUpdatedAt\(rankRefreshAt\)\}/);
  assert.doesNotMatch(ranksPanelSource, /此次榜单刷新于：/);
});

test("ongoing page and share use the same metric display and unavailable-state rules", () => {
  assert.match(
    ongoingPanelSource,
    /const \{ currentText, deltaText, showEmptyPaidDanmaku \} = getOngoingMetricDisplay\(/,
    "ongoing cards should use the shared metric display helper"
  );
  assert.match(
    sharedOngoingUtilsSource,
    /metricKey === "danmaku_uid_count"[\s\S]*?formatOngoingPlainNumber/,
    "paid ID metrics should use the page's full plain-number formatting"
  );
  assert.match(
    sharedOngoingUtilsSource,
    /metricKey === "view_count"[\s\S]*?100000000[\s\S]*?toFixed\(2\)[\s\S]*?亿[\s\S]*?10000[\s\S]*?toFixed\(2\)[\s\S]*?万/,
    "playback current values and deltas should use two decimals for Wan and Yi"
  );
  assert.match(
    sharedOngoingUtilsSource,
    /currentMetricUnavailable\)[\s\S]*?deltaText: "暂不可用"/,
    "missing current metrics should show unavailable for both page lines"
  );
  assert.match(
    sharedOngoingUtilsSource,
    /showMissingDelta\s*\?\s*"暂无"/,
    "missing deltas with an available current value should match the page's 暂无 state"
  );
  assert.match(
    sharedOngoingUtilsSource,
    /showEmptyPaidDanmaku\)[\s\S]*?currentText: "暂无付费集", deltaText: null/,
    "empty paid ID state should have no delta line"
  );
});

test("changelog dialog uses a compact latest-version summary and scrollable history", () => {
  assert.match(
    changelogDialogSource,
    /<AlertDialogDescription[\s\S]*asChild[\s\S]*className="!\[text-wrap:wrap\] md:!\[text-wrap:wrap\]"/,
    "long changelog copy should use natural wrapping on mobile Safari"
  );
  assert.match(
    changelogDialogSource,
    /mode === "summary" \? "max-h-\[min\(80dvh,34rem\)\]" : "h-\[min\(80dvh,34rem\)\]"/,
    "the update summary should size to its content while full history keeps a scrollable height"
  );
  assert.match(
    changelogDialogSource,
    /overflow-y-auto/,
    "changelog entries should scroll inside the dialog body"
  );

  const scrollRegionStart = changelogDialogSource.indexOf('data-changelog-scroll-region="true"');
  assert.notEqual(scrollRegionStart, -1, "changelog scroll region should be explicitly marked");
  const footerStart = changelogDialogSource.indexOf("<AlertDialogFooter", scrollRegionStart);
  assert.notEqual(footerStart, -1, "changelog footer should render after the scroll region");
  const scrollRegionSource = changelogDialogSource.slice(scrollRegionStart, footerStart);

  assert.match(scrollRegionSource, /visibleEntries\.map/);
  assert.match(changelogDialogSource, /const latestVersion = visibleEntries\[0\]\?\.version \?\? ""/);
  assert.match(changelogDialogSource, /<AlertDialogTitle>更新日志 v\{latestVersion\}<\/AlertDialogTitle>/);
  assert.match(changelogDialogSource, /data-changelog-mode=\{mode\}/);
  assert.match(changelogDialogSource, /mode === "summary"[\s\S]*查看完整日志/);
  assert.match(
    changelogDialogSource,
    /<Button[^>]*size="sm"[^>]*className="h-8 w-fit px-4"[\s\S]*查看完整日志[\s\S]*<AlertDialogAction[^>]*size="sm"[^>]*className="h-8 w-fit px-4"/
  );
  assert.doesNotMatch(scrollRegionSource, /<AlertDialogFooter/);
  assert.match(changelogDialogSource, /min-h-0/);
  assert.match(changelogDialogSource, /overscroll-contain/);
  assert.match(changelogDialogSource, /\[-webkit-overflow-scrolling:touch\]/);
});

test("rank title keeps content type badges inside one two-line clickable flow", () => {
  const titleStart = ranksPanelSource.indexOf("function renderTitle()");
  const titleEnd = ranksPanelSource.indexOf("function renderTrendButton", titleStart);
  const titleSource = ranksPanelSource.slice(titleStart, titleEnd);
  assert.match(titleSource, /titleTags\.map/);
  assert.match(titleSource, /line-clamp-2/);
  assert.match(titleSource, /onClick=\{isMissevanPeak \? \(\) => openSearchResult\(\) : undefined\}/);
  assert.match(titleSource, /if \(isMissevanPeak\) return titleButton/);
  assert.match(titleSource, /<DramaMetricsPreview[\s\S]*onEnterStatistics=\{\(\) => openSearchResult\(\{ suppressUsageLog: true \}\)\}/);
});

test("peak rank titles pass all available drama ids to search result jump", () => {
  assert.match(
    ranksPanelSource,
    /const searchDramaIds = isMissevanPeak[\s\S]*?item\.drama_ids[\s\S]*?\[item\.id\]/,
    "peak rank title logic should derive an ids array from Missevan drama_ids or the Manbo id"
  );
  assert.match(
    ranksPanelSource,
    /ids: searchDramaIds/,
    "rank title click payload should pass the ids array to ToolView"
  );
});

test("rank refresh timestamps use device timezone display", () => {
  assert.match(ranksPanelSource, /formatDeviceDateTime/, "rank panel should use shared device-time formatter");
  assert.doesNotMatch(ranksPanelSource, /北京时间/, "rank refresh copy should not hardcode Beijing time");
});

test("weekly growth ranks keep responsive periods, independent counts, and compact drama cards", () => {
  assert.match(ranksPanelSource, /function isWeeklyGrowthRankKey\(rankKey\)/);
  assert.match(ranksPanelSource, /\["growth_weekly", "growth_monthly"\]/);
  assert.match(ranksPanelSource, /function formatRankStatisticsPeriod\(period\)/);
  assert.match(ranksPanelSource, /统计区间：\{statisticsPeriodText\}/);
  assert.match(ranksPanelSource, /const isGrowthCategory = category\?\.key === "growth"/);
  assert.match(
    ranksPanelSource,
    /统计来自猫耳\$\{formatPlainNumber\(growthSummary\.missevanDramaCount\)\}部，漫播\$\{formatPlainNumber\(growthSummary\.manboDramaCount\)\}部上架中的作品，每周更新。/
  );
  assert.match(ranksPanelSource, /growthSummary\.missevanDramaCount != null && growthSummary\.manboDramaCount != null/);
  assert.match(ranksPanelSource, /: "每周更新。"/);
  assert.match(ranksPanelSource, /<CalendarDaysIcon aria-label="上线时间"/);
  assert.match(ranksPanelSource, /最新播放量：\$\{formatPlainNumber\(item\.view_count\)\}/);
  assert.match(ranksPanelSource, /font-bold tabular-nums text-\[var\(--accent-success\)\]/);
  assert.match(ranksPanelSource, /（\{formatSignedRankCardMetricValue\(item\.view_count_increase\)\}）/);
  assert.doesNotMatch(ranksPanelSource, /播放量增量：\+\$\{formatPlainNumber\(item\.view_count_increase\)\}/);
  assert.doesNotMatch(ranksPanelSource, /增量 \+\{formatRankCardMetricValue\(item\.view_count_increase\)\}/);
  assert.match(homeViewSource, /rankKey === "growth_weekly"[\s\S]*formatDelta\(item\?\.view_count_increase\)/);
  assert.match(homeViewSource, /growthText \? <span className="home-editorial-delta">（\{growthText\}）<\/span>/);
  assert.match(ranksPanelSource, /isWeeklyGrowth \? \([\s\S]*\{renderNormalActions\(\)\}/);
  assert.match(ranksPanelSource, /style=\{getRankGridStyle\(visibleRanks\.length\)\}/);
  assert.match(ranksPanelSource, /const visibleRanks = showAllRanks \? category\.ranks : activeRank \? \[activeRank\] : \[\]/);
  assert.match(ranksDataSource, /categoryKey === "growth"[\s\S]*rankData\?\.growthSummary\?\.updatedAt/);
});

test("CV ranks use a dedicated expandable works layout", () => {
  assert.match(ranksPanelSource, /function CvRankColumn/);
  assert.match(ranksPanelSource, /function CvRankItemCard/);
  assert.match(ranksPanelSource, /function CvWorksList/);
  assert.match(ranksPanelSource, /selectedPlatform === "cv"/);
  assert.match(ranksPanelSource, /overflow-y-auto/);
  assert.match(ranksPanelSource, /ScrollTextIcon/);
  assert.match(ranksPanelSource, /ChevronDownIcon/);
  assert.doesNotMatch(ranksPanelSource, /ChevronUpIcon/);
  assert.match(ranksPanelSource, /group-aria-expanded:rotate-180/);
});

test("CV rank mobile cards use compact TOP3 copy without a CV badge", () => {
  const cvItemStart = ranksPanelSource.indexOf("function CvRankItemCard");
  assert.notEqual(cvItemStart, -1, "CV item card should exist");
  const cvItemEnd = ranksPanelSource.indexOf("function CvRankColumn", cvItemStart);
  assert.notEqual(cvItemEnd, -1, "CV item card should end before CV column");
  const cvItemSource = ranksPanelSource.slice(cvItemStart, cvItemEnd);

  assert.match(ranksPanelSource, /TOP3：/);
  assert.doesNotMatch(ranksPanelSource, /代表作：/);
  assert.doesNotMatch(cvItemSource, /<Badge[\s\S]*CV[\s\S]*<\/Badge>/);
  assert.doesNotMatch(cvItemSource, /sm:hidden/);
  assert.match(cvItemSource, /CvRankActions/);
});

test("CV rank trend dialog uses weekly windows and cross-platform radio metrics", () => {
  assert.match(rankTrendUiSource, /data\?\.kind === "cv"/);
  assert.match(rankTrendUiSource, /platform === "cv"[\s\S]*return \[\]/);
  assert.match(rankTrendUiSource, /formatRankTrendCompactDelta/);
  assert.match(rankTrendUiSource, /formatRankCompactCount\(Math\.abs\(delta\)\)/);
  assert.match(rankTrendUiSource, /3周/);
  assert.match(rankTrendUiSource, /7周/);
  assert.match(rankTrendUiSource, /30周/);
  assert.match(rankTrendUiSource, /const defaultWindowKey = isCvTrend \|\| isWeeklyPlaybackTrend \? "7w" : "7d"/);
  assert.match(rankTrendUiSource, /availableWindows\.includes\(defaultWindowKey\)/);
  assert.match(ranksTrendUtilsSource, /label: "猫耳总播放量"/);
  assert.match(ranksTrendUtilsSource, /label: "猫耳付费播放量"/);
  assert.match(ranksTrendUtilsSource, /label: "漫播总播放量"/);
  assert.match(ranksTrendUtilsSource, /label: "漫播付费播放量"/);
  assert.match(rankTrendUiSource, /label: "猫耳汇总"/);
  assert.match(rankTrendUiSource, /label: "猫耳付费"/);
  assert.match(rankTrendUiSource, /label: "漫播汇总"/);
  assert.match(rankTrendUiSource, /label: "漫播付费"/);
});

test("CV rank works expose platform ids and search result jumps", () => {
  const cvWorksStart = ranksPanelSource.indexOf("function CvWorksList");
  assert.notEqual(cvWorksStart, -1, "CV works list should exist");
  const cvWorksEnd = ranksPanelSource.indexOf("function CvRankItemCard", cvWorksStart);
  assert.notEqual(cvWorksEnd, -1, "CV works list should end before CV item card");
  const cvWorksSource = ranksPanelSource.slice(cvWorksStart, cvWorksEnd);

  assert.match(cvWorksSource, /PlatformIdIcon[\s\S]*platform=\{workPlatform\}/);
  assert.doesNotMatch(cvWorksSource, /PlatformDramaLink|ExternalLinkIcon|<a\b/);
  assert.match(cvWorksSource, /dramaId: work\.dramaId/);
  assert.match(cvWorksSource, /usageAction: "ranks_open_search_result"/);
  assert.match(cvWorksSource, /underline underline-offset-4/);
  assert.match(cvWorksSource, /formatRankCompactCount\(work\.viewCount\)/);
  assert.match(cvWorksSource, /title=\{work\.title\}/);
  assert.match(cvWorksSource, /const workPlatform = work\.platform \|\| platform/);
  assert.match(cvWorksSource, /truncate/);
});

test("CV rank works share one responsive cover and four-row details layout", () => {
  const cvWorksStart = ranksPanelSource.indexOf("function CvWorksList");
  assert.notEqual(cvWorksStart, -1, "CV works list should exist");
  const cvWorksEnd = ranksPanelSource.indexOf("function CvRankItemCard", cvWorksStart);
  assert.notEqual(cvWorksEnd, -1, "CV works list should end before CV item card");
  const cvWorksSource = ranksPanelSource.slice(cvWorksStart, cvWorksEnd);

  assert.match(
    cvWorksSource,
    /grid-cols-\[4rem_minmax\(0,1fr\)\][\s\S]*sm:grid-cols-\[4\.5rem_minmax\(0,1fr\)\]/
  );
  assert.match(cvWorksSource, /size-16[\s\S]*sm:size-\[4\.5rem\]/);
  assert.equal(cvWorksSource.match(/<PlatformIdIcon/g)?.length ?? 0, 1);
  assert.equal(cvWorksSource.match(/<PlayCircleIcon/g)?.length ?? 0, 1);
  assert.equal(cvWorksSource.match(/<MicIcon/g)?.length ?? 0, 1);
  assert.doesNotMatch(cvWorksSource, /sm:hidden/);
  assert.doesNotMatch(cvWorksSource, /hidden min-w-0 sm:block/);
  assert.match(
    cvWorksSource,
    /title=\{work\.title\}[\s\S]*className="[^"]*w-full truncate[^"]*"[\s\S]*PlatformIdIcon[\s\S]*\{work\.dramaId\}[\s\S]*PlayCircleIcon[\s\S]*MicIcon/
  );
  assert.doesNotMatch(
    cvWorksSource.slice(cvWorksSource.indexOf("<PlayCircleIcon"), cvWorksSource.indexOf("<MicIcon")),
    /truncate/
  );
  assert.doesNotMatch(cvWorksSource.slice(cvWorksSource.indexOf("<MicIcon")), /truncate/);
});

test("CV series scroll without an outer works-list frame", () => {
  const cvWorksStart = ranksPanelSource.indexOf("function CvWorksList");
  const cvWorksEnd = ranksPanelSource.indexOf("function useCvRankTrend", cvWorksStart);
  const cvWorksSource = ranksPanelSource.slice(cvWorksStart, cvWorksEnd);
  const scrollClass = ranksPanelSource.match(/className="([^"]*max-h-\[24rem\][^"]*)"/)?.[1] ?? "";

  assert.doesNotMatch(cvWorksSource, /作品列表|rounded-lg border/);
  assert.match(ranksPanelSource, /<CvSeriesGroup/);
  assert.match(scrollClass, /overflow-y-auto/);
  assert.match(scrollClass, /overscroll-contain/);
  assert.doesNotMatch(scrollClass, /\brounded/);
  assert.doesNotMatch(scrollClass, /\bborder/);
  assert.doesNotMatch(scrollClass, /\bbg-/);
});

test("CV rank TOP3 row uses one accordion-style disclosure trigger", () => {
  const cvItemStart = ranksPanelSource.indexOf("function CvRankItemCard");
  assert.notEqual(cvItemStart, -1, "CV item card should exist");
  const cvItemEnd = ranksPanelSource.indexOf("function CvRankColumn", cvItemStart);
  assert.notEqual(cvItemEnd, -1, "CV item card should end before CV column");
  const cvItemSource = ranksPanelSource.slice(cvItemStart, cvItemEnd);

  assert.match(cvItemSource, /const worksRegionId = useId\(\)/);
  assert.match(
    cvItemSource,
    /<button[\s\S]*className="[^"]*col-span-2[^"]*w-full[^"]*"[\s\S]*aria-expanded=\{isExpanded\}[\s\S]*aria-controls=\{worksRegionId\}[\s\S]*\{topWorksText\}[\s\S]*<ChevronDownIcon/
  );
  assert.match(cvItemSource, /group-aria-expanded:rotate-180/);
  assert.match(cvItemSource, /id=\{worksRegionId\}[\s\S]*<CvWorksList/);
  assert.equal(cvItemSource.match(/<ChevronDownIcon/g)?.length ?? 0, 1);
  assert.doesNotMatch(cvItemSource, /<ChevronUpIcon/);
  assert.doesNotMatch(cvItemSource, /variant="outline"[\s\S]*收起作品列表/);
});

test("CV rank actions appear before the TOP3 disclosure row", () => {
  const cvItemStart = ranksPanelSource.indexOf("function CvRankItemCard");
  const cvItemEnd = ranksPanelSource.indexOf("function CvRankColumn", cvItemStart);
  const cvItemSource = ranksPanelSource.slice(cvItemStart, cvItemEnd);
  const actionsIndex = cvItemSource.indexOf("<CvRankActions");
  const disclosureIndex = cvItemSource.lastIndexOf("<button", cvItemSource.indexOf("aria-expanded"));

  assert.notEqual(actionsIndex, -1, "CV actions should exist");
  assert.notEqual(disclosureIndex, -1, "TOP3 disclosure should exist");
  assert.ok(actionsIndex < disclosureIndex, "CV actions should render before the TOP3 disclosure");
});

test("CV rank card aligns actions with the CV name and TOP3 with the rank edge", () => {
  const cvItemStart = ranksPanelSource.indexOf("function CvRankItemCard");
  const cvItemEnd = ranksPanelSource.indexOf("function CvRankColumn", cvItemStart);
  const cvItemSource = ranksPanelSource.slice(cvItemStart, cvItemEnd);

  assert.equal(cvItemSource.match(/<CvRankActions/g)?.length ?? 0, 1);
  assert.match(
    cvItemSource,
    /size-\[3\.75rem\][^"]*sm:size-\[4\.25rem\]/
  );
  assert.doesNotMatch(cvItemSource, /sm:row-span-3/);
  assert.match(
    cvItemSource,
    /<div className="col-start-2 min-w-0 text-sm">[\s\S]*<CvRankActions/
  );
  assert.match(
    cvItemSource,
    /className="group col-span-2 flex w-full[^"]*"/
  );
});

test("CV rank action items use compact spacing without shrinking the trend touch target", () => {
  const actionsStart = ranksPanelSource.indexOf("function CvRankActions");
  const cvItemStart = ranksPanelSource.indexOf("function CvRankItemCard");
  const cvItemEnd = ranksPanelSource.indexOf("function CvRankColumn", cvItemStart);
  const actionsSource = ranksPanelSource.slice(actionsStart, cvItemStart);
  const cvItemSource = ranksPanelSource.slice(cvItemStart, cvItemEnd);

  assert.match(
    cvItemSource,
    /<CvRankActions[\s\S]*className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1\.5"/
  );
  assert.match(actionsSource, /<RankTrendButton[\s\S]*density="inline"/);
});

test("ordinary stats task transport and run lifecycle live behind the stats task boundary", () => {
  assert.match(toolViewSource, /from "@\/app\/statsTaskClient"/);
  assert.match(toolViewSource, /from "@\/app\/useStatsTaskRun"/);
  assert.match(toolViewSource, /const statsTaskRun = useStatsTaskRun\(\{/);
  assert.match(toolViewSource, /statsTaskRun\.beginRun\(platform, \{ replay \}\)/);
  assert.match(toolViewSource, /return statsTaskRun\.cancelRun\(platform\)/);
  assert.match(toolViewSource, /return statsTaskRun\.startStatsTask\(platform, taskType, payload, runId, signal\)/);
  assert.match(toolViewSource, /const pageExitHandler = \(\) => \{[\s\S]*statsTaskRun\.notifyAllActiveTaskCancels\(\)/);
  assert.match(toolViewSource, /function applyTaskSnapshot\(platform, snapshot\)/);
  assert.match(toolViewSource, /statsHistory\.recordCompletedStatsHistory\(platform, taskType, taskId, snapshot, runData\?\.replay \|\| null\)/);
  assert.ok(
    toolViewSource.indexOf("statsTaskRun.notifyAllActiveTaskCancels()") < toolViewSource.indexOf("statsTaskRun.dispose()"),
    "page-exit notification should be declared before task cleanup"
  );
  assert.doesNotMatch(toolViewSource, /function buildTaskSnapshotUrl\(/);
  assert.doesNotMatch(toolViewSource, /async function getJson\(/);
  assert.match(statsTaskClientSource, /export async function createStatsTask/);
  assert.match(statsTaskClientSource, /buildVersionedUrl\("\/stat-tasks", frontendVersion\)/);
  assert.match(statsTaskClientSource, /export async function getStatsTaskSnapshot/);
  assert.match(statsTaskClientSource, /cache: "no-store"/);
  assert.match(statsTaskClientSource, /navigatorLike\?\.sendBeacon/);
  assert.match(statsTaskRunSource, /export function createStatsTaskRunController/);
  assert.match(statsTaskRunSource, /if \(!isCurrent\(context\)\) \{[\s\S]*requestTaskCancel\(taskId\)/);
  assert.match(statsTaskRunSource, /function finishRun\(platform, runId, status = "completed"\)[\s\S]*if \(!isCurrent\(context\)\)/);
  assert.match(statsTaskRunSource, /signal\?\.removeEventListener\?\.\("abort", handleAbort\)/);
  assert.match(statsHistorySource, /export function createStatsHistoryController/);
  assert.match(statsHistorySource, /function recordCompletedStatsHistory\(platform, taskType, taskId, snapshot, replay = null\)/);
  assert.match(statsHistorySource, /meta\.completedHistoryTaskIds\.has\(normalizedTaskId\)/);
});

test("paid ID-equivalent tasks and revenue actions pass ID-scoped stats sources", () => {
  assert.equal(
    searchResultsSource.match(/source: `\$\{getResultDramaId\(item\)\}payID`/g)?.length ?? 0,
    1
  );
  assert.equal(
    searchResultsSource.match(/source: `\$\{getResultDramaId\(item\)\}earn`/g)?.length ?? 0,
    1
  );
  assert.match(
    toolViewSource,
    /const paidSource = resolveIdStatisticsSource\(\{ platform, dramas: nextDramas, selectedEpisodes: selectedPaidEpisodes, source: options\?\.source \}\);[\s\S]*?\{ platform, source: paidSource, replay: options\?\.replay/
  );
  assert.match(
    toolViewSource,
    /const resolvedSource = resolveIdStatisticsSource\(\{[\s\S]*platform,[\s\S]*dramas: options\.dramas \|\| platformStatesRef\.current\[platform\]\?\.dramas,[\s\S]*selectedEpisodes,[\s\S]*source: options\?\.source,[\s\S]*\}\)/
  );
  assert.match(
    toolViewSource,
    /startStatsTask\(\s*platform,\s*"id",\s*\{ episodes: selectedEpisodes, source \}/
  );
  assert.match(appUtilsSource, /return isCompletePaidSelection \? `\$\{dramaId\}payID` : fallbackSource/);
  assert.match(
    toolViewSource,
    /startStatsTask\(\s*platform,\s*"revenue",\s*\{\s*dramaIds,\s*source: options\?\.source,/
  );
});

test("ongoing more menu keeps the requested action order and platform listening link", () => {
  const menuStart = ongoingPanelSource.indexOf('<DropdownMenuContent align="end" side="bottom">');
  const menuEnd = ongoingPanelSource.indexOf("</DropdownMenuContent>", menuStart);
  assert.notEqual(menuStart, -1, "ongoing more menu should exist");
  assert.notEqual(menuEnd, -1, "ongoing more menu should close");
  const menuSource = ongoingPanelSource.slice(menuStart, menuEnd);
  const trendIndex = menuSource.indexOf('<TrendingUpIcon aria-hidden="true"');
  const compareIndex = menuSource.indexOf('<ArrowLeftRightIcon aria-hidden="true"');
  const favoriteIndex = menuSource.indexOf("<StarIcon");
  const paidIdIndex = menuSource.indexOf("<UserSearchIcon");
  const revenueIndex = menuSource.indexOf("<HandCoinsIcon");
  const listenIndex = menuSource.indexOf("<PlatformDramaLink");
  assert.ok(trendIndex >= 0, "collapsed trend should be available as the first menu action");
  assert.ok(compareIndex > trendIndex, "collapsed compare should follow trend");
  assert.ok(favoriteIndex > compareIndex, "favorite should follow responsive actions");
  assert.ok(paidIdIndex > favoriteIndex, "paid ID should follow favorite");
  assert.ok(revenueIndex > paidIdIndex, "revenue should follow paid ID");
  assert.ok(listenIndex > revenueIndex, "platform listening should be last");
  assert.match(menuSource, /actionMode === "more-only"/);
  assert.match(menuSource, /actionMode !== "all"/);
  assert.match(menuSource, /disabled=\{!canOpenTrend\} onSelect=\{openTrendDialog\}/);
  assert.match(menuSource, /disabled=\{!canOpenTrend \|\| !onAddCompareItem\} onSelect=\{addCompareItem\}/);
  assert.match(menuSource, /statisticsActionsDisabled \|\| Boolean\(statisticsActionPending\)/);
  assert.match(platformTabLabelSource, /children \|\| `\$\{meta\.label\}收听`/);
  assert.match(platformTabLabelSource, /<PlatformGlyph platform=\{key\}[\s\S]*tone="inherit"/);
});

test("ongoing paid ID and revenue shortcuts log once, suppress jump logs, and start only after a successful jump", () => {
  assert.match(ongoingPanelSource, /const statisticsActionLockRef = useRef\(false\)/);
  assert.match(ongoingPanelSource, /statisticsActionLockRef\.current = true;[\s\S]*statisticsActionLockRef\.current = false;/);
  assert.match(ongoingPanelSource, /action === "paid_id_click"/);
  assert.match(ongoingPanelSource, /source: "ongoing",[\s\S]*success: true/);
  assert.match(ongoingPanelSource, /suppressUsageLog: true/);
  assert.match(ongoingPanelSource, /const opened = await onOpenSearchResult[\s\S]*if \(!opened\) \{[\s\S]*return;[\s\S]*\}/);
  assert.match(ongoingPanelSource, /source: `\$\{item\.id\}payID`/);
  assert.match(ongoingPanelSource, /source: `\$\{item\.id\}earn`/);
  assert.match(toolViewSource, /suppressUsageLog = false/);
  assert.match(toolViewSource, /suppressUsageLog === true \? \{ suppressUsageLog: true \} : \{\}/);
  assert.match(toolViewSource, /scrollToPanel\(resultsPanelRef\);\s*return true;/);
  assert.equal(toolViewSource.match(/return false;/g)?.length >= 3, true);
  assert.match(missevanRoutesSource, /const suppressUsageLog = req\.body\?\.suppressUsageLog === true/);
  assert.match(missevanRoutesSource, /if \(inputItems\.length && !suppressUsageLog\)/);
  assert.match(manboRoutesSource, /const suppressUsageLog = req\.body\?\.suppressUsageLog === true/);
  assert.match(manboRoutesSource, /if \(items\.length && !suppressUsageLog\)/);
  assert.match(serverSource, /\["paid_id_click", "revenue_click"\]\.includes\(action\)/);
  assert.match(serverSource, /!\["ongoing", "ranks", "cv_profile", "homeview"\]\.includes\(source\)/);
  assert.match(serverSource, /payload\.success !== true/);
  assert.match(serverSource, /platform,[\s\S]*action,[\s\S]*dramaId,[\s\S]*dramaName,[\s\S]*source,[\s\S]*success: true/);
});

test("rank drama cards use responsive actions, plain IDs, compact metrics, and statistics shortcuts", () => {
  const cardStart = ranksPanelSource.indexOf("function RankItemCard");
  const cardEnd = ranksPanelSource.indexOf("function getCvWorksPreviewText", cardStart);
  const cardSource = ranksPanelSource.slice(cardStart, cardEnd);
  assert.match(cardSource, /grid-cols-\[6rem_minmax\(0,1fr\)\]/);
  assert.match(cardSource, /size-24/);
  assert.match(cardSource, /<PlatformIdIcon[\s\S]*\{detailIdText\}/);
  assert.doesNotMatch(cardSource, /displayId=\{detailIdText\}/);
  assert.match(cardSource, /\["付费集弹幕ID数", "购买人数\/收听人数"\]\.includes\(metric\.label\) \? metric\.value : formatRankCardMetricValue\(rawValue\)/);
  assert.match(cardSource, /const metricLabel = `\$\{metric\.label\}: \$\{metric\.value\}`;[\s\S]*aria-label=\{metricLabel\}/);
  assert.match(ranksPanelSource, /const \[mode, setMode\] = useState\(peak \? "more-icon" : "more-only"\)/);
  assert.match(ranksPanelSource, /if \(typeof ResizeObserver === "undefined"\)/);
  assert.match(ranksPanelSource, /new ResizeObserver\(measure\)/);
  assert.match(ranksPanelSource, /"all"[\s\S]*"trend-more"[\s\S]*"more-only"/);
  assert.match(cardSource, /mode === "more-only"[\s\S]*TrendingUpIcon[\s\S]*mode !== "all"[\s\S]*ArrowLeftRightIcon/);
  assert.match(cardSource, /StarIcon[\s\S]*UserSearchIcon[\s\S]*HandCoinsIcon[\s\S]*appearance="menu"/);
  assert.match(cardSource, /source: "ranks", success: true/);
  assert.match(cardSource, /suppressUsageLog: true/);
  assert.match(cardSource, /source: `\$\{favoriteDramaId\}payID`/);
  assert.match(cardSource, /source: `\$\{favoriteDramaId\}earn`/);
  assert.match(toolViewSource, /<RanksPanel[\s\S]*statisticsActionsDisabled=\{statisticsActionsDisabled\}[\s\S]*onStartDramaPaidIdStatistics=\{startDramaPaidIdStatistics\}[\s\S]*onStartRevenueEstimate=\{startRevenueEstimate\}/);
  assert.match(serverSource, /!\["ongoing", "ranks", "cv_profile", "homeview"\]\.includes\(source\)/);
});

test("CV profile work cards reuse responsive actions and platform watermarks", () => {
  const workRowStart = cvProfileViewSource.indexOf("function WorkRow");
  const workRowEnd = cvProfileViewSource.indexOf("function decodeFilterSelection", workRowStart);
  const workRowSource = cvProfileViewSource.slice(workRowStart, workRowEnd);

  assert.match(cvProfileViewSource, /function useMeasuredWorkActionMode/);
  assert.match(cvProfileViewSource, /"all"[\s\S]*"trend-more"[\s\S]*"more-only"/);
  assert.match(cvProfileViewSource, /fetchRankTrendAvailabilityData/);
  assert.match(cvProfileViewSource, /renderedWorks\.filter/);
  assert.match(workRowSource, /<PlatformIdIcon[\s\S]*\{dramaId \|\| "暂无"\}/);
  assert.doesNotMatch(workRowSource, /idLabel="作品ID"/);
  assert.match(workRowSource, /<PlayCircleIcon[\s\S]*formatPlayback\(work\.playCount\)/);
  assert.match(workRowSource, /mode === "more-only"[\s\S]*TrendingUpIcon[\s\S]*mode !== "all"[\s\S]*ArrowLeftRightIcon/);
  assert.match(workRowSource, /StarIcon[\s\S]*UserSearchIcon[\s\S]*HandCoinsIcon[\s\S]*appearance="menu"/);
  assert.match(workRowSource, /source: "cv_profile",[\s\S]*success: true/);
  assert.match(workRowSource, /suppressUsageLog: true/);
  assert.match(workRowSource, /source: `\$\{dramaId\}payID`/);
  assert.match(workRowSource, /source: `\$\{dramaId\}earn`/);
  assert.match(workRowSource, /data-cv-work-cover[\s\S]*data-cv-work-meta[\s\S]*self-center/);
  assert.match(workRowSource, /data-cv-work-footer[\s\S]*data-cv-work-playback/);
  assert.match(workRowSource, /data-cv-work-actions/);
  assert.match(workRowSource, /data-cv-work-watermark[\s\S]*tone="inherit"/);
  const seriesGroupSource = readSourceIfExists("./CvSeriesGroup.jsx");
  assert.match(seriesGroupSource, /!compact[\s\S]*data-cv-series-watermark/);
  assert.match(seriesGroupSource, /cv-profile-platform-watermark pointer-events-none absolute right-3 top-3 z-0/);
  assert.match(seriesGroupSource, /<PlatformGlyph platform=\{series\.platform\} tone="inherit" className="size-\[4\.75rem\] sm:size-\[5\.5rem\]"/);
  assert.match(toolViewSource, /<CvProfileView[\s\S]*favoriteKeys=\{favoriteKeySet\}[\s\S]*onAddCompareItem=\{addDramaToCompareBasket\}[\s\S]*onStartRevenueEstimate=\{startRevenueEstimate\}/);
  assert.match(serverSource, /!\["ongoing", "ranks", "cv_profile", "homeview"\]\.includes\(source\)/);
  assert.match(indexCssSource, /\.cv-profile-platform-watermark[\s\S]*var\(--foreground\) 7%/);
  assert.match(indexCssSource, /\.cv-profile-platform-watermark \[data-platform="manbo"\][\s\S]*var\(--platform-manbo\) 20%/);
});

test("Missevan peak and CV ranks use the shared responsive visual language", () => {
  assert.match(ranksPanelSource, /function PeakRankFourthRow/);
  assert.match(ranksPanelSource, /formatRankCardMetricValue\(item\.view_count\)/);
  assert.match(ranksPanelSource, /mode !== "more-icon"[\s\S]*更多/);
  assert.match(ranksPanelSource, /className="hidden lg:flex"/);
  assert.match(ranksPanelSource, /className="mt-3 lg:hidden"/);
  assert.match(ranksPanelSource, /<RankWatermark rank=\{item\.rank\} \/>/);
  assert.match(rankTrendActionsSource, /h-8 min-h-8 min-w-11/);
  assert.match(ranksPanelSource, /<RankTrendButton[\s\S]*appearance="link"[\s\S]*<CompareActionButton[\s\S]*appearance="link"/);
  assert.match(rankTrendActionsSource, /border-0 bg-transparent[\s\S]*hover:underline[\s\S]*text-\[var\(--accent-success\)\][\s\S]*text-\[var\(--accent-compare\)\]/);
  assert.match(rankTrendActionsSource, /variant=\{isLink \? "ghost" : "outline"\}/);
  assert.match(cvSearchResultsSource, /results\.map[\s\S]*<Card[\s\S]*<CardContent[\s\S]*<button/);
});

test("all terminal stats tasks write one full-result summary through the engine hook", () => {
  assert.match(serverSource, /export function buildStatsTaskCompletedUsageLog\(snapshot = \{\}\)/);
  const completionLogSource = serverSource.slice(
    serverSource.indexOf("export function buildStatsTaskCompletedUsageLog"),
    serverSource.indexOf("\nexport function buildFavoriteUsageLog")
  );
  assert.match(completionLogSource, /action: "calculate"/);
  assert.doesNotMatch(completionLogSource, /action: "missevan_request"/);
  assert.match(serverSource, /result: snapshot\.result \?\? null/);
  assert.match(serverSource, /onTerminal: async \(snapshot\)/);
  assert.match(serverSource, /await writeUsageLog\(entry\)/);
  assert.match(completionLogSource, /\["completed", "failed", "cancelled"\]/);
});

test("backend runtime logs flow through the structured logger", () => {
  assert.doesNotMatch(`${serverSource}\n${taskEngineSource}`, /console\.(?:log|info|warn|error)\(/);
  assert.match(loggerSource, /message: normalizedEvent/);
  assert.match(loggerSource, /category: normalizedCategory/);
  assert.match(loggerSource, /createCategoryFileSink/);
  assert.match(serverSource, /category === LOG_CATEGORIES\.TASK_SUMMARY|logger\.taskSummary/);
  assert.doesNotMatch(serverSource, /console\.log\("\[usage\]"/);
});

test("rank category tabs adapt to the number of categories", () => {
  assert.match(ranksPanelSource, /getRankGridStyle/);
  assert.match(ranksPanelSource, /style=\{getRankGridStyle\(platformData\.categories\.length\)\}/);
  assert.doesNotMatch(ranksPanelSource, /TabsList className="\$\{mobileMenuTabsListClassName\} grid-cols-4"/);
  assert.doesNotMatch(ranksPanelSource, /mobileRankPillTabsListClassName/);
  assert.doesNotMatch(ranksPanelSource, /mobileRankPillTabClassName/);
  assert.match(ranksPanelSource, /const ScopeTabList = hasCvPlatformScopes \? RankPlatformTabList : TabsList/);
  assert.match(ranksPanelSource, /className: `\$\{mobileTextTabsListClassName\} ml-auto w-fit`/);
});

test("rank trend dialog shows metric refresh time in device timezone", () => {
  assert.match(rankTrendUiSource, /数据刷新于：/, "trend date row should include metric refresh copy");
  assert.match(rankTrendUiSource, /formatDeviceDateTime/, "trend refresh time should use the shared device-time formatter");
  assert.match(rankTrendUiSource, /generatedAt/, "trend UI should read generatedAt from metric window data");
});

test("rank trend chart uses shared single-axis chart helpers", () => {
  const chartUtilsSource = readFileSync(new URL("./rankTrendChartUtils.js", import.meta.url), "utf8");

  assert.match(rankTrendUiSource, /buildTrendChartLines as buildSingleAxisTrendChartLines/);
  assert.match(rankTrendUiSource, /getTrendAxisY as getSingleAxisTrendAxisY/);
  assert.match(rankTrendUiSource, /buildSingleAxisTrendChartLines\(availableMetrics, \{ chartMode \}\)/);
  assert.match(chartUtilsSource, /export function buildTrendValuePoints/);
  assert.match(chartUtilsSource, /export function buildTrendDeltaPoints/);
  assert.match(chartUtilsSource, /\.filter\(\(point\) => !point\?\.isPreWindow\)/);
});

test("rank trend backend keeps sparse missing dates instead of dropping them", () => {
  assert.match(ranksTrendUtilsSource, /function getMetricHistoryRange/);
  assert.match(ranksTrendUtilsSource, /function getRepeatedTrendSampleDateSet/);
  assert.match(ranksTrendUtilsSource, /function areTrendMetricValuesEqual/);
  assert.match(ranksTrendUtilsSource, /metricConfigs = getRankTrendMetricConfigs\(platform\)/);
  assert.match(ranksTrendUtilsSource, /const staleDateSet = getRepeatedTrendSampleDateSet/);
  assert.match(ranksTrendUtilsSource, /staleDateSet\.has\(date\) \? null : getDramaMetrics/);
  assert.match(ranksTrendUtilsSource, /const windowHistory = history\.filter\(\(point\) => !point\.isPreWindow\)/);
  assert.match(ranksTrendUtilsSource, /const availableHistory = windowHistory\.filter\(\(point\) => point\.drama\)/);
  assert.match(ranksTrendUtilsSource, /buildMetric\(config, history, windowHistory\)/);
  assert.match(ranksTrendUtilsSource, /buildPeakSeriesMetric\(config, history, windowHistory\)/);
  assert.match(ranksTrendUtilsSource, /isPreWindow: true/);
  assert.match(ranksTrendUtilsSource, /const staleDateSet = getRepeatedPeakSeriesSampleDateSet/);
  assert.match(ranksTrendUtilsSource, /staleDateSet\.has\(date\) \? \{ date \} : samplesByDate\[date\]/);
  assert.doesNotMatch(
    ranksTrendUtilsSource,
    /\.map\(\(date\) => \(\{\s*date,\s*drama: getDramaMetrics\(snapshotsByDate\[date\], id\),\s*\}\)\)\s*\.filter\(\(point\) => point\.drama\)/,
    "window trend history should preserve dates whose current drama is missing"
  );
  assert.doesNotMatch(
    ranksTrendUtilsSource,
    /\.map\(\(date\) => samplesByDate\[date\]\)\s*\.filter\(Boolean\)/,
    "peak series history should preserve dates whose sample is missing"
  );
});

test("rank trend details use no-data copy while chart skips null points", () => {
  const chartUtilsSource = readFileSync(new URL("./rankTrendChartUtils.js", import.meta.url), "utf8");

  assert.match(rankTrendUiSource, /function formatTrendSnapshotValue\(value\)/);
  assert.match(rankTrendUiSource, /value == null \? "暂无数据" : formatTrendValue\(value\)/);
  assert.match(rankTrendUiSource, /formatTrendSnapshotValue\(row\.values\[column\.key\]\)/);
  assert.match(chartUtilsSource, /getTrendNumber\(point\.axisValue\) == null/);
  assert.match(chartUtilsSource, /position: getTrendNumber\(point\.axisValue\) == null/);
});

test("rank trend chart legend selects exactly one metric with radio controls", () => {
  assert.match(rankTrendUiSource, /function TrendMetricRadioLegend/);
  assert.match(rankTrendUiSource, /type="radio"/);
  assert.match(rankTrendUiSource, /name="rank-trend-metric"/);
  assert.match(rankTrendUiSource, /checked=\{isSelected\}/);
  assert.match(rankTrendUiSource, /onChange=\{\(\) => onSelectMetric\?\.\(metric\.key\)\}/);
  assert.match(rankTrendUiSource, /const \[selectedMetricKey, setSelectedMetricKey\] = useState\(initialMetricKey\)/);
  assert.match(rankTrendUiSource, /function selectTrendMetric\(metricKey\)/);
  assert.match(rankTrendUiSource, /const selectedChartMetric = chartMetrics\.find\(\(metric\) => metric\.key === selectedMetricKey\)[\s\S]*?\|\| chartMetrics\.find\(\(metric\) => metric\.key === initialMetricKey\)[\s\S]*?\|\| chartMetrics\[0\] \|\| null/);
  assert.match(rankTrendUiSource, /const visibleChartMetrics = selectedChartMetric \? \[selectedChartMetric\] : \[\]/);
  assert.match(rankTrendUiSource, /setSelectedMetricKey\(initialMetricKey\)/);
  assert.doesNotMatch(rankTrendUiSource, /visibleMetricKeys/);
  assert.doesNotMatch(rankTrendUiSource, /TrendMetricToggleLegend/);
  assert.doesNotMatch(rankTrendUiSource, /type="checkbox"/);

  const lineChartStart = rankTrendUiSource.indexOf("function RankTrendLineChart");
  const lineChartEnd = rankTrendUiSource.indexOf("function getSnapshotColumns", lineChartStart);
  assert.notEqual(lineChartStart, -1, "RankTrendLineChart should exist");
  assert.notEqual(lineChartEnd, -1, "RankTrendLineChart should end before snapshot helpers");
  const lineChartSource = rankTrendUiSource.slice(lineChartStart, lineChartEnd);
  assert.doesNotMatch(lineChartSource, /className="size-2 rounded-full"/);
  assert.match(lineChartSource, /<TrendMetricRadioLegend/);
  assert.doesNotMatch(lineChartSource, /rightAxis/);
  assert.match(lineChartSource, /\.markers\.map/);
});

test("rank trend chart data points show hover and touch tooltips", () => {
  const lineChartStart = rankTrendUiSource.indexOf("function RankTrendLineChart");
  const lineChartEnd = rankTrendUiSource.indexOf("function getSnapshotColumns", lineChartStart);
  assert.notEqual(lineChartStart, -1, "RankTrendLineChart should exist");
  assert.notEqual(lineChartEnd, -1, "RankTrendLineChart should end before snapshot helpers");
  const lineChartSource = rankTrendUiSource.slice(lineChartStart, lineChartEnd);

  assert.match(lineChartSource, /const \[hoveredPoint, setHoveredPoint\] = useState\(null\)/);
  assert.match(lineChartSource, /const \[selectedPoint, setSelectedPoint\] = useState\(null\)/);
  assert.match(lineChartSource, /const chartMetricSignature = availableMetrics[\s\S]*\.map\(\(metric\) => `\$\{metric\.key\}:/);
  assert.match(lineChartSource, /useEffect\(\(\) => \{[\s\S]*setHoveredPoint\(null\);[\s\S]*setSelectedPoint\(null\);[\s\S]*\}, \[windowKey, chartMetricSignature, chartMode\]\)/);
  assert.match(lineChartSource, /const activeTooltipPoint = selectedPoint \|\| hoveredPoint/);
  assert.match(lineChartSource, /function buildTooltipPoint\(line, point, position, style\)/);
  assert.match(lineChartSource, /value: chartMode === "increment" \? formatSignedTrendValue\(point\.displayValue\) : formatTrendValue\(point\.value\)/);
  assert.match(lineChartSource, /date: formatTrendDate\(point\.date\)/);
  assert.match(lineChartSource, /onClick=\{\(\) => setSelectedPoint\(null\)\}/);
  assert.match(lineChartSource, /onPointerEnter=\{\(\) => setHoveredPoint\(tooltipPoint\)\}/);
  assert.match(lineChartSource, /onPointerLeave=\{\(\) => setHoveredPoint\(null\)\}/);
  assert.match(lineChartSource, /onClick=\{\(event\) => \{[\s\S]*event\.stopPropagation\(\);[\s\S]*setSelectedPoint\(tooltipPoint\)/);
  assert.match(lineChartSource, /className="absolute size-7 -translate-x-1\/2 -translate-y-1\/2 rounded-full/);
  assert.match(lineChartSource, /borderColor: activeTooltipPoint\.color/);
  assert.match(lineChartSource, /activeTooltipPoint\.date[\s\S]*activeTooltipPoint\.value/);
  assert.match(lineChartSource, /formatTrendValue\(point\.value\)/);
  assert.doesNotMatch(lineChartSource, /formatAxisPercent\(point\.percent\)/);
});

test("compare trend chart data points show hover and touch tooltips", () => {
  const chartStart = dramaCompareSource.indexOf("function CompareTrendChart");
  const chartEnd = dramaCompareSource.indexOf("export function DramaCompareDialog", chartStart);
  assert.notEqual(chartStart, -1, "CompareTrendChart should exist");
  assert.notEqual(chartEnd, -1, "CompareTrendChart should end before dialog");
  const chartSource = dramaCompareSource.slice(chartStart, chartEnd);

  assert.match(chartSource, /const \[hoveredPoint, setHoveredPoint\] = useState\(null\)/);
  assert.match(chartSource, /const \[selectedPoint, setSelectedPoint\] = useState\(null\)/);
  assert.match(chartSource, /const activeTooltipPoint = selectedPoint \|\| hoveredPoint/);
  assert.match(chartSource, /const chartMetricSignature = rawChartMetrics[\s\S]*\.map\(\(metric\) => `\$\{metric\.key\}:/);
  assert.match(chartSource, /useEffect\(\(\) => \{[\s\S]*setHoveredPoint\(null\);[\s\S]*setSelectedPoint\(null\);[\s\S]*\}, \[windowKey, metricOption\?\.key, chartMode, chartMetricSignature\]\)/);
  assert.match(chartSource, /role="group"[\s\S]*tabIndex=\{0\}[\s\S]*aria-label="剧集对比趋势图交互区域"/);
  assert.match(chartSource, /onClick=\{\(\) => setSelectedPoint\(null\)\}/);
  assert.match(chartSource, /event\.key === "Escape"[\s\S]*setSelectedPoint\(null\)/);
  assert.match(chartSource, /onPointerEnter=\{\(\) => setHoveredPoint\(tooltipPoint\)\}/);
  assert.match(chartSource, /onFocus=\{\(\) => setHoveredPoint\(tooltipPoint\)\}/);
  assert.match(chartSource, /onClick=\{\(event\) => \{[\s\S]*event\.stopPropagation\(\);[\s\S]*setSelectedPoint\(tooltipPoint\)/);
  assert.match(chartSource, /className="absolute size-7 -translate-x-1\/2 -translate-y-1\/2 cursor-pointer rounded-full/);
  assert.match(chartSource, /chartMode === "increment"[\s\S]*formatSignedPlainNumber\(point\.displayValue\)[\s\S]*formatOptionalPlainNumber\(point\.value\)/);
  assert.match(chartSource, /borderColor: activeTooltipPoint\.color/);
  assert.match(chartSource, /activeTooltipPoint\.date[\s\S]*activeTooltipPoint\.label[\s\S]*activeTooltipPoint\.value/);
  assert.match(chartSource, /clampCompareTooltipPercent/);
});

test("rank trend dialog uses compact window tabs and details trigger", () => {
  const dialogStart = rankTrendUiSource.indexOf("export function RankTrendDialog");
  assert.notEqual(dialogStart, -1, "RankTrendDialog should exist");
  const dialogSource = rankTrendUiSource.slice(dialogStart);
  assert.doesNotMatch(dialogSource, /TabsList className="grid w-full grid-cols-3"/);
  assert.match(dialogSource, /TabsList className="inline-flex h-\[34px\] w-fit items-center justify-center text-xs!"/);
  assert.match(dialogSource, /TabsTrigger key=\{key\} data-touch="compact" className="h-\[26px\] min-w-0 px-3 text-xs!"/);

  const detailsStart = rankTrendUiSource.indexOf("function TrendSnapshotDetails");
  const detailsEnd = rankTrendUiSource.indexOf("export function RankTrendDeltaBadge", detailsStart);
  assert.notEqual(detailsStart, -1, "TrendSnapshotDetails should exist");
  assert.notEqual(detailsEnd, -1, "TrendSnapshotDetails should end before delta badge");
  const detailsSource = rankTrendUiSource.slice(detailsStart, detailsEnd);
  assert.match(detailsSource, /className="flex h-8 w-full items-center justify-between gap-2 px-2\.5 text-left text-xs! font-medium text-foreground"/);
});

test("rank trend dialog exposes absolute and increment curve modes", () => {
  assert.match(rankTrendUiSource, /aria-label="趋势曲线类型"/);
  assert.match(rankTrendUiSource, /<Tabs value=\{selectedChartMode\} onValueChange=\{setSelectedChartMode\}/);
  assert.match(rankTrendUiSource, /<TabsTrigger data-touch="compact" className="h-\[26px\] min-w-0 px-3 text-xs!" value="absolute">[\s\S]*绝对值/);
  assert.match(rankTrendUiSource, /<TabsTrigger data-touch="compact" className="h-\[26px\] min-w-0 px-3 text-xs!" value="increment">[\s\S]*增量/);
  assert.doesNotMatch(rankTrendUiSource, /<select[\s\S]*aria-label="趋势曲线类型"/);
  assert.doesNotMatch(rankTrendUiSource, /<option value="absolute">绝对值曲线<\/option>/);
  assert.match(rankTrendUiSource, /chartMode=\{selectedChartMode\}/);
  assert.match(rankTrendUiSource, /buildSingleAxisTrendChartLines/);
  assert.doesNotMatch(rankTrendUiSource, /buildDualAxisTrendChartLines/);
});

test("rank trend details keep the CV disclosure outside the horizontally scrollable table", () => {
  const detailsStart = rankTrendUiSource.indexOf("function TrendSnapshotDetails");
  const detailsEnd = rankTrendUiSource.indexOf("export function RankTrendDeltaBadge", detailsStart);
  assert.notEqual(detailsStart, -1, "TrendSnapshotDetails should exist");
  assert.notEqual(detailsEnd, -1, "TrendSnapshotDetails should end before delta badge");
  const detailsSource = rankTrendUiSource.slice(detailsStart, detailsEnd);

  assert.match(detailsSource, /aria-label="收起数据明细"/);
  assert.match(detailsSource, /\{column\.label\}/);
  assert.match(detailsSource, /!isOpen \|\| isCvTable \? \(/);
  assert.match(detailsSource, /className="flex h-8 w-full[\s\S]*text-xs!/);
  assert.match(detailsSource, /max-h-44 overflow-auto/);
  assert.match(detailsSource, /min-w-\[34rem\]/);
  assert.match(detailsSource, /const showCollapse = !isCvTable && index === columns\.length - 1/);
  assert.match(detailsSource, /showCollapse \? "relative pr-8" : ""/);
  assert.match(rankTrendUiSource, /key: "combined_total_view_count", label: "双平台总播放量"[\s\S]*?key: "combined_paid_view_count", label: "双平台付费播放量"[\s\S]*?key: "missevan_total_view_count", label: "猫耳汇总"/);
  assert.doesNotMatch(detailsSource, /colSpan=\{columns\.length\}/);
  assert.doesNotMatch(detailsSource, /index === 0 \? \(/);
});

test("tool shell includes a global background task center and inline compare basket", () => {
  assert.match(toolViewSource, /import \{ BackgroundTaskCenter \} from "@\/app\/BackgroundTaskCenter"/);
  assert.match(toolViewSource, /<BackgroundTaskCenter[\s\S]*task=\{backgroundTask\}[\s\S]*isDesktopApp=\{appConfig\.desktopApp\}[\s\S]*onOpenResults=\{openBackgroundTaskResult\}[\s\S]*onDismiss=\{\(\) => setBackgroundTask\(createIdleBackgroundTask\(\)\)\}/);
  assert.match(toolViewSource, /backgroundTask/);
  assert.match(toolViewSource, /statisticsActionsDisabled/);
  assert.match(toolViewSource, /DramaCompareBasket/);
  assert.match(toolViewSource, /DramaCompareDialog/);
  assert.match(dramaCompareUtilsSource, /MAX_COMPARE_ITEMS = 6/);
  assert.match(backgroundTaskCenterSource, /\$\{progress\}%/);
  assert.match(toolViewSource, /import \{ useDramaCompare \} from "@\/app\/useDramaCompare"/);
  assert.match(toolViewSource, /\} = useDramaCompare\(\);/);
  assert.match(useDramaCompareSource, /const \[compareBasketOpen, setCompareBasketOpen\] = useState\(false\)/);
  assert.match(useDramaCompareSource, /const \[compareDialogOpen, setCompareDialogOpen\] = useState\(false\)/);
  assert.match(useDramaCompareSource, /const \[compareItems, setCompareItems\] = useState\(\[\]\)/);
  assert.match(useDramaCompareSource, /const compareItemsRef = useRef\(\[\]\)/);
  assert.match(dramaCompareSource, /w-\[min\(60vw,18rem\)\]/);
  assert.match(dramaCompareSource, /max-h-\[13\.5rem\] overflow-y-auto/);
  assert.match(dramaCompareSource, /对比 \{items\.length\}\/\{MAX_COMPARE_ITEMS\}/);
  assert.match(backgroundTaskCenterSource, /data-touch="compact"[\s\S]*after:inset-x-0 after:-inset-y-2[\s\S]*查看结果/);
  assert.match(dramaCompareSource, /data-touch="compact"[\s\S]*className="relative overflow-visible text-sm! after:absolute after:inset-x-0 after:-inset-y-2[\s\S]*<ArrowLeftRightIcon[\s\S]*对比/);
  assert.match(dramaCompareSource, /const compareBasketTitleSummary = items\.map/);
  assert.match(dramaCompareSource, /-ml-\d/);
  assert.match(dramaCompareSource, /aria-label="收起对比"[\s\S]*<ChevronDownIcon/);
  assert.doesNotMatch(dramaCompareSource, /对比篮/);
  assert.match(useDramaCompareSource, /toast\.success\("已加入对比。"\)/);
  assert.doesNotMatch(useDramaCompareSource, /toast\.success\("已加入对比篮。"\)/);
  const addCompareStart = useDramaCompareSource.indexOf("function addDramaToCompareBasket");
  const addCompareEnd = useDramaCompareSource.indexOf("function canAddDramaToCompareBasket", addCompareStart);
  assert.notEqual(addCompareStart, -1, "addDramaToCompareBasket should exist");
  assert.notEqual(addCompareEnd, -1, "addDramaToCompareBasket should end before availability checks");
  const addCompareSource = useDramaCompareSource.slice(addCompareStart, addCompareEnd);
  assert.match(addCompareSource, /getCompareItemKey\(normalized\)/, "comparison entries should deduplicate by their normalized key");
  assert.match(addCompareSource, /current\.some\(\(item\) => item\.key === key\)/, "comparison entries should reject duplicates");
  assert.match(addCompareSource, /current\.length >= MAX_COMPARE_ITEMS/, "comparison entries should retain their maximum size");
  assert.match(addCompareSource, /compareKind === "peak_series"[\s\S]*巅峰榜系列只能和其他巅峰榜系列对比/, "series comparisons should remain type-safe");
  assert.doesNotMatch(addCompareSource, /setCompareItems\(\(current\)/);
  assert.match(useDramaCompareSource, /function canAddDramaToCompareBasket[\s\S]*compareItemsRef\.current[\s\S]*current\.length >= MAX_COMPARE_ITEMS[\s\S]*getCompareItemKey\(\{ compareKind, platform, id \}\)/);
  assert.match(useDramaCompareSource, /function removeDramaFromCompareBasket\(key\) \{[\s\S]*commitCompareItems\(compareItemsRef\.current\.filter\(\(item\) => item\.key !== key\)\)/);
  assert.match(useDramaCompareSource, /function clearCompareBasket\(\) \{[\s\S]*commitCompareItems\(\[\]\);[\s\S]*setCompareBasketOpen\(false\);[\s\S]*setCompareDialogOpen\(false\);/);
  assert.doesNotMatch(addCompareSource, /setCompareBasketOpen\(true\)/);
  assert.match(toolViewSource, /function openCompareDialogFromBasket\(\) \{[\s\S]*logCompareUsage\(compareItems\);[\s\S]*openCompareDialog\(\);/);
  assert.doesNotMatch(toolViewSource, /\{ key: "compare", label: "对比信息" \}/);
  assert.doesNotMatch(toolViewSource, /<ComparePanel/);

  assert.match(backgroundTaskCenterSource, /const \[desktopCollapsed, setDesktopCollapsed\] = useState\(false\)/);
  assert.match(backgroundTaskCenterSource, /if \(task\?\.isRunning\) \{[\s\S]*setDesktopCollapsed\(false\)/);
  assert.match(backgroundTaskCenterSource, /function handleDesktopDismiss\(\) \{[\s\S]*if \(task\?\.isRunning\) \{[\s\S]*setDesktopCollapsed\(true\)[\s\S]*return/);
  assert.match(backgroundTaskCenterSource, /pointer-events-none/);
  assert.match(backgroundTaskCenterSource, /pointer-events-auto/);
  assert.match(backgroundTaskCenterSource, /desktopCollapsed \? \(/);
  assert.match(backgroundTaskCenterSource, /aria-label="展开后台任务中心"/);
  assert.match(backgroundTaskCenterSource, /grid min-w-0 w-full gap-2/);
  assert.match(backgroundTaskCenterSource, /flex min-w-0 w-full items-start/);
  assert.match(backgroundTaskCenterSource, /min-w-0 flex-1/);
  assert.match(backgroundTaskCenterSource, /whitespace-normal break-words text-xs leading-5[\s\S]*overflow-wrap:anywhere/);
  assert.match(backgroundTaskCenterSource, /h-2\.5 min-w-0 max-w-full rounded-full/);
  assert.match(backgroundTaskCenterSource, /box-border min-w-0 w-\[min\(21rem,calc\(100vw-1\.5rem\)\)\] overflow-hidden/);
  assert.doesNotMatch(backgroundTaskCenterSource, /truncate text-xs text-muted-foreground/);
});

test("favorites refresh reports through the background task center", () => {
  assert.match(favoritesPanelSource, /onBackgroundTaskChange/);
  assert.match(useFavoriteRefreshSource, /type: "favorites_refresh"/);
  assert.match(toolViewSource, /onBackgroundTaskChange=\{setBackgroundTask\}/);
});

test("favorite refresh maps live task progress into each batch item", () => {
  assert.match(favoritesRefreshServiceSource, /function getStatsTaskProgressSnapshot/);
  assert.match(favoritesRefreshServiceSource, /任务排队中，前方 \$\{queuePosition\} 个任务/);
  assert.match(favoritesRefreshServiceSource, /onProgress\?\.\(progressSnapshot\)/);
  assert.match(favoritesRefreshServiceSource, /progress: 15 \+ Math\.floor\(clampFavoriteProgress\(snapshot\.progress\) \* 0\.8\)/);
  assert.match(favoritesRefreshServiceSource, /function getFavoriteBatchProgress/);
  assert.match(favoritesRefreshServiceSource, /\(\(index \+ itemProgress \/ 100\) \/ count\) \* 100/);
  assert.match(useFavoriteRefreshSource, /Math\.max\(latestProgress, getFavoriteBatchProgress/);
  assert.doesNotMatch(useFavoriteRefreshSource, /Math\.floor\(\(index \/ queue\.length\) \* 100\)/);
  assert.match(toolViewSource, /currentAction: ""/);
  assert.match(useFavoriteRefreshSource, /action\.includes\(favoriteTitle\) \? action : `\$\{favoriteTitle\} · \$\{action\}`/);
  assert.match(useFavoriteRefreshSource, /if \(!stoppedByAccessDenied\) \{[\s\S]*?onClearSelection\?\.\(\);[\s\S]*?\}/);
  assert.match(favoritesPanelSource, /onClearSelection: \(\) => setSelectedKeys\(new Set\(\)\)/);
});

test("search keeps trend visible while compare moves into the more menu", () => {
  assert.match(rankTrendUiSource, /export function CompareActionButton/);
  assert.match(rankTrendUiSource, /ArrowLeftRightIcon/);
  assert.doesNotMatch(rankTrendUiSource, /GitCompareArrowsIcon/);
  assert.doesNotMatch(toolViewSource, /GitCompareArrowsIcon/);
  assert.match(searchResultsSource, /className=\{trendResultActionButtonClass\}[\s\S]*趋势/);
  assert.match(searchResultsSource, /<DropdownMenuItem disabled=\{!canShowTrend \|\| \(canAddCompareItem[\s\S]*对比/);
  assert.match(ongoingPanelSource, /ongoingTrendButtonClassName[\s\S]*<TrendingUpIcon[\s\S]*趋势/);
  assert.match(ongoingPanelSource, /ongoingCompareButtonClassName[\s\S]*<ArrowLeftRightIcon[\s\S]*对比/);
  assert.match(ranksPanelSource, /<RankTrendButton[\s\S]*<CompareActionButton/);
  assert.match(ongoingPanelSource, /grid-cols-\[116px_minmax\(0,1fr\)\] items-stretch/);
  assert.match(ongoingPanelSource, /relative size-\[116px\] shrink-0 self-center/);
  assert.doesNotMatch(ongoingPanelSource, /sm:size-28|sm:grid-cols-\[7rem/);
  assert.match(ongoingPanelSource, /const \[actionMode, setActionMode\] = useState\("more-only"\)/);
  assert.match(ongoingPanelSource, /window\.getComputedStyle\(container\)\.columnGap/);
  assert.match(ongoingPanelSource, /const allActionsWidth = trendWidth \+ compareWidth \+ moreWidth \+ gap \* 2/);
  assert.match(ongoingPanelSource, /const trendAndMoreWidth = trendWidth \+ moreWidth \+ gap/);
  assert.match(ongoingPanelSource, /availableWidth \+ 0\.5 >= allActionsWidth[\s\S]*"all"[\s\S]*availableWidth \+ 0\.5 >= trendAndMoreWidth[\s\S]*"trend-more"[\s\S]*"more-only"/);
  assert.match(ongoingPanelSource, /resizeObserver\.observe\(container\)[\s\S]*resizeObserver\.observe\(trendButton\)[\s\S]*resizeObserver\.observe\(compareButton\)[\s\S]*resizeObserver\.observe\(moreButton\)/);
  assert.match(ongoingPanelSource, /document\.fonts\?\.ready\?\.then\(updateActionMode\)/);
  assert.match(ongoingPanelSource, /className="relative flex w-full min-w-0 flex-nowrap items-center justify-end/);
  assert.doesNotMatch(ongoingPanelSource, /minimumSingleLineWidth|shouldWrap|flex-wrap gap-y-3/);
  assert.match(ongoingPanelSource, /h-8 min-w-11 shrink-0 justify-center/);
  assert.match(ongoingPanelSource, /aria-hidden=\{showTrendButton \? undefined : true\}[\s\S]*tabIndex=\{showTrendButton \? undefined : -1\}/);
  assert.match(ongoingPanelSource, /aria-hidden=\{showCompareButton \? undefined : true\}[\s\S]*tabIndex=\{showCompareButton \? undefined : -1\}/);
  assert.match(ongoingPanelSource, /ref=\{moreButtonRef\}[\s\S]*<span className="whitespace-nowrap">更多<\/span>/);
  assert.match(ongoingPanelSource, /after:-inset-y-1\.5/);
  assert.doesNotMatch(ranksPanelSource, /function MobileRankActionLayer/);
  assert.doesNotMatch(ranksPanelSource, /absolute bottom-3 right-3\.5 flex h-11 w-max items-center justify-end gap-2 lg:hidden/);
  assert.match(ranksPanelSource, /mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1\.5/);
  assert.doesNotMatch(ranksPanelSource, /mt-3 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-2/);
  assert.doesNotMatch(ranksPanelSource, /className="(?:lg|sm):h-11 (?:lg|sm):min-h-11 (?:lg|sm):w-\[58px\] (?:lg|sm):min-w-\[58px\]"/);
  assert.doesNotMatch(searchResultsSource, /<RankTrendButton(?![\s\S]*density="inline")[\s\S]*aria-label=\{`查看\$\{item\.name\}趋势`\}/);
  assert.match(ranksPanelSource, /<RankTrendButton[\s\S]*density="inline"[\s\S]*aria-label=\{`查看\$\{item\.name\}趋势`\}/);
  assert.match(ranksPanelSource, /<CompareActionButton[\s\S]*density="inline"[\s\S]*aria-label=\{`加入\$\{item\.name\}对比`\}/);
  assert.match(ranksPanelSource, /<RankTrendButton[\s\S]*density="inline"[\s\S]*aria-label=\{`查看\$\{item\.cvName\}趋势`\}/);
  assert.doesNotMatch(ongoingPanelSource, /<RankTrendButton|<CompareActionButton/);
  assert.doesNotMatch(searchResultsSource, /<RankTrendButton|<CompareActionButton/);
  assert.doesNotMatch(ranksPanelSource, /showTrendButton/);
  assert.match(rankTrendUiSource, /data-touch="compact"/);
  assert.match(rankTrendUiSource, /trendActionVisualClassName/);
});

test("trend and compare dialogs default to 7-day absolute playback", () => {
  const trendDialogStart = rankTrendUiSource.indexOf("export function RankTrendDialog");
  assert.notEqual(trendDialogStart, -1, "RankTrendDialog should exist");
  const trendDialogSource = rankTrendUiSource.slice(trendDialogStart);
  assert.match(trendDialogSource, /const \[selectedWindow, setSelectedWindow\] = useState\("7d"\)/);
  assert.match(trendDialogSource, /const \[selectedChartMode, setSelectedChartMode\] = useState\("absolute"\)/);
  assert.match(trendDialogSource, /const \[selectedMetricKey, setSelectedMetricKey\] = useState\(initialMetricKey\)/);
  assert.match(trendDialogSource, /const isWeeklyPlaybackTrend = data\?\.kind === "weekly_playback"/);
  assert.match(trendDialogSource, /const defaultWindowKey = isCvTrend \|\| isWeeklyPlaybackTrend \? "7w" : "7d"/);
  assert.match(trendDialogSource, /每周统计·仅播放量/);
  assert.match(rankTrendUiSource, /availableLegendMetrics\.length > 1/);
  assert.match(trendDialogSource, /setSelectedWindow\(primaryHasWeeklyTrend && !primaryHasDailyTrend \? "7w" : "7d"\)/);
  assert.match(trendDialogSource, /setSelectedChartMode\("absolute"\)/);
  assert.match(trendDialogSource, /setSelectedMetricKey\(initialMetricKey\)/);

  const compareDialogStart = dramaCompareSource.indexOf("export function DramaCompareDialog");
  const compareDialogEnd = dramaCompareSource.indexOf("export function DramaCompareBasket", compareDialogStart);
  assert.notEqual(compareDialogStart, -1, "DramaCompareDialog should exist");
  assert.notEqual(compareDialogEnd, -1, "DramaCompareDialog should end before basket");
  const compareDialogSource = dramaCompareSource.slice(compareDialogStart, compareDialogEnd);
  assert.match(compareDialogSource, /const \[selectedMetric, setSelectedMetric\] = useState\("view_count"\)/);
  assert.match(compareDialogSource, /const \[selectedWindow, setSelectedWindow\] = useState\("7d"\)/);
  assert.match(compareDialogSource, /const \[selectedChartMode, setSelectedChartMode\] = useState\("absolute"\)/);
  assert.match(compareDialogSource, /setSelectedMetric\("view_count"\)/);
  assert.match(compareDialogSource, /setSelectedWindow\("7d"\)/);
  assert.match(compareDialogSource, /setSelectedChartMode\("absolute"\)/);
  assert.match(dramaCompareSource, /const COMPARE_WEEKLY_WINDOWS = \["3w", "7w", "30w"\]/);
  assert.match(compareDialogSource, /loadTrend\(item, "weekly_playback"\)/);
  assert.match(compareDialogSource, /const isWeeklyPlaybackCompare/);
  assert.match(compareDialogSource, /availableMetricOptions\.length > 1/);
});

test("metric trend dialog lazily switches to weekly playback without affecting compare", () => {
  const trendDialogStart = rankTrendUiSource.indexOf("export function RankTrendDialog");
  assert.notEqual(trendDialogStart, -1, "RankTrendDialog should exist");
  const trendDialogSource = rankTrendUiSource.slice(trendDialogStart);

  assert.match(selectSource, /SelectPrimitive\.Root/);
  assert.match(selectSource, /SelectPrimitive\.Trigger/);
  assert.match(selectSource, /SelectPrimitive\.Item/);
  assert.match(trendDialogSource, /const canSwitchTrendKind = primaryData\?\.kind === "metric"/);
  assert.match(trendDialogSource, /aria-label="趋势数据模式"/);
  assert.match(trendDialogSource, /每日数据/);
  assert.match(trendDialogSource, /每日统计·多维度/);
  assert.match(trendDialogSource, /每周数据/);
  assert.match(trendDialogSource, /每周统计·仅播放量/);
  assert.match(trendDialogSource, /const showTrendKindSelect = Boolean/);
  assert.match(trendDialogSource, /disabled=\{!primaryHasDailyTrend\}/);
  assert.match(trendDialogSource, /disabled=\{weeklyTrendOptionDisabled\}/);
  assert.match(trendDialogSource, /<TrendDataInfoPopover \/>/);
  assert.match(rankTrendUiSource, /每日数据统计榜单前50名及7日内更新剧集（资源有限会跳过31-50名的付费ID抓取），每周数据统计全部剧集/);
  assert.doesNotMatch(rankTrendUiSource, />每周采样 · 仅播放量<\/Badge>/);
  assert.match(trendDialogSource, /kind: "weekly_playback"/);
  assert.match(trendDialogSource, /if \(response\.status === 404\)/);
  assert.match(trendDialogSource, /markRankTrendWeeklyUnavailable/);
  assert.match(trendDialogSource, /mapRankTrendWindowKey\(current, "weekly_playback"\)/);
  assert.match(trendDialogSource, /dailyMetricKeyRef\.current/);
  assert.match(trendDialogSource, /getBackendVersionFromResponse\(response, weeklyData\)/);
  assert.doesNotMatch(toolViewSource, /getRankTrendModePreference|setRankTrendModePreference/);

  [homeViewSource, searchResultsSource, ongoingPanelSource, ranksPanelSource].forEach((source) => {
    assert.match(source, /<LazyRankTrendDialog[\s\S]*frontendVersion=\{frontendVersion\}[\s\S]*handleVersionResponse=\{handleVersionResponse\}/);
  });
});

test("trend and compare charts position date labels from visible chart markers", () => {
  assert.match(rankTrendUiSource, /getTrendAxisLabelMarkers/);
  assert.doesNotMatch(rankTrendUiSource, /function getTrendAxisLabelPoints/);
  assert.match(rankTrendUiSource, /chartData\.dateMarkers \|\| chartLines\[0\]\?\.markers \|\| \[\]/);
  assert.match(rankTrendUiSource, /axisLabelMarkers\.map\(\(\{ point, position \}\) =>/);
  assert.match(rankTrendUiSource, /left: `\$\{\(position\.x \/ 320\) \* 100\}%`/);
  assert.doesNotMatch(rankTrendUiSource, /axisLabelPoints\.map/);
  assert.doesNotMatch(rankTrendUiSource, /inset-x-3 bottom-2 flex justify-between/);

  const chartStart = dramaCompareSource.indexOf("function CompareTrendChart");
  const chartEnd = dramaCompareSource.indexOf("export function DramaCompareDialog", chartStart);
  assert.notEqual(chartStart, -1, "CompareTrendChart should exist");
  assert.notEqual(chartEnd, -1, "CompareTrendChart should end before dialog");
  const chartSource = dramaCompareSource.slice(chartStart, chartEnd);
  assert.match(chartSource, /chartData\?\.dateMarkers \|\| chartData\?\.lines\?\.\[0\]\?\.markers \|\| \[\]/);
  assert.match(chartSource, /axisLabelMarkers\.map\(\(\{ point, position \}\) =>/);
  assert.doesNotMatch(chartSource, /const axisPoints = chartMetrics\.find/);
  assert.doesNotMatch(dramaCompareSource, /function getCompareDateLabelPoints/);
});

test("rank trend chart does not clip positioned date labels", () => {
  const lineChartStart = rankTrendUiSource.indexOf("function RankTrendLineChart");
  const lineChartEnd = rankTrendUiSource.indexOf("function getSnapshotColumns", lineChartStart);
  assert.notEqual(lineChartStart, -1, "RankTrendLineChart should exist");
  assert.notEqual(lineChartEnd, -1, "RankTrendLineChart should end before snapshot helpers");
  const lineChartSource = rankTrendUiSource.slice(lineChartStart, lineChartEnd);

  assert.match(lineChartSource, /className="relative h-48 w-full overflow-visible rounded-md bg-card sm:h-52"/);
  assert.doesNotMatch(lineChartSource, /className="relative h-48 w-full overflow-hidden rounded-md bg-card sm:h-52"/);
  assert.match(lineChartSource, /axisLabelMarkers\.map\(\(\{ point, position \}\) =>/);
  assert.match(lineChartSource, /className="absolute -translate-x-1\/2 whitespace-nowrap"/);
});

test("seven-day chart labels show every other visible point and the final point", () => {
  const chartUtilsSource = readFileSync(new URL("./rankTrendChartUtils.js", import.meta.url), "utf8");
  assert.match(chartUtilsSource, /export function getTrendAxisLabelMarkers/);
  assert.match(chartUtilsSource, /windowKey === "7d"/);
  assert.match(chartUtilsSource, /index % 2 === 0 \|\| index === lastIndex/);
  assert.match(chartUtilsSource, /!entry\?\.point\?\.isPreWindow/);
});

test("compare palette and card checkbox keep fixed color identity", () => {
  const paletteStart = dramaCompareUtilsSource.indexOf("export const comparePalette = [");
  const paletteEnd = dramaCompareUtilsSource.indexOf("];", paletteStart);
  assert.notEqual(paletteStart, -1, "comparePalette should exist");
  assert.notEqual(paletteEnd, -1, "comparePalette should end before semicolon");
  const paletteSource = dramaCompareUtilsSource.slice(paletteStart, paletteEnd);
  assert.match(paletteSource, /"var\(--chart-1\)"/);
  assert.match(paletteSource, /"var\(--chart-2\)"/);
  assert.match(paletteSource, /"var\(--chart-3\)"/);
  assert.match(paletteSource, /"var\(--chart-4\)"/);
  assert.match(paletteSource, /"var\(--accent-rose\)"/);
  assert.match(paletteSource, /"var\(--accent-neutral\)"/);
  assert.doesNotMatch(paletteSource, /"#28559A"/);
  assert.doesNotMatch(paletteSource, /rgb\(32,54,112\)/);

  const dialogStart = dramaCompareSource.indexOf("export function DramaCompareDialog");
  const dialogEnd = dramaCompareSource.indexOf("export function DramaCompareBasket", dialogStart);
  assert.notEqual(dialogStart, -1, "DramaCompareDialog should exist");
  assert.notEqual(dialogEnd, -1, "DramaCompareDialog should end before basket");
  const dialogSource = dramaCompareSource.slice(dialogStart, dialogEnd);
  assert.match(dialogSource, /className="relative flex w-\[120px\] shrink-0/);
  assert.match(dialogSource, /className="absolute right-2 top-2 inline-flex items-center gap-1"/);
  assert.match(dialogSource, /style=\{\{ accentColor: lineColor \}\}/);
});

test("compare dialog filters metrics, avoids loading loops, and fits mobile width", () => {
  assert.match(dramaCompareUtilsSource, /import \{ formatPlainNumber \} from "@\/app\/app-utils";/);
  assert.doesNotMatch(dramaCompareSource, /axis\.ticks\.map/);

  const chartStart = dramaCompareSource.indexOf("function CompareTrendChart");
  const chartEnd = dramaCompareSource.indexOf("export function DramaCompareDialog", chartStart);
  assert.notEqual(chartStart, -1, "CompareTrendChart should exist");
  assert.notEqual(chartEnd, -1, "CompareTrendChart should end before dialog");
  const chartSource = dramaCompareSource.slice(chartStart, chartEnd);

  const dialogStart = dramaCompareSource.indexOf("export function DramaCompareDialog");
  const dialogEnd = dramaCompareSource.indexOf("export function DramaCompareBasket", dialogStart);
  assert.notEqual(dialogStart, -1, "DramaCompareDialog should exist");
  assert.notEqual(dialogEnd, -1, "DramaCompareDialog should end before basket");
  const dialogSource = dramaCompareSource.slice(dialogStart, dialogEnd);

  assert.match(dialogSource, /const handleVersionResponseRef = useRef\(handleVersionResponse\)/);
  assert.match(dialogSource, /const compareItemsKey = items\.map/);
  assert.match(dialogSource, /\}, \[open, compareItemsKey, frontendVersion, items\]\)/);
  assert.doesNotMatch(dialogSource, /\}, \[open, items, frontendVersion, handleVersionResponse\]\)/);
  assert.match(dialogSource, /const availableMetricOptions = COMPARE_METRICS\.filter/);
  assert.match(dialogSource, /availableMetricOptions\.map/);
  assert.match(dialogSource, /const isPeakSeriesCompare = trendItems\.some/);
  assert.match(dialogSource, /option\.key === "view_count"/);
  assert.match(dialogSource, /const hasSelectedMetricOption = Boolean\(selectedMetricOption\)/);
  assert.match(dialogSource, /selectedCompareItemKeys/);
  assert.match(dialogSource, /toggleCompareItemLine/);
  assert.match(dialogSource, /const coloredCompareItems = items\.map/);
  assert.match(dialogSource, /const coloredTrendItems = trendItems\.map/);
  assert.match(dialogSource, /const visibleTrendItems = coloredTrendItems\.filter/);
  assert.match(dramaCompareUtilsSource, /color: item\.compareColor \|\| comparePalette/);
  assert.match(chartSource, /filterNonZeroTrendMetrics/);
  assert.match(chartSource, /overflow-visible/);
  assert.match(dialogSource, /type="checkbox"/);
  assert.match(dialogSource, /checked=\{selectedCompareItemKeys\.has\(item\.key\)\}/);
  assert.match(dialogSource, /style=\{\{ accentColor: lineColor \}\}/);
  assert.match(dialogSource, /const itemIdText = item\.compareKind === "peak_series"/);
  assert.match(dialogSource, /item\.dramaIds/);
  assert.match(dialogSource, /items=\{visibleTrendItems\}/);
  assert.match(dialogSource, /对比趋势数据暂不可用/);
  assert.match(dialogSource, /AlertDialogDescription/);
  assert.doesNotMatch(dialogSource, /availableMetricOptions\[0\] \|\|\s*COMPARE_METRICS\[0\]/);
  assert.doesNotMatch(dialogSource, /metricOptions\.map/);
  assert.match(dialogSource, /overflow-x-hidden/);
  assert.doesNotMatch(dialogSource, /min-w-\[34rem\]/);
  assert.match(dialogSource, /className="relative flex w-\[120px\] shrink-0/);
  assert.match(dialogSource, /sm:flex-row/);
  assert.match(dialogSource, /flex-col[\s\S]*sm:flex-row/);
  assert.match(dialogSource, /line-clamp-2[\s\S]*PlatformIdIcon[\s\S]*<span className="line-clamp-2[\s\S]*text-left"\>\{itemIdText\}<\/span>/);
  assert.match(dialogSource, /MicIcon[\s\S]*<span className="line-clamp-2[\s\S]*text-left"\>\{item\.mainCvText \|\| "CV 暂无"\}<\/span>/);
  assert.match(dialogSource, /truncate font-medium text-foreground/);
  assert.match(chartSource, /left: `\$\{\(position\.x \/ 320\) \* 100\}%`/);
});

test("rank trend details can display increment values without showing pre-window rows", () => {
  const detailsStart = rankTrendUiSource.indexOf("function TrendSnapshotDetails");
  const detailsEnd = rankTrendUiSource.indexOf("export function RankTrendDeltaBadge", detailsStart);
  assert.notEqual(detailsStart, -1, "TrendSnapshotDetails should exist");
  assert.notEqual(detailsEnd, -1, "TrendSnapshotDetails should end before delta badge");
  const detailsSource = rankTrendUiSource.slice(detailsStart, detailsEnd);

  assert.match(detailsSource, /function TrendSnapshotDetails\(\{ metrics, platform, chartMode = "absolute", isWeeklyPlayback = false \}\)/);
  assert.match(detailsSource, /buildSnapshotRows\(columns, chartMode\)/);
  assert.match(rankTrendUiSource, /point\?\.isPreWindow/);
  assert.match(detailsSource, /formatTrendSnapshotDeltaValue/);
  assert.match(detailsSource, /chartMode === "increment"/);
  assert.match(rankTrendUiSource, /<TrendSnapshotDetails[\s\S]*metrics=\{activeMetrics\}[\s\S]*platform=\{platform\}[\s\S]*chartMode=\{selectedChartMode\}/);
});

test("compare action writes usage logs with ids and titles", () => {
  assert.match(toolViewSource, /function logCompareUsage/);
  assert.match(toolViewSource, /action: "compare"/);
  assert.match(toolViewSource, /dramaIds: items\.map/);
  assert.match(toolViewSource, /dramaTitles: items\.map/);
  assert.match(toolViewSource, /compareKinds: items\.map/);
  assert.match(toolViewSource, /onOpenCompare=\{openCompareDialogFromBasket\}/);
  assert.match(serverSource, /if \(action === "compare"\)/);
  assert.match(serverSource, /dramaIds/);
  assert.match(serverSource, /dramaTitles/);
  assert.match(serverSource, /compareKinds/);
});

test("peak rank compare entries stay playback-only and cannot mix with drama compare entries", () => {
  assert.match(useDramaCompareSource, /const compareKind = String\(rawItem\?\.compareKind \?\? "drama"\)\.trim\(\) \|\| "drama"/);
  assert.match(useDramaCompareSource, /normalized\.compareKind === "peak_series"/);
  assert.match(useDramaCompareSource, /current\.some\(\(item\) => item\.compareKind !== normalized\.compareKind\)/);
  assert.match(useDramaCompareSource, /巅峰榜系列只能和其他巅峰榜系列对比/);
  assert.match(useDramaCompareSource, /普通剧集不能和巅峰榜系列混合对比/);
  assert.match(ranksPanelSource, /compareKind: isMissevanPeak \? "peak_series" : "drama"/);
  assert.match(ranksPanelSource, /title: isMissevanPeak \? `系列：\$\{item\.name \|\| ""\}` : item\.name \|\| ""/);
});

test("rank trend dialog dates historical rank badges", () => {
  const dialogStart = rankTrendUiSource.indexOf("export function RankTrendDialog");
  assert.notEqual(dialogStart, -1, "RankTrendDialog should exist");
  const dialogSource = rankTrendUiSource.slice(dialogStart);

  assert.match(dialogSource, /latestRankHistoryDate/);
  assert.match(dialogSource, /rankHistoryLatestDate/);
  assert.match(dialogSource, /latestRankHistoryDate !== rankHistoryLatestDate/);
  assert.match(dialogSource, /formatTrendDate\(latestRankHistoryDate\)/);
  assert.match(dialogSource, /\{rank\.name\} #\{rank\.position\}/);
});

test("rank trend fetch does not reuse stale successful responses forever", () => {
  const fetchStart = rankTrendDataSource.indexOf("export async function fetchRankTrendData");
  assert.notEqual(fetchStart, -1, "rank trend fetch helper should exist");
  const fetchEnd = rankTrendDataSource.indexOf("export async function fetchRankTrendAvailabilityData", fetchStart);
  assert.notEqual(fetchEnd, -1, "rank trend fetch helper should end before availability helper");
  const fetchSource = rankTrendDataSource.slice(fetchStart, fetchEnd);

  assert.doesNotMatch(fetchSource, /if \(cached\?\.data\) \{\s*return cached\.data;\s*\}/);
  assert.match(fetchSource, /cache: "no-store"/);
});

test("search result trend eligibility uses historical availability lookup", () => {
  assert.match(rankTrendDataSource, /export async function fetchRankTrendAvailabilityData/);
  assert.match(rankTrendUiSource, /fetchRankTrendAvailabilityData,[\s\S]*from "@\/app\/rankTrendData"/);
  assert.match(searchResultsSource, /fetchRankTrendAvailabilityData\(\{[\s\S]*ids: trendLookupIds/);
  assert.doesNotMatch(searchResultsSource, /fetchRanksTrendLookupData\(frontendVersion\)/);
  assert.doesNotMatch(searchResultsSource, /fetchOngoingTrendLookupData\(\{ platform, frontendVersion \}\)/);
  assert.doesNotMatch(searchResultsSource, /buildSearchTrendEligibleIdSet/);
  assert.doesNotMatch(searchResultsSource, /buildOngoingTrendEligibleIdSet/);
});

test("rank trend backend reads ordinary trends from entity-scoped v2 hashes", () => {
  assert.match(serverSource, /RANK_TREND_V2_KEYS/);
  assert.match(
    serverSource,
    /const rankTrendAggregateCache = new TtlLruCache\(\{ maxEntries: CACHE_MAX_ENTRIES \}\)/
  );
  assert.match(serverSource, /readRankTrendV2Snapshot\(normalizedPlatform, ids\)/);
  assert.match(serverSource, /getCachedRankTrendAggregateSnapshot/);
  assert.match(serverSource, /buildAggregatedRankTrendResponse/);

  assert.doesNotMatch(serverSource, /getLegacyRankTrendResponse/);
  const primaryStart = serverSource.indexOf("async function getCachedRankTrendResponse");
  const primarySource = serverSource.slice(primaryStart, serverSource.indexOf("function normalizeMissevanSeasonRecord", primaryStart));
  assert.match(primarySource, /buildAggregatedRankTrendResponse/);
  assert.doesNotMatch(primarySource, /ranks:trend:peak:missevan(?!:v2)/);
  assert.match(
    primarySource,
    /await Promise\.resolve\(\);[\s\S]*rankTrendsCache\.get\(cacheKey\)\?\.loadPromise === loadPromise/,
    "ordinary aggregate trend load should yield once before comparing the loadPromise closure"
  );

  const routeStart = statsRoutesSource.indexOf('router.get("/ranks/trends"');
  assert.notEqual(routeStart, -1, "rank trend route should exist");
  const routeEnd = statsRoutesSource.indexOf('router.get("/ongoing"', routeStart);
  assert.notEqual(routeEnd, -1, "rank trend route should end before ongoing route");
  const routeSource = statsRoutesSource.slice(routeStart, routeEnd);

  assert.match(routeSource, /Cache-Control", "no-store, no-cache, must-revalidate"/);
});

test("transient rank aggregate failures are not retained in daily caches", () => {
  const aggregateStart = serverSource.indexOf(
    "async function getCachedRankTrendAggregateSnapshot"
  );
  const aggregateEnd = serverSource.indexOf(
    "function getOngoingCacheKey",
    aggregateStart
  );
  const aggregateSource = serverSource.slice(aggregateStart, aggregateEnd);
  const validationIndex = aggregateSource.indexOf(
    "isRankTrendAggregateSnapshot(snapshot, normalizedPlatform)"
  );
  const cacheWriteIndex = aggregateSource.indexOf(
    "rankTrendAggregateCache.set(cacheKey, {",
    validationIndex
  );

  assert.notEqual(validationIndex, -1, "aggregate cache should validate snapshots");
  assert.ok(
    validationIndex < cacheWriteIndex,
    "aggregate validation should happen before caching the snapshot"
  );

  const cvStart = serverSource.indexOf(
    "async function getCachedCvRankTrendResponse"
  );
  const cvEnd = serverSource.indexOf(
    "async function getCachedRankTrendResponse",
    cvStart
  );
  const cvSource = serverSource.slice(cvStart, cvEnd);
  assert.match(
    cvSource,
    /response\.status === 503[\s\S]*rankTrendsCache\.delete\(cacheKey\)/
  );
});

test("ranks and ongoing actions hide items rejected by trend availability", () => {
  assert.match(ranksPanelSource, /fetchRankTrendAvailabilityData\(\{[\s\S]*ids: trendLookupIds/);
  assert.match(ranksPanelSource, /resolveRankTrendAvailabilityIds\(\{[\s\S]*requestedIds: trendLookupIds/);
  assert.match(ranksPanelSource, /trendAvailable=\{trendAvailableIds\.has\(String\(item\.id\)\)\}/);
  assert.match(ranksPanelSource, /\}\) && \(isMissevanPeak \|\| trendAvailable\)/);
  assert.match(ongoingPanelSource, /fetchRankTrendAvailabilityData\(\{[\s\S]*ids: trendLookupIds/);
  assert.match(ongoingPanelSource, /resolveRankTrendAvailabilityIds\(\{[\s\S]*requestedIds: trendLookupIds/);
  assert.match(ongoingPanelSource, /trendAvailable=\{availableTrendIds\.has\(String\(item\.id\)\)\}/);
  assert.match(ongoingPanelSource, /Boolean\(platform && item\?\.id && trendAvailable\)/);
});

test("Manbo peak rank items reuse ordinary trend and compare actions when daily or weekly data exists", () => {
  assert.match(
    rankTrendActionsSource,
    /return platform === "manbo" && item\?\.type !== "peak";/
  );
  assert.doesNotMatch(
    rankTrendActionsSource,
    /platform === "manbo" && rankKey !== "peak"/
  );
  assert.match(
    ranksPanelSource,
    /\(selectedPlatform === "cv" \? \[\] : category\?\.ranks \|\| \[\]\)[\s\S]*\.flatMap\(\(rank\) => rank\?\.items \|\| \[\]\)[\s\S]*\.filter\(\(item\) => item\?\.type !== "peak"\)[\s\S]*\.map\(\(item\) => String\(item\?\.id \?\? ""\)\.trim\(\)\)/
  );
  assert.doesNotMatch(
    ranksPanelSource,
    /\.filter\(\(rank\) => rank\?\.key !== "peak"\)/
  );
  assert.match(
    ranksPanelSource,
    /function renderNormalActions\(\)[\s\S]*renderTrendButton[\s\S]*renderCompareButton/
  );
  assert.match(
    ranksPanelSource,
    /ids: response\?\.ok && data\?\.success[\s\S]*resolveRankTrendAvailabilityIds\(\{[\s\S]*requestedIds: trendLookupIds[\s\S]*: new Set\(\)/
  );
  assert.doesNotMatch(
    ranksPanelSource,
    /ids: new Set\(trendLookupIds\)|: new Set\(trendLookupIds\)/
  );
});

test("rank trend backend supports five-sample classification and weekly playback fallback", () => {
  assert.match(weeklyPlaybackUtilsSource, /export function countValidMetricSamples/);
  assert.match(weeklyPlaybackUtilsSource, /export function buildWeeklyPlaybackTrendResponse/);
  assert.match(weeklyPlaybackUtilsSource, /kind: "weekly_playback"/);
  assert.match(weeklyPlaybackUtilsSource, /deltaValue/);
  assert.match(weeklyPlaybackServiceSource, /WATCHCOUNT_HISTORY_KEY_SUFFIX/);
  assert.match(weeklyPlaybackServiceSource, /"HMGET"/);
  assert.doesNotMatch(weeklyPlaybackServiceSource, /"MGET"|"SCAN"/);
  assert.match(serverSource, /createWeeklyPlaybackStore/);
  assert.match(serverSource, /getCachedWeeklyPlaybackSnapshot/);
  assert.match(serverSource, /metricSampleCount < 5/);
  assert.match(statsRoutesSource, /getCachedWeeklyPlaybackSnapshot\(platform, \{ ids \}\)/);
  assert.match(rankTrendUiSource, /data\?\.kind === "weekly_playback"/);
  assert.match(rankTrendUiSource, /getSnapshotColumns\(metrics, platform, isWeeklyPlayback\)/);
  assert.match(rankTrendUiSource, /isWeeklyPlayback=\{isWeeklyPlaybackTrend\}/);
  assert.match(
    rankTrendUiSource,
    /if \(isWeeklyPlayback\) \{[\s\S]*key: "date", label: "日期"[\s\S]*key: "view_count", label: "播放量"[\s\S]*const finalMetricKey/
  );
  assert.match(dramaCompareSource, /loadTrend\(item, "weekly_playback"\)/);
  assert.match(dramaCompareSource, /formatCompareWindowLabel/);

  const weeklyResponseStart = serverSource.indexOf("async function getCachedWeeklyRankTrendResponse");
  const weeklyResponseEnd = serverSource.indexOf("function getOngoingCacheKey", weeklyResponseStart);
  assert.notEqual(weeklyResponseStart, -1, "weekly response cache function should exist");
  assert.notEqual(weeklyResponseEnd, -1, "weekly response cache function should end before ongoing cache");
  const weeklyResponseSource = serverSource.slice(weeklyResponseStart, weeklyResponseEnd);
  assert.match(weeklyResponseSource, /await Promise\.resolve\(\)/);
  assert.match(weeklyResponseSource, /pruneRankTrendCacheEntries/);
});

test("rank trend availability route reads historical aggregate samples", () => {
  assert.match(serverSource, /buildRankTrendAvailabilityResponse/);
  assert.doesNotMatch(serverSource, /getLegacyRankTrendAvailabilityResponse/);

  const routeStart = statsRoutesSource.indexOf('router.get("/ranks/trends/availability"');
  assert.notEqual(routeStart, -1, "rank trend availability route should exist");
  const routeEnd = statsRoutesSource.indexOf('router.get("/ranks/trends"', routeStart);
  assert.notEqual(routeEnd, -1, "availability route should be defined before detail trend route");
  const routeSource = statsRoutesSource.slice(routeStart, routeEnd);

  assert.match(routeSource, /getCachedRankTrendAggregateSnapshot\(platform, \{ ids \}\)/);
  assert.match(routeSource, /buildRankTrendAvailabilityResponse/);
  assert.match(routeSource, /isRankTrendAggregateSnapshot\(aggregateSnapshot, platform\)/);
  assert.match(routeSource, /Cache-Control", "no-store, no-cache, must-revalidate"/);
});

test("Upstash runtime reads use current entity-scoped formats", () => {
  assert.doesNotMatch(serverSource, /UPSTASH_DATA_READ_MODE/);
  assert.doesNotMatch(envConfigSource, /INFO_STORE_SYNC_INTERVAL_MS/);
  assert.match(serverSource, /INFO_STORE_META_POLL_INTERVAL_MS/);
  assert.match(serverSource, /"missevan:info:meta:v2"/);
  assert.match(serverSource, /createHash\("sha1"\)/);
  assert.match(serverSource, /async function readInitialRanksBatch/);
  assert.match(serverSource, /"MGET",[\s\S]*RANKS_KEY,[\s\S]*RANKS_META_KEY/);
  assert.match(serverSource, /"HMGET", key, "__meta__", \.\.\.normalizedIds/);
  assert.match(serverSource, /"HMGET", CV_RANK_TREND_V3_KEY, "__meta__"/);
  assert.doesNotMatch(serverSource, /ranks:trend:cv:v2/);
  assert.match(serverSource, /"HMGET",[\s\S]*MISSEVAN_PEAK_SERIES_TREND_V2_KEY/);
  assert.match(weeklyPlaybackServiceSource, /WATCHCOUNT_HISTORY_KEY_SUFFIX/);
  assert.match(weeklyPlaybackServiceSource, /"HMGET",[\s\S]*historyKey,[\s\S]*\.\.\.missingIds/);
  assert.match(weeklyPlaybackServiceSource, /const historyCache = new TtlLruCache/);
  assert.match(serverSource, /cacheMaxEntries: CACHE_MAX_ENTRIES/);
  assert.match(serverSource, /Buffer\.byteLength\(raw, "utf8"\) !== Number\(meta\.bytes\)/);
  assert.doesNotMatch(serverSource, /"(?:missevan|manbo):info:v1"/);
  assert.doesNotMatch(serverSource, /"ranks:trend:(?:missevan|manbo)"/);
  assert.doesNotMatch(serverSource, /"ranks:trend:cv:(?:missevan|manbo)"/);
  assert.doesNotMatch(serverSource, /"ranks:trend:peak:missevan"/);
  assert.doesNotMatch(weeklyPlaybackServiceSource, /watchcount:(?:weekly:)?index|"SCAN"|"MGET"/);

  const infoLoadStart = serverSource.indexOf("async function loadInfoStoresV2");
  const infoLoadSource = serverSource.slice(
    infoLoadStart,
    serverSource.indexOf("async function ensureInfoStoreLoaded", infoLoadStart)
  );
  assert.match(
    infoLoadSource,
    /store\.contentSha1 === metas\[index\]\.contentSha1\)[\s\S]*store\.remoteAvailable = true;/
  );
  assert.match(infoLoadSource, /store\.remoteAvailable = store\.loaded;/);
});

test("ongoing backend combines rank metrics with cached info and batched weekly playback baselines", () => {
  assert.match(serverSource, /buildMetricSnapshotsFromRankTrendAggregate/);
  assert.doesNotMatch(serverSource, /getLegacyOngoingMetricSnapshots/);

  const primaryStart = serverSource.indexOf("async function getCachedOngoingResponse");
  const primarySource = serverSource.slice(primaryStart, serverSource.indexOf("async function getCachedCvRankTrendResponse", primaryStart));
  assert.match(
    primarySource,
    /getCachedRankTrendAggregateSnapshot\(normalizedPlatform, \{[\s\S]*force: forceRefresh,[\s\S]*ids: ongoingIds,[\s\S]*\}\)/
  );
  assert.match(primarySource, /isRankTrendAggregateSnapshot\(aggregateSnapshot, normalizedPlatform\)/);
  assert.match(primarySource, /error\.status = 503/);
  assert.match(
    primarySource,
    /if \(!ongoingIds\.length\) \{[\s\S]*buildOngoingResponse\(\{[\s\S]*ongoingIds: \[\],[\s\S]*metricSnapshotsByDate: \{\},[\s\S]*return response;/
  );
  assert.match(primarySource, /buildMetricSnapshotsFromRankTrendAggregate\(aggregateSnapshot, normalizedPlatform\)/);
  assert.match(primarySource, /getCachedWeeklyPlaybackSnapshot\(normalizedPlatform, \{[\s\S]*ids: ongoingIds/);
  assert.match(primarySource, /ensureInfoStoreLoaded\(infoStore, forceRefresh\)/);
  assert.match(primarySource, /createTimesById/);
  assert.match(primarySource, /const currentMonth = getBeijingYearMonth\(now\)/);
  assert.match(primarySource, /getOngoingCacheKey\(normalizedPlatform, currentMonth, windowEndDateHint\)/);
  assert.match(primarySource, /getOngoingCacheKey\(normalizedPlatform, currentMonth, windowEndDate\)/);
  assert.match(primarySource, /getNormalRankTrendWindowEndDate/);
  assert.match(primarySource, /staticDramasById/);
  assert.match(primarySource, /currentMonth,/);
  assert.match(ongoingDataSource, /getOngoingClientCacheKey/);
  assert.match(ongoingDataSource, /getBeijingYearMonth\(now\)/);
});

test("rank-derived runtime has no dated shard reads or fixed CV baseline", () => {
  assert.doesNotMatch(serverSource, /RANKS_INDEX_KEY|CV_RANK_BASELINE_KEY/);
  assert.doesNotMatch(serverSource, /ranks:index|ranks:metrics:|ranks:list:|ranks:cv:20\d{2}-\d{2}-\d{2}/);
  assert.doesNotMatch(serverSource, /falling back to legacy/i);
  assert.doesNotMatch(ranksTrendUtilsSource, /baselineSnapshot|getCvBaselineDate|findCvRankingItem/);
  assert.doesNotMatch(architectureSource, /ranks:index|ranks:metrics:\*|ranks:list:\*/);
});

test("CV and growth ranks use separate resource readers", () => {
  const metaNormalizerStart = serverSource.indexOf("function normalizeRanksMeta(meta)");
  const metaNormalizerSource = serverSource.slice(
    metaNormalizerStart,
    serverSource.indexOf("function buildRanksResponseMeta", metaNormalizerStart)
  );
  const cvReaderStart = serverSource.indexOf("async function readCvRanksBundle");
  const growthReaderStart = serverSource.indexOf("async function readGrowthRanksBundle");
  const cvReaderSource = serverSource.slice(cvReaderStart, growthReaderStart);
  const growthReaderSource = serverSource.slice(
    growthReaderStart,
    serverSource.indexOf("export function parseRanksBatchJson", growthReaderStart)
  );
  const growthRefreshStart = serverSource.indexOf("if (decision.refreshGrowth)");
  const growthRefreshSource = serverSource.slice(
    growthRefreshStart,
    serverSource.indexOf("const response = updateCombinedRanksResponseCache()", growthRefreshStart)
  );
  assert.match(cvReaderSource, /CV_RANKS_KEY/);
  assert.doesNotMatch(cvReaderSource, /WEEKLY_GROWTH_RANKS_KEY/);
  assert.match(growthReaderSource, /WEEKLY_GROWTH_RANKS_KEY/);
  assert.doesNotMatch(growthReaderSource, /CV_RANKS_KEY/);
  assert.match(metaNormalizerSource, /meta\?\.watchcountGrowth \?\? meta\?\.growth/);
  assert.doesNotMatch(metaNormalizerSource, /normalizeRanksMetaResource\(meta\?\.cv, WEEKLY_GROWTH_RANKS_KEY/);
  assert.doesNotMatch(growthRefreshSource, /recordRanksMetaPostRefreshBackoff\("cv"/);
  assert.match(serverSource, /target === "ranks:growth"/);
});

test("server negotiates all compressible responses and skips precompressed media", () => {
  assert.match(serverSource, /import compression from "compression"/);
  assert.match(serverSource, /app\.use\(compression\(/);
  assert.match(serverSource, /threshold: 1024/);
  assert.doesNotMatch(serverSource, /type\.includes\("application\/json"\)/);
  assert.match(serverSource, /app\.use\("\/assets", express\.static[\s\S]*immutable: true[\s\S]*maxAge: "1y"/);
  assert.match(serverSource, /app\.get\("\*"[\s\S]*Cache-Control", "no-store"/);
  assert.doesNotMatch(serverSource, /type\.startsWith\("image\/"\)[\s\S]*return true/);
});

test("image proxy retries aborted image bodies and logs concise failures", () => {
  assert.match(serverSource, /const IMAGE_PROXY_TIMEOUT_MS = 8000/);
  assert.match(serverSource, /const IMAGE_PROXY_RETRIES = 2/);
  assert.match(serverSource, /IMAGE_PROXY_MAX_BYTES/);
  assert.match(serverSource, /async function fetchImageBufferWithRetry/);
  assert.match(serverSource, /function formatImageProxyError/);

  const helperStart = applicationSource.indexOf("async function fetchImageBufferWithRetry");
  assert.notEqual(helperStart, -1, "image proxy retry helper should exist");
  const helperEnd = applicationSource.indexOf("export function normalizeMissevanDramaInfo", helperStart);
  assert.notEqual(helperEnd, -1, "image proxy retry helper should end before drama normalization");
  const helperSource = applicationSource.slice(helperStart, helperEnd);

  assert.match(helperSource, /createTimeoutSignal\(IMAGE_PROXY_TIMEOUT_MS\)/);
  assert.match(helperSource, /redirect: "manual"/);
  assert.match(helperSource, /await cancelResponseBody\(response\.body\)/);
  assert.doesNotMatch(helperSource, /response\.body\?\.destroy\(\)/);
  assert.match(helperSource, /validateImageProxyUrl/);
  assert.match(helperSource, /assertImageContentLength/);
  assert.match(helperSource, /detectImageContentType\(buffer\)/);
  assert.doesNotMatch(helperSource, /isAllowedImageContentType/);
  assert.match(helperSource, /readImageBodyWithLimit/);
  assert.doesNotMatch(helperSource, /response\.arrayBuffer\(\)/);
  assert.match(helperSource, /response\.status >= 400 && response\.status < 500/);

  assert.match(applicationSource, /registerImageProxyRoutes\(app, \{[\s\S]*fetchImageBufferWithRetry[\s\S]*formatImageProxyError[\s\S]*imageProxyLimiter[\s\S]*isAllowedImageHost[\s\S]*logger/);
  const routeStart = imageProxyRoutesSource.indexOf('router.get("/image-proxy"');
  assert.notEqual(routeStart, -1, "image proxy route should exist");
  const routeSource = imageProxyRoutesSource.slice(routeStart);

  assert.match(routeSource, /fetchImageBufferWithRetry\(targetUrl\)/);
  assert.match(routeSource, /formatImageProxyError\(error\)/);
  assert.match(routeSource, /logger\.operation\("image_proxy_fetch"/);
  assert.match(routeSource, /operationId/);
  assert.match(routeSource, /targetHost: targetUrl\.hostname/);
  assert.match(routeSource, /IMAGE_TOO_LARGE/);
  assert.match(routeSource, /IMAGE_TYPE_UNSUPPORTED/);
  assert.doesNotMatch(routeSource, /console\.(?:warn|error)\(/);
});

test("server applies tiered rate limits and queues stats tasks by platform", () => {
  assert.match(serverSource, /import \{ rateLimit \} from "express-rate-limit"/);
  assert.match(serverSource, /createStatsTaskEngine/);
  assert.match(serverSource, /TASK_RATE_LIMITED/);
  assert.match(serverSource, /TASK_QUEUE_FULL/);
  assert.match(serverSource, /TASK_CLIENT_QUEUE_FULL/);
  assert.match(serverSource, /STATS_TASK_MAX_ITEMS/);
  assert.match(
    serverSource,
    /getFiniteNumberEnv\("STATS_TASK_MAX_ITEMS",\s*1000\)/
  );
  assert.match(serverSource, /queuePosition/);
  assert.match(serverSource, /statsTaskEngine\.enqueue\(task\)/);
  assert.match(serverSource, /statsTaskEngine\.cancel\(req\.params\.taskId\)/);
  assert.match(serverSource, /statsTaskEngine\.restore\(\)/);
  assert.match(applicationSource, /from "\.\/stats\/taskRequestService\.js"/);
  assert.match(applicationSource, /const \{[\s\S]*createStatsTaskFromRequest,[\s\S]*getStatsTaskSnapshotOr404,[\s\S]*\} = createStatsTaskRequestService\(/);
  assert.match(taskRequestServiceSource, /export function createStatsTaskRequestService/);
  assert.match(taskRequestServiceSource, /TASK_ITEM_LIMIT_EXCEEDED/);
  assert.match(taskRequestServiceSource, /TASK_CLIENT_QUEUE_FULL/);
  assert.match(statsRoutesSource, /router\.get\("\/admin\/task-metrics"/);
  assert.match(statsRoutesSource, /router\.post\("\/stat-tasks", statsTaskCreationLimiter/);
  assert.match(statsRoutesSource, /router\.post\("\/manbo\/stat-tasks", statsTaskCreationLimiter/);
});

test("all stats task routes wait for asynchronous task recovery", () => {
  assert.match(serverSource, /void statsTaskEngine\.restore\(\)\.catch/);
  [
    'router.post("/stat-tasks"',
    'router.get("/stat-tasks/:taskId"',
    'router.post("/stat-tasks/:taskId/cancel"',
    'router.post("/manbo/stat-tasks"',
    'router.get("/manbo/stat-tasks/:taskId"',
    'router.post("/manbo/stat-tasks/:taskId/cancel"',
  ].forEach((route, index, routes) => {
    const start = statsRoutesSource.indexOf(route);
    const end = index + 1 < routes.length
      ? statsRoutesSource.indexOf(routes[index + 1], start)
      : statsRoutesSource.length;
    assert.notEqual(start, -1, `${route} should exist`);
    assert.match(
      statsRoutesSource.slice(start, end),
      /await statsTaskEngine\.whenReady\(\)/,
      `${route} should wait for recovery`
    );
  });
  assert.match(taskEngineSource, /whenReady\(\)/);
  assert.match(taskStateSource, /ALLOWED_TRANSITIONS/);
  assert.doesNotMatch(serverSource, /manboStatsTaskStore/);
});

test("home loads the trend dialog only after it is opened", () => {
  assert.match(homeViewSource, /import \{ LazyRankTrendDialog \} from "@\/app\/LazyRankTrendDialog"/);
  assert.match(homeViewSource, /trendDialog\.open \? \([\s\S]*<LazyRankTrendDialog/);
  assert.match(lazyRankTrendDialogSource, /lazy\(\(\) => import\("@\/app\/RankTrendDialog"\)\)/);
  assert.doesNotMatch(homeViewSource, /from "@\/app\/rankTrendUi"/);
});

test("desktop package includes extracted backend modules", () => {
  assert.match(packageSource, /"server\/\*\*\/\*"/);
});

test("lazy trend dialog handles chunk failures with a retry action", () => {
  assert.match(lazyRankTrendDialogSource, /class TrendDialogErrorBoundary extends Component/);
  assert.match(lazyRankTrendDialogSource, /getDerivedStateFromError/);
  assert.match(lazyRankTrendDialogSource, /window\.location\.reload\(\)/);
  assert.match(lazyRankTrendDialogSource, /<Suspense/);
});

test("Missevan request-slot waiting follows task cancellation", () => {
  assert.match(serverSource, /async function waitForMissevanRequestSlot\(signal\)/);
  assert.match(serverSource, /await sleep\(waitMs, signal\)/);
  assert.match(
    serverSource,
    /beforeAttempt: \(\) => waitForMissevanRequestSlot\(options\.signal\)/
  );
  assert.match(serverSource, /status: "cancelled"/);
  assert.match(serverSource, /runWithOperationTrace\("danmaku_summary"/);
  assert.match(serverSource, /cancelled: true/);
  assert.match(serverSource, /finalizeActiveOperation\(entry\)/);
  assert.match(serverSource, /result\.cancelled \|\| task\.cancelled \|\| task\.abortSignal\?\.aborted/);
  assert.match(serverSource, /get timedOut\(\)/);
  assert.match(serverSource, /error\.requestTimedOut = true/);
});

test("resource protection environment keys are loaded from local env files", () => {
  [
    "CACHE_MAX_ENTRIES",
    "MISSEVAN_DANMAKU_CACHE_MAX_ENTRIES",
    "STATS_TASK_MAX_ITEMS",
    "MISSEVAN_STATS_MAX_CONCURRENCY",
    "MANBO_STATS_MAX_CONCURRENCY",
    "MANBO_DANMAKU_GLOBAL_CONCURRENCY",
    "STATS_TASK_QUEUE_MAX",
    "STATS_TASK_CLIENT_QUEUE_MAX",
    "IMAGE_PROXY_MAX_BYTES",
  ].forEach((key) => assert.match(envConfigSource, new RegExp(`"${key}"`)));
});

test("stats task errors parse backend JSON messages before throwing", () => {
  const postJsonStart = toolViewSource.indexOf("async function postJson");
  const postJsonEnd = toolViewSource.indexOf("async function getJson", postJsonStart);
  const postJsonSource = toolViewSource.slice(postJsonStart, postJsonEnd);

  assert.match(postJsonSource, /await readJsonResponse\(response\)/);
  assert.match(postJsonSource, /data\?\.message \|\| data\?\.error/);
  assert.match(toolViewSource, /queuePosition/);
  assert.match(toolViewSource, /function getStatsRequestErrorMessage/);
  assert.match(toolViewSource, /toast\.error\(getStatsRequestErrorMessage\(error\)\)/);
});

test("rank cards and metric trends handle skipped paid ID capture explicitly", () => {
  assert.match(rankMetricUtilsSource, /String\(value \?\? ""\)\.trim\(\) === SKIPPED_DANMAKU_METRIC_VALUE/);
  assert.match(ranksPanelSource, /item\.danmaku_uid_count_skipped \|\| isSkippedDanmakuMetricValue\(item\.danmaku_uid_count\)/);
  assert.match(ranksTrendUtilsSource, /currentCaptureSkipped[\s\S]*?toValue = currentCaptureSkipped \? null : normalizeFiniteNumber\(latestMetricValue\)/);
  assert.match(
    rankTrendUiSource,
    /每日数据统计榜单前50名及7日内更新剧集（资源有限会跳过31-50名的付费ID抓取），每周数据统计全部剧集/
  );
  assert.match(rankTrendUiSource, /return value == null \? "暂无数据" : formatTrendValue\(value\)/);
});

test("ongoing CV filtering keeps desktop and mobile controls responsive without refetching", () => {
  assert.match(ongoingPanelSource, /buildOngoingCvOptions\(currentOngoingItems\)/);
  assert.match(ongoingPanelSource, /filterOngoingItemsByCvNames\(sortedItems, selectedCvNames\)/);
  assert.match(ongoingPanelSource, /ongoingCvSelectionStore/);
  assert.match(ongoingPanelSource, /<SheetTrigger asChild>[\s\S]*<OngoingCvFilterTrigger/);
  assert.match(ongoingPanelSource, /<PopoverTrigger asChild>[\s\S]*<OngoingCvFilterTrigger/);
  assert.match(ongoingPanelSource, /side="bottom"/);
  assert.match(ongoingPanelSource, /className="flex shrink-0 items-center gap-1 sm:hidden"[\s\S]*<Sheet/);
  assert.match(ongoingPanelSource, /<Popover[\s\S]*<OngoingCvFilterTrigger[\s\S]*<Tabs value=\{selectedPlatform\}/);
  assert.match(ongoingPanelSource, /rank=\{originalRanksById\.get\(String\(item\.id\)\) \|\| 1\}/);
  assert.match(ongoingPanelSource, /<SlidersHorizontalIcon aria-hidden="true" className="size-3\.5 shrink-0"/);
  assert.match(ongoingPanelSource, /ongoingActionButtonClassName\} border-\[color-mix\(in_oklch,var\(--primary\)_24%,transparent\)\] bg-primary text-primary-foreground/);
  assert.match(ongoingPanelSource, /rounded-\[calc\(var\(--radius\)-0\.12rem\)\]/);
  assert.match(ongoingPanelSource, /gap-x-2 gap-y-0/);
  assert.match(ongoingPanelSource, /h-auto min-h-11 max-w-full shrink whitespace-normal border-0! bg-transparent! px-0 py-1/);
  assert.match(ongoingPanelSource, /h-auto min-h-9 min-w-0 max-w-full items-center justify-center rounded-full border px-3 py-1\.5/);
  assert.match(ongoingPanelSource, /collisionPadding=\{8\}[\s\S]*max-h-\[var\(--radix-popover-content-available-height\)\]/);
  assert.match(ongoingPanelSource, /onOpenAutoFocus=\{\(event\) => \{[\s\S]*desktopCvFilterSearchRef\.current\?\.focus\(\)/);
  assert.match(sheetSource, /side = "right"/);
  assert.match(sheetSource, /side === "bottom"/);
});

test("ongoing share keeps the current filtered order in a local, accessible PNG preview", () => {
  assert.match(ongoingPanelSource, /import \{ buildOngoingShareTable, createOngoingSharePng \} from "@\/app\/ongoingShare"/);
  assert.match(ongoingPanelSource, /<Share2Icon aria-hidden="true" className="size-4" \/>/);
  assert.match(ongoingPanelSource, /aria-label=\{`分享\$\{platformLabels\[selectedPlatform\]\}连载列表为 PNG`\}/);
  assert.match(ongoingPanelSource, /disabled=\{!filteredItems\.length \|\| shareStatus === "loading"\}/);
  assert.match(ongoingPanelSource, /items: snapshotShareItems\(filteredItems, selectedPlatform\)/);
  assert.match(ongoingPanelSource, /selectedCvNames: Array\.from\(selectedCvNames\)/);
  assert.match(ongoingPanelSource, /metric: selectedMetric/);
  assert.match(ongoingPanelSource, /URL\.revokeObjectURL/);
  assert.match(ongoingPanelSource, /download = shareFileName/);
  assert.match(ongoingPanelSource, /window\.open\(sharePreviewUrl, "_blank"/);
  assert.match(ongoingPanelSource, /<OngoingSharePreviewDialog/);
  assert.match(shareImagePreviewSource, /overflow-auto overscroll-contain rounded-lg/);
  assert.match(shareImagePreviewSource, /aria-label=\{fitWidth \? "按原图尺寸查看" : "适应屏幕宽度"\}/);
  assert.match(shareImagePreviewSource, /sm:hidden/);
  assert.match(shareImagePreviewSource, /fitWidth \? "w-full max-w-full" : "w-auto max-w-none"/);
  assert.match(shareImagePreviewSource, /sm:w-auto sm:max-w-full/);
  assert.match(shareImagePreviewSource, /naturalWidth/);
  assert.match(shareImagePreviewSource, /w-auto max-w-none/);
  assert.match(shareImagePreviewSource, /max-w-\[calc\(100vw-2rem\)\]/);
  assert.match(shareImagePreviewSource, /min-w-0 max-w-\[calc\(100vw-2rem\)\]/);
  assert.match(shareImagePreviewSource, /min-h-0 min-w-0 overflow-auto/);
  assert.match(shareImagePreviewSource, /width: `\$\{naturalWidth \+ 68\}px`/);
  assert.match(shareImagePreviewSource, /setFitWidth\(true\)[\s\S]*\[open, previewUrl\]/);
  assert.match(shareImagePreviewSource, /style=\{dialogStyle\}/);
  assert.match(shareImagePreviewSource, /onError=\{\(\) => setImageLoadFailed\(true\)\}/);
  assert.match(ongoingPanelSource, /max-\[420px\]:sr-only min-\[421px\]:not-sr-only/);
  assert.match(ongoingPanelSource, /aria-label=\{selectedCount \? `CV筛选，已选 \$\{selectedCount\} 位` : "CV筛选"\}/);
  assert.match(ongoingShareSource, /const SHARE_WIDTH = 1280/);
  assert.match(ongoingShareSource, /const SHARE_MARGIN = 0/);
  assert.match(ongoingShareSource, /const FOOTER_RIGHT_INSET = 56/);
  assert.match(ongoingShareSource, /const MAX_SHARE_HEIGHT = 16000/);
  assert.match(ongoingShareSource, /item\?\.windows\?\.\["7d"\]\?\.metrics\?\.\[key\]/);
  assert.match(ongoingShareSource, /formatMetricCell\(key, item\?\.metrics\?\.\[key\], item\?\.windows\?\.\["7d"\]\?\.metrics\?\.\[key\]\)/);
  assert.match(ongoingShareSource, /\{ key: "title", label: "标题" \}/);
  assert.match(ongoingShareSource, /title: `\$\{platformName\}一周内更新剧集（按\$\{metricName\}7日增量排序）`/);
  assert.match(ongoingShareSource, /cvFilterText: normalizedCvNames\.length \? `筛选CV：\$\{normalizedCvNames\.join\("、"\)\}` : ""/);
  assert.match(ongoingShareSource, /const subtitleLines = table\.cvFilterText/);
  assert.match(ongoingShareSource, /const titleHeight = Math\.max\(76, titleBlockHeight \+ 24\)/);
  assert.doesNotMatch(ongoingShareSource, /subLabel: "（7日增量）"/);
  assert.match(ongoingShareSource, /export function wrapOngoingShareMetricCell/);
  assert.match(ongoingShareSource, /export function getOngoingShareColumnWidths/);
  assert.match(ongoingShareSource, /export function measureOngoingShareSingleLineRows/);
  assert.match(ongoingShareSource, /column\.label, widths\[index\] - CELL_PADDING_X \* 2, HEADER_FONT/);
  assert.match(ongoingShareSource, /const DELTA_TEXT_COLOR = "#007b65"/);
  assert.match(ongoingShareSource, /export function drawOngoingShareMetricCell/);
  assert.match(ongoingShareSource, /let isDrawingDelta = false;[\s\S]*?if \(line\.includes\("）"\)\)\s*\{\s*isDrawingDelta = false/);
  assert.match(ongoingShareSource, /500 18px[\s\S]*400 17px[\s\S]*400 16px/);
  assert.match(ongoingShareSource, /const SITE_ADDRESS = "https:\/\/mmtoolkit\.app"/);
  assert.match(ongoingShareSource, /const siteText = SITE_ADDRESS/);
  assert.match(ongoingShareSource, /当前列表过长，无法完整生成单张 PNG/);
  assert.match(ongoingShareSource, /await loadLogo\(\)/);
  assert.match(ongoingShareSource, /export function getAdaptiveShareColumnWidths/);
  assert.match(ongoingShareSource, /canvas\.width = tableWidth/);
  assert.match(ongoingShareSource, /drawShareBodyWatermark\(context, bodyTop, rowY - bodyTop, tableWidth\)/);
  assert.match(ongoingShareSource, /drawShareFooter\(context, logo, \{ top: footerY, width: tableWidth \}\)/);
});

test("rank shares keep independent desktop and active mobile actions with reusable preview lifecycle", () => {
  assert.match(ranksPanelSource, /import \{ buildRanksShareTable, createRanksSharePng \} from "@\/app\/ranksShare"/);
  assert.match(ranksPanelSource, /<Share2Icon aria-hidden="true" className="size-4" \/>/);
  assert.match(ranksPanelSource, /aria-label=\{`分享\$\{rank\?\.name \|\| "榜单"\}为 PNG`\}/);
  assert.match(ranksPanelSource, /disabled=\{!rank\?\.items\?\.length \|\| !onShare\}/);
  assert.match(ranksPanelSource, /onShare=\{handleShareRank\}/);
  assert.match(ranksPanelSource, /categoryKey: category\?\.key \|\| selectedCategory/);
  assert.match(ranksPanelSource, /items: \(Array\.isArray\(rank\?\.items\) \? rank\.items : \[\]\)\.map/);
  assert.match(ranksPanelSource, /URL\.revokeObjectURL/);
  assert.match(ranksPanelSource, /window\.open\(sharePreviewUrl, "_blank"/);
  assert.match(ranksPanelSource, /onRetry=\{\(\) => generateShareImage\(shareRequestRef\.current, true\)\}/);
  assert.match(ranksPanelSource, /<ShareImagePreviewDialog/);
  assert.match(ranksShareSource, /metadata: getRankShareMetadata/);
  assert.match(ranksShareSource, /inlineText: `更新日期：/);
  assert.match(ranksShareSource, /inlineText: `统计区间：/);
  assert.match(ranksShareSource, /statusText: "\*此榜单非官方"/);
  assert.match(ranksShareSource, /function layoutRankTitle\(/);
  assert.match(ranksShareSource, /const STATUS_FONT = .*12px/);
  assert.doesNotMatch(ranksShareSource, /const statusWidth =/);
  assert.match(ranksShareSource, /context\.textBaseline = "bottom";[\s\S]*context\.fillText\(segment\.text/);
  assert.match(ranksShareSource, /context\.textAlign = "right";[\s\S]*context\.textBaseline = "bottom"/);
  assert.match(ranksShareSource, /maxWidth: 560/);
  assert.match(ranksShareSource, /isNumericRankDelta\(table\.rows\[rowIndex\]/);
  assert.match(ongoingShareSource, /const DELTA_TEXT_COLOR = "#007b65"/);
  assert.match(ongoingShareSource, /delta: "#007b65"/);
  assert.match(ranksShareSource, /canvas\.width = tableWidth/);
  assert.match(ranksShareSource, /drawShareBodyWatermark\(context, bodyTop, rowY - bodyTop, tableWidth\)/);
  assert.match(ranksShareSource, /drawShareFooter\(context, logo, \{ top: tableHeight, width: tableWidth \}\)/);
});

test("statistics history replay keeps responsive actions and refreshes works before replay", () => {
  assert.match(statsHistoryListSource, /inline-block whitespace-nowrap">\{entry\.createdAtLabel\}[\s\S]*inline-block whitespace-nowrap">\{getHistoryPlatformLabel\(entry\)\}[\s\S]*inline-block whitespace-nowrap">\{getHistoryTaskLabel\(entry\)\}/);
  assert.match(statsHistoryListSource, /RotateCwIcon/);
  assert.match(statsHistoryListSource, /h-8 min-w-11[\s\S]*sm:text-xs/);
  assert.match(statsHistoryListSource, /旧记录未保存刷新参数，无法刷新/);
  assert.match(outputPanelSource, /historyActionsDisabled \|\| isRunning/);
  assert.match(homeViewSource, /<StatsHistoryList[\s\S]*constrainHeight/);
  assert.match(statsHistoryListSource, /max-h-\[30vh\] overflow-y-auto overscroll-contain/);
  assert.match(indexCssSource, /\.home-editorial-history\s*\{[\s\S]*margin-bottom: clamp\(-3rem, -3\.333vw, -1\.5rem\)/);
  assert.match(toolViewSource, /const detailsOptions = \{ forceRefresh: true, allowPaidIdFallback, allowHistoricalEpisodes, allowHistoricalRevenue \};[\s\S]*fetchDramasByIds\(platform, dramaIds, preparationAbortController\.signal, detailsOptions\)/);
  assert.match(toolViewSource, /if \(options\.forceRefresh === true\) \{[\s\S]*payload\.force_refresh = true;/);
  assert.match(missevanRoutesSource, /const forceRefresh = req\.body\?\.force_refresh === true;[\s\S]*fetchDramaInfo\(id, soundId > 0 \? soundId : null, \{[\s\S]*forceRefresh,/);
  assert.match(manboRoutesSource, /const forceRefresh = req\.body\?\.force_refresh === true;[\s\S]*dramaService\.getManboDrama\(id, \{ forceRefresh \}\)/);
  const missevanDetailSource = serverSource.slice(
    serverSource.indexOf("async function fetchDramaInfo"),
    serverSource.indexOf("async function fetchRewardSummary")
  );
  const manboDetailSource = serverSource.slice(
    serverSource.indexOf("async function fetchManboDramaDetail"),
    serverSource.indexOf("async function fetchManboDramaPayload")
  );
  assert.doesNotMatch(missevanDetailSource, /getCachedValue|setCachedValue/);
  assert.doesNotMatch(manboDetailSource, /getCachedValue|setCachedValue/);
  assert.match(toolViewSource, /replayPreparationAbortControllerRef\.current\?\.abort/);
  assert.match(toolViewSource, /isAnyBackgroundTaskRunning\(\)/);
  assert.match(toolViewSource, /buildPlayCountDramasFromDramas\(playCountDramas\)/);
});


test("history refresh includes new paid episodes only for whole-paid statistics on both platforms", async () => {
  const buildStart = toolViewSource.indexOf("function buildSelectedEpisodesReplay(");
  const buildEnd = toolViewSource.indexOf("\n  function appendRefreshSource(", buildStart);
  const buildReplay = runInNewContext("(" + toolViewSource.slice(buildStart, buildEnd).trim() + ")", { normalizeStatsHistoryReplay });
  const refreshStart = toolViewSource.indexOf("async function replayHistoryEntry(");
  const refreshEnd = toolViewSource.indexOf("\n  const missevanResultCount", refreshStart);
  const refreshSource = toolViewSource.slice(refreshStart, refreshEnd).trim();
  for (const platform of ["missevan", "manbo"]) {
    const paid = { sound_id: "13821053", name: "第6集", ...(platform === "manbo" ? { pay_type: 1 } : { need_pay: 1 }) };
    const member = { sound_id: "13824944", name: "第7集", vip_free: 1 };
    const added = { ...paid, sound_id: "new", name: "新增付费集" };
    const drama = { drama: { id: "96914", name: "示例作品" }, episodes: { episode: [paid, member, { sound_id: "free", name: "免费集" }] } };
    const freshDrama = { ...drama, episodes: { episode: [...drama.episodes.episode, added] } };
    for (const selection of ["whole-paid", "partial", "with-free", "legacy-whole-paid"]) {
      const originalEpisodes = (selection === "partial" ? [paid] : selection === "with-free" ? drama.episodes.episode : [paid, member])
        .map((episode) => ({ drama_id: "96914", sound_id: episode.sound_id }));
      const source = resolveIdStatisticsSource({ platform, dramas: [drama], selectedEpisodes: originalEpisodes, source: "custom" });
      const replay = selection === "legacy-whole-paid"
        ? { version: 1, operation: "id", source, dramas: [{ dramaId: "96914", episodeIds: ["13821053", "13824944"] }] }
        : buildReplay("id", originalEpisodes, source);
      const calls = [];
      const context = {
        AbortController, normalizeStatsHistoryReplay, isPaidEpisode, isMemberEpisode, isEpisodePaymentUnknown,
        replayPreparingRef: { current: new Set() }, setReplayPreparingEntryIds: () => {}, isAnyBackgroundTaskRunning: () => false,
        replayPreparationAbortControllerRef: { current: null }, replayCardsAbortControllerRef: { current: null }, replaySearchGenerationRef: { current: 0 },
        updatePlatformState: () => {}, openSearchPlatform: () => {}, updateReplaySearch: () => {},
        appConfigRef: { current: {} }, buildVersionedUrl: (url) => url,
        fetch: async () => ({ ok: true }), parseVersionedJsonResponse: async () => ({ success: true, results: [{ id: "96914" }] }),
        fetchDramasByIds: async (requestedPlatform, ids, signal, options) => {
          assert.equal(requestedPlatform, platform);
          assert.deepEqual(Array.from(ids), ["96914"]);
          assert.equal(options.forceRefresh, true);
          return [{ success: true, drama: freshDrama }];
        },
        startIdStatisticsForEpisodes: async (episodes, message, options) => { calls.push({ episodes, options }); },
        isAbortError: () => false, getStatsRequestErrorMessage: (error) => error.message,
        console: { error: (message, error) => assert.fail(`${message}: ${error.message}`) },
        toast: { warning: (message) => assert.fail(message), error: (message) => assert.fail(message) },
      };
      const refresh = runInNewContext("(" + refreshSource + ")", context);
      await refresh({ id: "history-entry", platform, replay });
      assert.equal(calls.length, 1, `${platform}: ${selection}`);
      const expectedIds = selection === "partial" ? ["13821053"] : selection === "with-free" ? ["13821053", "13824944", "free"] : ["13821053", "13824944", "new"];
      assert.deepEqual(Array.from(calls[0].episodes, (episode) => episode.sound_id), expectedIds, `${platform}: ${selection}`);
      assert.equal(calls[0].options.isHistoryRefresh, true);
      assert.equal(calls[0].options.replay.operation, selection === "partial" || selection === "with-free" ? "id" : "paid_id");
      assert.equal(calls[0].options.source, source);
    }
  }
});

test("desktop paid-ID action excludes selected free episodes and other dramas on both platforms", async () => {
  const start = desktopStatisticsSource.indexOf("async function startPaidIdStatistics(");
  const end = desktopStatisticsSource.indexOf("\n  function cancelStatistics", start);
  const actionSource = desktopStatisticsSource.slice(start, end).trim();
  for (const platform of ["missevan", "manbo"]) {
    for (const selection of ["free-only", "all"]) {
      const episodes = [
        { sound_id: "free", name: "免费", selected: true },
        { sound_id: "paid", name: "付费", selected: selection === "all", ...(platform === "manbo" ? { pay_type: 1 } : { need_pay: 1 }), duration: 123 },
        { sound_id: "member", name: "会员", vip_free: 1, selected: selection === "all" },
      ];
      const dramas = [{ drama: { id: "42", name: "目标作品" }, episodes: { episode: episodes } },
        { drama: { id: "99", name: "其他作品" }, episodes: { episode: [{ sound_id: "other", price: 10, selected: true }] } }];
      const calls = [];
      const action = runInNewContext("(" + actionSource + ")", {
        activePlatform: platform, isPaidEpisode, isMemberEpisode, isEpisodePaymentUnknown,
        addDramas: async (ids, options) => {
          selectDramaEpisodesByMode(dramas, ids, { mode: options.selectMode, checked: true,
            isSelectableEpisode: (episode) => isPaidEpisode(platform, episode) || isMemberEpisode(platform, episode) });
          return { dramas, importedIds: ["42"] };
        },
        runStats: (...args) => calls.push(args),
        toast: { warning: () => assert.fail("eligible episodes should create a task") },
      });
      await action("42", { source: "paid-button" });
      assert.equal(calls.length, 1);
      assert.equal(calls[0][0], platform);
      assert.equal(calls[0][1], "id");
      assert.deepEqual(Array.from(calls[0][2].episodes, (episode) => episode.sound_id), ["paid", "member"]);
      assert.equal(calls[0][2].episodes[0].drama_title, "目标作品");
      assert.equal(calls[0][2].episodes[0].duration, 123);
      assert.equal(calls[0][2].source, "paid-button");
      assert.equal(episodes[0].selected, true);
    }
    let warning = "";
    let started = false;
    const action = runInNewContext("(" + actionSource + ")", {
      activePlatform: platform, isPaidEpisode, isMemberEpisode, isEpisodePaymentUnknown,
      addDramas: async () => ({ importedIds: ["42"], dramas: [{ drama: { id: "42" }, episodes: { episode: [{ sound_id: "free", selected: true }] } }] }),
      runStats: () => { started = true; }, toast: { warning: (message) => { warning = message; } },
    });
    await action("42");
    assert.equal(started, false);
    assert.equal(warning, "没有可统计的付费分集。");
  }
  const warnings = [];
  const action = runInNewContext("(" + actionSource + ")", {
    activePlatform: "missevan", isPaidEpisode, isMemberEpisode, isEpisodePaymentUnknown,
    addDramas: async () => ({ importedIds: ["42"], dramas: [{
      drama: { id: "42" },
      episodes: { episode: [{ sound_id: "paid", need_pay: 1 }, { sound_id: "unknown", payment_status_unknown: true }] },
    }] }),
    runStats: () => assert.fail("mixed payment status must not start a whole-work statistics task"),
    toast: { warning: (message) => warnings.push(message) },
  });
  await action("42");
  assert.deepEqual(warnings, ["付费状态暂不可用"]);
});
