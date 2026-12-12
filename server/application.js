import fs from "fs/promises";
import { createRevenueDisplayLogRecorder, shouldDeferRevenueLog } from "./stats/revenueDisplayLog.js";
import { createHash, randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import compression from "compression";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { createRequire } from "module";
import { Resend } from "resend";
import path from "path";
import { fileURLToPath } from "url";
import { Agent as UndiciAgent } from "undici";
import {
  extractSearchSortKey,
  getDramaSearchAliases,
  isCompleteSearchTermPrefix,
  isSearchKeywordLongEnough,
  parseMissevanInputToken,
  normalizeSearchText,
  stripSearchSeasonSuffix,
} from "../shared/searchUtils.js";
import {
  buildCombinedPinyinSearchUnits,
  buildCombinedPinyinSearchTokens,
  buildPinyinFullSearchTokens,
  buildPinyinSearchTokens,
  buildPinyinSearchUnits,
} from "../shared/pinyinSearchUtils.js";
import {
  buildCvCatalog,
  buildCvProfileRanks,
  buildCvProfileResponse,
  collectCvWorks,
  getCvCatalogTrendKey,
  normalizeCvKey,
  normalizeCvPlatformId,
  parseCvIdMapSnapshot,
  parseManboInfoSnapshotPreservingCvIds,
  resolveCvCatalogEntry,
  searchCvCatalog,
} from "../shared/cvProfileUtils.js";
import { attachCvSeries, groupCvSeries } from "../shared/cvSeriesUtils.js";
import { createCvSeriesStore } from "./services/cvSeriesStore.js";
import { canonicalizeCompatibleSearchText } from "../shared/searchCompatibility.js";
import { createUpstashRestClient } from "../shared/upstashRestClient.js";
import { loadLocalEnv } from "../envConfig.js";
import { isMemberEpisode, isMissevanLikelyDanmakuOverflow } from "../shared/episodeRules.js";
import {
  buildOngoingResponse,
  getBeijingYearMonth,
  normalizeOngoingIdList,
} from "../shared/ongoingUtils.js";
export { getBeijingYearMonth } from "../shared/ongoingUtils.js";
import {
  computeMissevanRevenueMetrics,
  normalizeMissevanPayType,
  resolveMissevanRevenueType,
} from "../shared/missevanRevenueUtils.js";
import { aggregateRevenueFinancials } from "../shared/revenueSummaryUtils.js";
import { filterItemsByRank, isSkippedDanmakuMetricValue, sortRankTiesByPlayback } from "../shared/rankMetricUtils.js";
import {
  buildAggregatedRankTrendResponse,
  buildCvTrendResponse,
  buildCvTrendWeeklyDelta,
  findCvTrendRecord,
  buildMetricSnapshotsFromRankTrendAggregate,
  buildPeakSeriesTrendResponse,
  buildRankTrendAvailabilityResponse,
  getPeakSeriesDailyViewDelta,
  isRankTrendAggregateSnapshot,
  matchesCvTrendPublication,
  normalizeRankTrendDates,
  resolveRankTrendWindowEndDate,
} from "../shared/ranksTrendUtils.js";
import {
  buildWeeklyPlaybackTrendResponse,
  countValidMetricSamples,
} from "../shared/weeklyPlaybackUtils.js";
import { normalizeVersion } from "../shared/versionUtils.js";
import {
  ImageProxyPolicyError,
  assertImageContentLength,
  cancelResponseBody,
  detectImageContentType,
  readImageBodyWithLimit,
  validateImageProxyUrl,
} from "../shared/imageProxyPolicy.js";
import { createEpisodeDanmakuCache } from "./services/episodeDanmakuCache.js";
import { TtlLruCache } from "../shared/ttlLruCache.js";
import {
  createStatsTaskEngine,
  normalizeStatsTaskPersistenceDebounceMs,
} from "./stats/taskEngine.js";
import {
  createStatsTaskRequestService,
  getStatsTaskItemCounts as getStatsTaskItemCountsFromRequestService,
  isStatsTaskItemLimitExceeded as isStatsTaskItemLimitExceededFromRequestService,
  normalizeTaskDramaIds,
  normalizeTaskEpisodes,
} from "./stats/taskRequestService.js";
import {
  createStatsTaskExecutor,
  getManboRevenueType,
} from "./stats/taskExecution.js";
import {
  createJsonTaskStoreAdapter,
  createStatsTaskStore,
  createUpstashTaskStoreAdapter,
} from "./stats/taskStore.js";
import { createMissevanClient } from "./clients/missevanClient.js";
import { createManboClient } from "./clients/manboClient.js";
import { createSharedRequestRegistry } from "./clients/sharedRequest.js";
import {
  createRequestConcurrencyGate,
  normalizeRequestConcurrency,
} from "./clients/requestConcurrency.js";
import { fetchRequiredManboDanmakuPages } from "./clients/manboDanmakuPages.js";
import { createDramaService } from "./services/dramaService.js";
import { createWeeklyPlaybackStore } from "./services/weeklyPlaybackService.js";
import { searchLibraryWithFallback } from "./services/searchService.js";
import { createSearchSuggestionService } from "./services/searchSuggestionService.js";
import {
  createRenderKeepAliveService,
  resolveRenderKeepAliveConfig,
  resolveRenderKeepAliveState,
} from "./services/renderKeepAliveService.js";
import { registerSearchSuggestionRoutes } from "./routes/searchSuggestionRoutes.js";
import {
  createRequestSecurityMiddleware,
  createSensitiveProbePathMiddleware,
} from "./httpSecurity.js";
import {
  createCategoryFileSink,
  createLogger,
  createRequestLoggerMiddleware,
  runWithLogContext,
} from "./logger.js";
import { registerSystemRoutes } from "./routes/systemRoutes.js";
import { registerStatsRoutes } from "./routes/statsRoutes.js";
import { registerMissevanRoutes } from "./routes/missevanRoutes.js";
import { registerManboRoutes } from "./routes/manboRoutes.js";
import { registerImageProxyRoutes } from "./routes/imageProxyRoutes.js";
import { registerNewDramaRoutes } from "./routes/newDramaRoutes.js";
import { registerFeedbackRoutes } from "./routes/feedbackRoutes.js";
import { registerSiteNoticesRoutes } from "./routes/siteNoticesRoutes.js";
import { createSiteNoticesStore } from "./services/siteNoticesStore.js";

const require = createRequire(import.meta.url);
const packageJson = require("../package.json");
import { installAsyncRouteSupport } from "./asyncRoute.js";
import { createRuntimePolicy, filterDesktopLogPayload, isRemovedDesktopEndpoint } from "./runtimePolicy.js";
import { createWebsiteLogPolicy } from "./websiteLogPolicy.js";

const __filename = fileURLToPath(import.meta.url);
const __moduleDirname = path.dirname(__filename);
const __dirname = path.resolve(__moduleDirname, "..");
const desktopPackagedApp = process.env.DESKTOP_PACKAGED_APP === "true";
await loadLocalEnv({
  desktopApp: process.env.DESKTOP_APP === "true",
  projectRoot: desktopPackagedApp ? "" : __dirname,
  appDataDir: process.env.APP_DATA_DIR || "",
  exeDir: process.env.DESKTOP_EXE_DIR || "",
});

const DESKTOP_APP = process.env.DESKTOP_APP === "true";
const runtimePolicy = createRuntimePolicy(DESKTOP_APP);
const app = express();
installAsyncRouteSupport(app);
if (isHostedDeployment()) {
  app.set("trust proxy", 1);
}
const defaultPort = Number(process.env.PORT) || 3000;
const appDataDir = process.env.APP_DATA_DIR
  ? path.resolve(process.env.APP_DATA_DIR)
  : __dirname;
const logsDir = path.join(appDataDir, "logs");
const runtimeDir = path.join(appDataDir, "runtime");
const APP_VERSION = String(packageJson.version || "0.0.0").trim() || "0.0.0";
const logFileSink = process.env.NODE_TEST_CONTEXT
  ? null
  : createCategoryFileSink({ logsDir, archiveUsage: !DESKTOP_APP });
const logger = createLogger(
  { service: "missevan-counter" },
  { sink: logFileSink, filterPayload: DESKTOP_APP ? filterDesktopLogPayload : createWebsiteLogPolicy() }
);
const operationTraceStorage = new AsyncLocalStorage();
const JSON_BODY_LIMIT = String(process.env.JSON_BODY_LIMIT || "1mb").trim() || "1mb";
const ADMIN_CACHE_REFRESH_TOKEN = String(process.env.ADMIN_CACHE_REFRESH_TOKEN || "").trim();
const MISSEVAN_ENABLED = DESKTOP_APP || process.env.ENABLE_MISSEVAN !== "false";
const MISSEVAN_COOLDOWN_HOURS = Math.max(
  1,
  Number(process.env.MISSEVAN_COOLDOWN_HOURS ?? 4) || 4
);
const MISSEVAN_REPEAT_COOLDOWN_HOURS = 1;
const MISSEVAN_DESKTOP_APP_URL = String(
  process.env.MISSEVAN_DESKTOP_APP_URL || ""
).trim();
const RESEND_API_KEY = String(process.env.RESEND_API_KEY || "").trim();
const FEEDBACK_FROM_EMAIL = String(process.env.FEEDBACK_FROM_EMAIL || "").trim();
const FEEDBACK_RECIPIENT_EMAIL = String(process.env.FEEDBACK_RECIPIENT_EMAIL || "").trim();
const FEEDBACK_ENABLED = Boolean(
  !DESKTOP_APP && RESEND_API_KEY && FEEDBACK_FROM_EMAIL && FEEDBACK_RECIPIENT_EMAIL
);
const resendClient = FEEDBACK_ENABLED ? new Resend(RESEND_API_KEY) : null;
const MISSEVAN_COOLDOWN_KEY = String(
  process.env.MISSEVAN_COOLDOWN_KEY || "missevan:cooldown:v1"
).trim() || "missevan:cooldown:v1";
const MISSEVAN_COOLDOWN_MS = MISSEVAN_COOLDOWN_HOURS * 60 * 60 * 1000;
const MISSEVAN_REPEAT_COOLDOWN_MS =
  MISSEVAN_REPEAT_COOLDOWN_HOURS * 60 * 60 * 1000;

const MANBO_API_BASE = "https://manbo.kilaaudio.com/web_manbo";
const MANBO_API_FALLBACK_BASE = "https://www.kilamanbo.com/web_manbo";
const MANBO_API_V530_BASE = "https://api.kilamanbo.com/api/v530/radio/drama";
const MANBO_SEARCH_API_BASE = "https://api.kilamanbo.com/api/v530/search/page/content/new";
const MANBO_API_PRIMARY_HOST = new URL(MANBO_API_BASE).hostname;
const MANBO_API_FALLBACK_HOST = "www.kilamanbo.com";
const CV_INFO_KEY = "cvid-map:v1";
const INFO_V2_KEYS = Object.freeze({
  manbo: "manbo:info:v2",
  missevan: "missevan:info:v2",
  cv: CV_INFO_KEY,
});
const INFO_V2_META_KEYS = Object.freeze({
  manbo: "manbo:info:meta:v2",
  missevan: "missevan:info:meta:v2",
  cv: "cvid-map:meta:v1",
});
const INFO_META_SCHEMA_VERSIONS = Object.freeze({
  manbo: 2,
  missevan: 2,
  cv: 1,
});
const NEW_DRAMA_IDS_KEY = "new:dramaIDs";
const RANKS_KEY = "ranks:latest";
const CV_RANKS_KEY = "ranks:cv:latest";
const WEEKLY_GROWTH_RANKS_KEY = "ranks:weekly-growth:latest";
const RANK_TREND_V2_KEYS = Object.freeze({
  missevan: "ranks:trend:missevan:v2",
  manbo: "ranks:trend:manbo:v2",
});
const CV_RANK_TREND_V3_KEY = "ranks:trend:cv:v3";
const MISSEVAN_PEAK_SERIES_TREND_V2_KEY = "ranks:trend:peak:missevan:v2";
const ONGOING_KEY_PREFIX = "ongoing";
const MANBO_INFO_FALLBACK_PATH = path.join(runtimeDir, "manbo-drama-info.json");
const MISSEVAN_INFO_FALLBACK_PATH = path.join(runtimeDir, "missevan-drama-info.json");
const NEW_DRAMA_IDS_FALLBACK_PATH = path.join(runtimeDir, "new-drama-ids.json");

const CACHE_MAX_ENTRIES = Math.max(
  0,
  Math.floor(
    getFiniteNumberEnv("CACHE_MAX_ENTRIES", isHostedDeployment() ? 500 : 1000)
  )
);
const INFO_STORE_META_POLL_INTERVAL_MS = Math.max(
  60 * 1000,
  Number(process.env.INFO_STORE_META_POLL_INTERVAL_MS ?? 5 * 60 * 1000) || 5 * 60 * 1000
);
const MISSEVAN_DANMAKU_CACHE_MAX_ENTRIES = Math.max(
  0,
  Math.floor(
    getFiniteNumberEnv(
      "MISSEVAN_DANMAKU_CACHE_MAX_ENTRIES",
      100
    )
  )
);
const MANBO_DANMAKU_CACHE_MAX_ENTRIES = Math.max(
  0,
  Math.floor(
    getFiniteNumberEnv(
      "MANBO_DANMAKU_CACHE_MAX_ENTRIES",
      100
    )
  )
);
const EPISODE_DANMAKU_CACHE_TTL_MS = 15 * 60 * 1000;
const danmakuCache = new TtlLruCache({
  ttlMs: EPISODE_DANMAKU_CACHE_TTL_MS,
  maxEntries: MISSEVAN_DANMAKU_CACHE_MAX_ENTRIES,
});
const missevanSearchApiCache = new TtlLruCache({ maxEntries: CACHE_MAX_ENTRIES });
const manboSearchApiCache = new TtlLruCache({ maxEntries: CACHE_MAX_ENTRIES });
const manboDanmakuCache = new TtlLruCache({
  ttlMs: EPISODE_DANMAKU_CACHE_TTL_MS,
  maxEntries: MANBO_DANMAKU_CACHE_MAX_ENTRIES,
});
const missevanEpisodeCache = createEpisodeDanmakuCache({ cache: danmakuCache });
const manboEpisodeCache = createEpisodeDanmakuCache({ cache: manboDanmakuCache });
const danmakuCacheCleanup = setInterval(() => {
  danmakuCache.pruneExpired();
  manboDanmakuCache.pruneExpired();
}, 60 * 1000);
danmakuCacheCleanup.unref();
const searchCardMetricRequests = createSharedRequestRegistry();
let activeSearchCardMetricRequests = 0;
const upstashClient = createUpstashRestClient(runtimePolicy.cloudData ? {} : {
  upstashRestUrl: "",
  upstashRestToken: "",
});

function getStructuredReadBytes(value) {
  try {
    if (value == null) {
      return 0;
    }
    if (Array.isArray(value)) {
      return value.reduce((total, item) => total + getStructuredReadBytes(item), 0);
    }
    const encoded = typeof value === "string" ? value : JSON.stringify(value);
    return Buffer.byteLength(encoded, "utf8");
  } catch (_) {
    return 0;
  }
}

async function readUpstashData(command, { source, key, fallbackReason = "" }) {
  const startedAt = Date.now();
  let result = null;
  let success = false;
  try {
    result = await upstashClient.command(command);
    success = true;
    return result;
  } finally {
    void logger.info("datastore_read", {
      success,
      source,
      key,
      bytes: getStructuredReadBytes(result),
      durationMs: Date.now() - startedAt,
      fallbackReason,
    });
  }
}

const manboInfoStore = {
  platform: "manbo",
  key: INFO_V2_KEYS.manbo,
  fallbackPath: MANBO_INFO_FALLBACK_PATH,
  snapshot: null,
  records: [],
  byDramaId: new Map(),
  loaded: false,
  remoteAvailable: false,
  lastLoadedAt: 0,
  loadPromise: null,
  contentSha1: "",
  dataSource: "",
};
const missevanInfoStore = {
  platform: "missevan",
  key: INFO_V2_KEYS.missevan,
  fallbackPath: MISSEVAN_INFO_FALLBACK_PATH,
  snapshot: null,
  records: [],
  byDramaId: new Map(),
  loaded: false,
  remoteAvailable: false,
  lastLoadedAt: 0,
  loadPromise: null,
  contentSha1: "",
  dataSource: "",
};
const cvInfoStore = {
  platform: "cv",
  key: CV_INFO_KEY,
  fallbackPath: "",
  snapshot: null,
  records: [],
  byDramaId: new Map(),
  loaded: false,
  remoteAvailable: false,
  lastLoadedAt: 0,
  loadPromise: null,
  contentSha1: "",
  diagnosticsSha1: "",
  dataSource: "",
};
let infoStoresV2LoadPromise = null;
const newDramaIdsStore = {
  key: NEW_DRAMA_IDS_KEY,
  fallbackPath: NEW_DRAMA_IDS_FALLBACK_PATH,
  snapshot: null,
  loaded: false,
  loadPromise: null,
  writePromise: Promise.resolve(),
};
const ranksCache = {
  normalSnapshot: null,
  peakTrendSnapshot: null,
  cvSnapshot: null,
  cvTrendSnapshots: null,
  weeklyGrowthSnapshot: null,
  weeklyGrowthCovers: { missevan: {}, manbo: {} },
  normalUpdatedAt: "",
  cvUpdatedAt: "",
  cvContentSha1: "",
  weeklyGrowthUpdatedAt: "",
  response: null,
  loadedAt: 0,
  loadPromise: null,
  meta: null,
  metaLoadedAt: 0,
  metaLoadFailedAt: 0,
  metaLoadPromise: null,
  metaPostRefreshBackoff: {
    normal: null,
    cv: null,
  },
};
const rankTrendAggregateCache = new TtlLruCache({ maxEntries: CACHE_MAX_ENTRIES });
const rankTrendsCache = new TtlLruCache({ maxEntries: CACHE_MAX_ENTRIES });
const ongoingCache = new TtlLruCache({ maxEntries: CACHE_MAX_ENTRIES });
const RANKS_RESPONSE_SCHEMA_VERSION = 9;
const RANK_TRENDS_RESPONSE_SCHEMA_VERSION = 8;
const ONGOING_RESPONSE_SCHEMA_VERSION = 8;

function getFiniteNumberEnv(name, fallbackValue) {
  const rawValue = process.env[name];
  if (rawValue == null || rawValue === "") {
    return fallbackValue;
  }
  const normalizedValue = Number(rawValue);
  return Number.isFinite(normalizedValue) ? normalizedValue : fallbackValue;
}

const MISSEVAN_SEARCH_API_CACHE_TTL_MS = 10 * 60 * 1000;

const DEFAULT_MANBO_STATS_TASK_TTL_MS = isHostedDeployment()
  ? 15 * 60 * 1000
  : 60 * 60 * 1000;
const MANBO_STATS_TASK_TTL_MS = Math.max(
  60 * 1000,
  getFiniteNumberEnv("MANBO_STATS_TASK_TTL_MS", DEFAULT_MANBO_STATS_TASK_TTL_MS)
);
const STATS_TASK_PERSISTENCE_DEBOUNCE_MS =
  normalizeStatsTaskPersistenceDebounceMs(
    getFiniteNumberEnv("STATS_TASK_PERSISTENCE_DEBOUNCE_MS", 10_000)
);
const MANBO_STATS_TASK_HEARTBEAT_TIMEOUT_MS = 5 * 60 * 1000;
const RANKS_CACHE_TTL_MS = Math.max(
  60 * 1000,
  Number(process.env.RANKS_CACHE_TTL_MS ?? 30 * 60 * 1000) || 30 * 60 * 1000
);
const cvSeriesStore = createCvSeriesStore({
  readSnapshot: async () => {
    const raw = await upstashClient.command(["GET", "drama:series-info:v1"], { timeoutMs: 10_000 });
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  },
  ttlMs: RANKS_CACHE_TTL_MS,
  onUpdate: () => { if (ranksCache.response) updateCombinedRanksResponseCache(); },
  onError: (error) => { void logger.operation("cv_series_read_failed", {}, "warn", error); },
});
const RANKS_EXPECTED_REFRESH_INTERVAL_MS = 12 * 60 * 60 * 1000;
const ONGOING_CACHE_TTL_MS = Math.max(
  10 * 1000,
  Number(process.env.ONGOING_CACHE_TTL_MS ?? 60 * 1000) || 60 * 1000
);
const WEEKLY_PLAYBACK_CACHE_TTL_MS = Math.max(
  60 * 1000,
  getFiniteNumberEnv("WEEKLY_PLAYBACK_CACHE_TTL_MS", 5 * 60 * 1000)
);
const weeklyPlaybackStore = createWeeklyPlaybackStore({
  command: (args, options) => upstashClient.command(args, options),
  logger,
  cacheTtlMs: WEEKLY_PLAYBACK_CACHE_TTL_MS,
  cacheMaxEntries: CACHE_MAX_ENTRIES,
  maxWeeks: 32,
});
const RANKS_CACHE_TIME_ZONE = String(process.env.RANKS_CACHE_TIME_ZONE ?? "Asia/Shanghai").trim() || "Asia/Shanghai";
const RANKS_UPDATE_WINDOW_START_HOUR = 7;
const RANKS_UPDATE_WINDOW_END_HOUR = 10;
const RANKS_UPDATE_WINDOW_TTL_MS = Math.max(
  60 * 1000,
  getFiniteNumberEnv("RANKS_UPDATE_WINDOW_TTL_MS", 10 * 60 * 1000)
);
const RANKS_META_KEY = "ranks:meta";
const RANKS_META_PROBE_EXPECTED_TTL_MS = 2 * 60 * 1000;
const RANKS_META_PROBE_FALLBACK_TTL_MS = 10 * 60 * 1000;
const RANKS_META_POST_REFRESH_TTL_MS = 30 * 60 * 1000;
const MANBO_DANMAKU_PAGE_CONCURRENCY = Math.max(
  1,
  Number(process.env.MANBO_DANMAKU_PAGE_CONCURRENCY ?? 12) || 12
);
const MANBO_DANMAKU_GLOBAL_CONCURRENCY = normalizeRequestConcurrency(
  process.env.MANBO_DANMAKU_GLOBAL_CONCURRENCY,
  32,
  64
);
const MANBO_DANMAKU_RESCUE_CONCURRENCY = 2;
const MANBO_DANMAKU_RESCUE_TIMEOUT_MS = 20_000;
const MANBO_DANMAKU_RESCUE_RETRIES = 1;
const MANBO_DANMAKU_RESCUE_DELAY_MS = 1_000;
const MANBO_DANMAKU_FAILED_PAGE_LOG_LIMIT = 20;
const MANBO_STATS_EPISODE_CONCURRENCY = Math.max(
  1,
  Number(process.env.MANBO_STATS_EPISODE_CONCURRENCY ?? 4) || 4
);
const MANBO_FETCH_TIMEOUT_MS = Math.max(
  1000,
  Number(process.env.MANBO_FETCH_TIMEOUT_MS ?? 10000) || 10000
);
const manboDanmakuPageGate = createRequestConcurrencyGate(
  MANBO_DANMAKU_GLOBAL_CONCURRENCY
);
const SEARCH_CARD_METRICS_TIMEOUT_MS = 20_000;
const SEARCH_CARD_METRICS_FALLBACK_TIMEOUTS_MS = Object.freeze({
  primary: 8_000,
  secondary: 6_000,
});
const SEARCH_CARD_METRICS_MAX_ACTIVE = 20;
const MISSEVAN_GETDM_MIN_INTERVAL_MS = 200;
const MISSEVAN_GETDM_MAX_INTERVAL_MS = 400;
const MISSEVAN_HOSTED_REQUEST_MIN_INTERVAL_MS = 800;
const MISSEVAN_HOSTED_REQUEST_MAX_INTERVAL_MS = 1400;
const MISSEVAN_LOCAL_REQUEST_MIN_INTERVAL_MS = 250;
const MISSEVAN_LOCAL_REQUEST_MAX_INTERVAL_MS = 500;
const MISSEVAN_FALLBACK_DEFAULT_BASE_URL = "https://msbackup.onrender.com/missevan";
const MISSEVAN_FALLBACK_BASE_URL = normalizeMissevanFallbackBaseUrl(
  process.env.MISSEVAN_FALLBACK_BASE_URL || MISSEVAN_FALLBACK_DEFAULT_BASE_URL,
  MISSEVAN_FALLBACK_DEFAULT_BASE_URL
);
const MISSEVAN_FALLBACK_PROXY_TOKEN = String(
  process.env.MISSEVAN_FALLBACK_PROXY_TOKEN || ""
).trim();
const MISSEVAN_FALLBACK_TIMEOUT_MS = Math.max(
  1000,
  Number(process.env.MISSEVAN_FALLBACK_TIMEOUT_MS ?? 90000) || 90000
);
const MISSEVAN_SECONDARY_FALLBACK_DEFAULT_BASE_URL = "https://msbackup.mmtoolkit.deno.net/missevan";
const MISSEVAN_SECONDARY_FALLBACK_BASE_URL = normalizeMissevanFallbackBaseUrl(
  process.env.MISSEVAN_SECONDARY_FALLBACK_BASE_URL || MISSEVAN_SECONDARY_FALLBACK_DEFAULT_BASE_URL,
  MISSEVAN_SECONDARY_FALLBACK_DEFAULT_BASE_URL
);
const MISSEVAN_SECONDARY_FALLBACK_PROXY_TOKEN = String(
  process.env.MISSEVAN_SECONDARY_FALLBACK_PROXY_TOKEN || ""
).trim();
const MISSEVAN_SECONDARY_FALLBACK_TIMEOUT_MS = Math.max(
  1000,
  Number(process.env.MISSEVAN_SECONDARY_FALLBACK_TIMEOUT_MS ?? 15000) || 15000
);
const MISSEVAN_FORCE_FALLBACK = String(process.env.MISSEVAN_FORCE_FALLBACK ?? "0").trim();
const MISSEVAN_FALLBACK_ROUTES = Object.freeze([
  Object.freeze({
    key: "primary",
    fallbackRoute: "render",
    baseUrl: MISSEVAN_FALLBACK_BASE_URL,
    proxyToken: MISSEVAN_FALLBACK_PROXY_TOKEN,
    timeoutMs: MISSEVAN_FALLBACK_TIMEOUT_MS,
  }),
  Object.freeze({
    key: "secondary",
    fallbackRoute: "deno",
    baseUrl: MISSEVAN_SECONDARY_FALLBACK_BASE_URL,
    proxyToken: MISSEVAN_SECONDARY_FALLBACK_PROXY_TOKEN,
    timeoutMs: MISSEVAN_SECONDARY_FALLBACK_TIMEOUT_MS,
  }),
]);
const IMAGE_PROXY_TIMEOUT_MS = 8000;
const IMAGE_PROXY_RETRIES = 2;
const IMAGE_PROXY_RETRY_DELAY_MS = 250;
const IMAGE_PROXY_MAX_REDIRECTS = 3;
const IMAGE_PROXY_MAX_BYTES = Math.max(
  1024,
  Math.floor(
    getFiniteNumberEnv("IMAGE_PROXY_MAX_BYTES", 10 * 1024 * 1024)
  )
);
const STATS_TASK_MAX_ITEMS = Math.max(
  1,
  Math.floor(getFiniteNumberEnv("STATS_TASK_MAX_ITEMS", 1000))
);
const MISSEVAN_STATS_MAX_CONCURRENCY = Math.max(
  1,
  Math.floor(getFiniteNumberEnv("MISSEVAN_STATS_MAX_CONCURRENCY", 2))
);
const MANBO_STATS_MAX_CONCURRENCY = Math.max(
  1,
  Math.floor(getFiniteNumberEnv("MANBO_STATS_MAX_CONCURRENCY", 3))
);
const STATS_TASK_QUEUE_MAX = Math.max(
  0,
  Math.floor(getFiniteNumberEnv("STATS_TASK_QUEUE_MAX", 20))
);
const STATS_TASK_CLIENT_QUEUE_MAX = Math.max(
  0,
  Math.floor(getFiniteNumberEnv("STATS_TASK_CLIENT_QUEUE_MAX", 3))
);
const MISSEVAN_BROWSER_HEADERS = Object.freeze({
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  "Accept": "application/json,text/plain,*/*",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
  "Referer": "https://www.missevan.com/",
  "Origin": "https://www.missevan.com",
});
const manboFetchDispatcher = new UndiciAgent({
  connections: Math.max(
    8,
    MANBO_DANMAKU_PAGE_CONCURRENCY * MANBO_STATS_EPISODE_CONCURRENCY * 2
  ),
});

let accessDeniedUntil = 0;
let renderKeepAliveService = null;
let renderKeepAliveConfig = null;
let accessDeniedUseShortCooldown = false;
let accessDeniedCooldownMode = "none";
const fallbackAccessDeniedCooldowns = {
  primary: {
    accessUntil: 0,
    useShortCooldown: false,
    cooldownMode: "none",
  },
  secondary: {
    accessUntil: 0,
    useShortCooldown: false,
    cooldownMode: "none",
  },
};
let cooldownStateLoaded = false;
let cooldownPersistenceWarningLogged = false;
let cooldownRefreshPromise = null;
let lastCooldownRefreshSucceeded = false;
let nextMissevanRequestAt = 0;
let missevanRequestThrottleTail = Promise.resolve();

function getRateLimitRetryAfterSeconds(req, fallbackSeconds = 60) {
  const resetTime = req.rateLimit?.resetTime;
  const resetAt = resetTime instanceof Date ? resetTime.getTime() : Number(resetTime ?? 0);
  if (!Number.isFinite(resetAt) || resetAt <= Date.now()) {
    return fallbackSeconds;
  }
  return Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
}

function createJsonRateLimitHandler(code, message, fallbackSeconds) {
  return (req, res) => {
    const retryAfterSeconds = getRateLimitRetryAfterSeconds(req, fallbackSeconds);
    res.setHeader("Retry-After", String(retryAfterSeconds));
    return res.status(429).json({
      success: false,
      code,
      message,
      retryAfterSeconds,
    });
  };
}

const statsTaskCreationLimiter = rateLimit({
  windowMs: 2 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: createJsonRateLimitHandler(
    "TASK_RATE_LIMITED",
    "统计任务创建过于频繁，请稍后重试。",
    120
  ),
});
const expensiveDataLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: createJsonRateLimitHandler(
    "DATA_RATE_LIMITED",
    "数据请求过于频繁，请稍后重试。",
    60
  ),
});
const searchCardMetricsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: createJsonRateLimitHandler(
    "METRICS_RATE_LIMITED",
    "动态指标请求过于频繁，请稍后重试。",
    60
  ),
});
const imageProxyLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: createJsonRateLimitHandler(
    "IMAGE_RATE_LIMITED",
    "图片请求过于频繁，请稍后重试。",
    60
  ),
});
const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: createJsonRateLimitHandler(
    "FEEDBACK_RATE_LIMITED",
    "提交过于频繁，请稍后再试。",
    60 * 60
  ),
});

const statsTaskInstanceId = String(
  process.env.RAILWAY_REPLICA_ID ||
  process.env.HOSTNAME ||
  "local"
).trim() || "local";
const statsTaskStore = runtimePolicy.taskPersistence ? createStatsTaskStore({
  adapter: upstashClient.enabled
    ? createUpstashTaskStoreAdapter({
        client: upstashClient,
        instanceId: statsTaskInstanceId,
        ttlSeconds: Math.ceil(MANBO_STATS_TASK_TTL_MS / 1000),
      })
    : createJsonTaskStoreAdapter(path.join(runtimeDir, "stats-tasks.json")),
  onError(error) {
    void logger.warn("stats_task_snapshot_failed", {
      errorMessage: formatImageProxyError(error),
    });
  },
}) : null;
const statsTaskReporters = new WeakMap();
let statsTaskExecutor = null;
const statsTaskEngine = createStatsTaskEngine({
  limits: {
    missevan: {
      maxActive: MISSEVAN_STATS_MAX_CONCURRENCY,
      maxActivePerClient: 1,
      maxQueued: STATS_TASK_QUEUE_MAX,
      maxQueuedPerClient: STATS_TASK_CLIENT_QUEUE_MAX,
    },
    manbo: {
      maxActive: MANBO_STATS_MAX_CONCURRENCY,
      maxActivePerClient: 2,
      maxQueued: STATS_TASK_QUEUE_MAX,
      maxQueuedPerClient: STATS_TASK_CLIENT_QUEUE_MAX,
    },
  },
  execute: (...args) => {
    const task = args[0] || {};
    return runWithLogContext({
      taskId: normalizeTextValue(task.taskId) || null,
      platform: normalizeTextValue(task.platform) || null,
      source: normalizeStatsTaskSource(task.source) || null,
    }, () => statsTaskExecutor(...args));
  },
  store: statsTaskStore,
  persistenceDebounceMs: STATS_TASK_PERSISTENCE_DEBOUNCE_MS,
  retentionMs: MANBO_STATS_TASK_TTL_MS,
  onTerminal: async (snapshot) => {
    if (DESKTOP_APP) return;
    if (shouldDeferRevenueLog(snapshot)) return;
    const entry = buildStatsTaskCompletedUsageLog(snapshot);
    if (entry) {
      await writeUsageLog(entry);
    }
  },
  onError(event, error) {
    void logger.error(event, error);
  },
});
const {
  createStatsTaskFromRequest,
  getStatsTaskSnapshotOr404,
} = createStatsTaskRequestService({
  cleanupExpiredStatsTasks,
  createTaskId,
  itemLimit: STATS_TASK_MAX_ITEMS,
  normalizeDramaIds: normalizeTaskDramaIds,
  normalizeEpisodes: normalizeTaskEpisodes,
  normalizePlayCountDramas,
  normalizeSource: normalizeStatsTaskSource,
  statsTaskEngine,
});
const missevanClient = createMissevanClient({
  soundSummary: fetchSoundSummary,
  dramaInfo: fetchDramaInfo,
  danmakuSummary: fetchDanmakuSummary,
  rewardSummary: fetchRewardSummary,
  rewardDetailMeta: fetchRewardDetailMeta,
});
const manboClient = createManboClient({
  dramaDetail: fetchManboDramaDetail,
  setDetail: fetchManboStatsSetDetail,
  danmakuSummary: fetchManboDanmakuSummary,
});
const dramaService = createDramaService({ missevanClient, manboClient });
statsTaskExecutor = createStatsTaskExecutor({
  aggregateRevenueFinancials,
  buildIdDramaMap,
  buildMissevanPlayCountWorkPlan,
  buildPlayCountDramaMap,
  computeMissevanRevenueMetrics,
  fetchManboSetSummary,
  loadMissevanHistoricalPlayCountRecords,
  isAccessDeniedError,
  isLikelyManboDanmakuOverflow,
  isManboMemberDramaInfo,
  isMissevanAccessDenied,
  isMissevanLikelyDanmakuOverflow,
  manboClient,
  MANBO_STATS_EPISODE_CONCURRENCY,
  missevanClient,
  normalizeMissevanPayType,
  normalizeOptionalFiniteNumber,
  refreshMissevanCooldownState,
  reportStatsTask,
  resolveMissevanPlayCountDramaTotal,
  resolveMissevanRevenueType,
  runWithConcurrency,
  shouldBlockMissevanAccessForCooldown,
  statsTaskReporters,
  writeWatchCountUsageLog,
});

app.use(createRequestSecurityMiddleware({
  desktopApp: DESKTOP_APP,
  logger,
}));
app.use(createRequestLoggerMiddleware({ logger }));
app.use(createSensitiveProbePathMiddleware());
app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use(compression({
  threshold: 1024,
}));

app.use((error, req, res, next) => {
  if (error?.type === "request.aborted" || error?.code === "ECONNABORTED") {
    void logger.warn("request_body_aborted", {
      requestId: req.requestId,
      method: req.method,
      route: req.path || null,
      contentLength: req.get("content-length") || "",
      expected: error?.expected ?? "",
      received: error?.received ?? "",
      userAgent: req.get("user-agent") || "",
    });

    if (!res.headersSent) {
      return res.status(400).json({
        success: false,
        message: "Request aborted",
      });
    }
    return;
  }

  if (error?.type === "entity.parse.failed" && req.path === "/feedback") {
    return res.status(400).json({
      success: false,
      message: "请检查反馈内容后重试。",
    });
  }

  if (error?.type !== "entity.too.large") {
    return next(error);
  }

  void logger.error("request_payload_too_large", error, {
    requestId: req.requestId,
    method: req.method,
    route: req.path || null,
    contentLength: req.get("content-length") || "",
    limit: JSON_BODY_LIMIT,
  });

  return res.status(413).json({
    success: false,
    code: "REQUEST_BODY_TOO_LARGE",
    message: "请求内容过大，请缩减输入后重试。",
    requestId: req.requestId || null,
  });
});

function getFrontendVersionFromRequest(req) {
  return normalizeVersion(
    req.query?.frontendVersion
      ?? req.headers["x-frontend-version"]
      ?? "0.0.0"
  );
}

app.use((req, res, next) => {
  res.setHeader("X-Backend-Version", APP_VERSION);
  next();
});

app.use((req, res, next) => {
  if (req.path === "/desktop/favorites-data" || (DESKTOP_APP && isRemovedDesktopEndpoint(req.path))) {
    return res.status(404).json({ success: false, code: "NOT_FOUND", message: "接口不存在" });
  }
  next();
});

registerSystemRoutes(app, {
  appVersion: APP_VERSION,
  desktopApp: DESKTOP_APP,
  desktopAppUrl: MISSEVAN_DESKTOP_APP_URL,
  feedbackEnabled: FEEDBACK_ENABLED,
  getFrontendVersionFromRequest,
  getMissevanAccessDeniedCooldownUntil,
  logger,
  missevanCooldownHours: MISSEVAN_COOLDOWN_HOURS,
  missevanEnabled: MISSEVAN_ENABLED,
  normalizeTextValue,
  buildFavoriteMetaFromInfoStore,
});

if (!DESKTOP_APP) registerFeedbackRoutes(app, {
  feedbackEnabled: FEEDBACK_ENABLED,
  feedbackFromEmail: FEEDBACK_FROM_EMAIL,
  feedbackRecipientEmail: FEEDBACK_RECIPIENT_EMAIL,
  feedbackLimiter,
  logger,
  sendEmail: resendClient
    ? (payload) => resendClient.emails.send(payload)
    : null,
});

if (!DESKTOP_APP) registerSiteNoticesRoutes(app, {
  store: createSiteNoticesStore({ client: upstashClient }),
  adminToken: ADMIN_CACHE_REFRESH_TOKEN,
  adminLimiter: rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: createJsonRateLimitHandler("ADMIN_RATE_LIMITED", "操作过于频繁，请稍后再试。", 60),
  }),
  logger,
});

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal.reason || new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function getMissevanGetdmJitterDelayMs(randomValue = Math.random()) {
  const numericRandomValue = Number(randomValue);
  const normalizedRandomValue = Number.isFinite(numericRandomValue)
    ? Math.min(1, Math.max(0, numericRandomValue))
    : Math.random();
  return Math.round(
    MISSEVAN_GETDM_MIN_INTERVAL_MS +
      normalizedRandomValue *
        (MISSEVAN_GETDM_MAX_INTERVAL_MS - MISSEVAN_GETDM_MIN_INTERVAL_MS)
  );
}

function getFinitePositiveIntervalValue(value, fallbackValue) {
  if (value == null || String(value).trim() === "") {
    return fallbackValue;
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0
    ? normalized
    : fallbackValue;
}

export function getMissevanRequestIntervalConfig(options = {}) {
  const hostedDeployment = options.hostedDeployment ?? isHostedDeployment();
  const fallbackMinMs = hostedDeployment
    ? MISSEVAN_HOSTED_REQUEST_MIN_INTERVAL_MS
    : MISSEVAN_LOCAL_REQUEST_MIN_INTERVAL_MS;
  const fallbackMaxMs = hostedDeployment
    ? MISSEVAN_HOSTED_REQUEST_MAX_INTERVAL_MS
    : MISSEVAN_LOCAL_REQUEST_MAX_INTERVAL_MS;
  const rawMinMs = options.minIntervalMs ?? process.env.MISSEVAN_REQUEST_MIN_INTERVAL_MS;
  const rawMaxMs = options.maxIntervalMs ?? process.env.MISSEVAN_REQUEST_MAX_INTERVAL_MS;
  const firstValue = getFinitePositiveIntervalValue(rawMinMs, fallbackMinMs);
  const secondValue = getFinitePositiveIntervalValue(rawMaxMs, fallbackMaxMs);

  return {
    minMs: Math.min(firstValue, secondValue),
    maxMs: Math.max(firstValue, secondValue),
  };
}

const MISSEVAN_REQUEST_INTERVAL_CONFIG = getMissevanRequestIntervalConfig();

export function getMissevanRequestJitterDelayMs(
  randomValue = Math.random(),
  config = MISSEVAN_REQUEST_INTERVAL_CONFIG
) {
  const numericRandomValue = Number(randomValue);
  const normalizedRandomValue = Number.isFinite(numericRandomValue)
    ? Math.min(1, Math.max(0, numericRandomValue))
    : Math.random();
  const minMs = getFinitePositiveIntervalValue(config?.minMs, MISSEVAN_LOCAL_REQUEST_MIN_INTERVAL_MS);
  const maxMs = getFinitePositiveIntervalValue(config?.maxMs, minMs);
  const safeMinMs = Math.min(minMs, maxMs);
  const safeMaxMs = Math.max(minMs, maxMs);

  return Math.round(
    safeMinMs + normalizedRandomValue * (safeMaxMs - safeMinMs)
  );
}

function waitForPromiseWithSignal(promise, signal) {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(signal.reason || new DOMException("Aborted", "AbortError"));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason || new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}

async function waitForMissevanRequestSlot(signal) {
  const previousTail = missevanRequestThrottleTail;
  let releaseSlot = () => {};
  missevanRequestThrottleTail = new Promise((resolve) => {
    releaseSlot = resolve;
  });

  try {
    await waitForPromiseWithSignal(previousTail, signal);
  } catch (error) {
    void previousTail.finally(releaseSlot);
    throw error;
  }

  try {
    const waitMs = Math.max(0, nextMissevanRequestAt - Date.now());
    if (waitMs > 0) {
      await sleep(waitMs, signal);
    }

    nextMissevanRequestAt =
      Date.now() + getMissevanRequestJitterDelayMs();
  } finally {
    releaseSlot();
  }
}

function createTaskId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanupExpiredStatsTasks() {
  statsTaskEngine.pruneExpired();
}

function buildStatsTaskSnapshot(task) {
  return statsTaskEngine.getSnapshot(task?.taskId);
}

function reportStatsTask(task, patch) {
  const { status, ...safePatch } = patch || {};
  const reported = statsTaskReporters.get(task)?.(safePatch) ?? false;
  if (status === "completed" || status === "cancelled") {
    return { status, patch: safePatch };
  }
  return reported;
}

function formatPlayCountWan(value) {
  const count = Number(value);

  if (!Number.isFinite(count) || count <= 0) {
    return "0";
  }

  if (count < 10000) {
    return `${count}`;
  }

  if (count < 100000000) {
    return `${(count / 10000).toFixed(1)}\u4e07`;
  }

  return `${(count / 100000000).toFixed(2)}\u4ebf`;
}

function isAllowedImageHost(hostname) {
  return (
    hostname === "maoercdn.com" ||
    hostname.endsWith(".maoercdn.com") ||
    hostname === "img.kilamanbo.com" ||
    hostname.endsWith(".kilamanbo.com")
  );
}

function isAccessDeniedError(error) {
  return String(error?.message || error).includes("HTTP 418");
}

function isFalsyEnvValue(value) {
  return ["0", "false", "no", "off"].includes(String(value ?? "").trim().toLowerCase());
}

function isHostedDeploymentEnv(env = process.env) {
  return (
    Boolean(env.RAILWAY_ENVIRONMENT)
    || Boolean(env.RAILWAY_PROJECT_ID)
    || Boolean(env.RAILWAY_SERVICE_ID)
  );
}

function isHostedDeployment() {
  return isHostedDeploymentEnv();
}

export function shouldPersistAccessDeniedCooldownForEnv(env = process.env, options = {}) {
  const missevanEnabled = options.missevanEnabled ?? env.ENABLE_MISSEVAN !== "false";
  const desktopApp = options.desktopApp ?? env.DESKTOP_APP === "true";
  const hostedDeployment = options.hostedDeployment ?? isHostedDeploymentEnv(env);

  if (!missevanEnabled || desktopApp || !hostedDeployment) {
    return false;
  }

  const explicitValue = env.MISSEVAN_PERSISTENT_COOLDOWN;
  if (isFalsyEnvValue(explicitValue)) {
    return false;
  }

  return true;
}

function shouldPersistAccessDeniedCooldown() {
  return shouldPersistAccessDeniedCooldownForEnv(process.env, {
    missevanEnabled: MISSEVAN_ENABLED,
    desktopApp: DESKTOP_APP,
  });
}

function logCooldownPersistenceUnavailable(message, error = null) {
  if (cooldownPersistenceWarningLogged) {
    return;
  }

  cooldownPersistenceWarningLogged = true;
  void logger.error(
    "missevan_cooldown_persistence_unavailable",
    error instanceof Error ? error : new Error(message),
    { errorMessage: message }
  );
}

function normalizeMissevanCooldownMode(value) {
  return value === "base" || value === "repeat" || value === "repeat_ready"
    ? value
    : "none";
}

function normalizeMissevanRouteCooldownState(state = {}) {
  const accessUntil = Number(state?.accessUntil ?? state?.accessDeniedUntil ?? 0);
  return {
    accessUntil: Number.isFinite(accessUntil) ? accessUntil : 0,
    cooldownMode: normalizeMissevanCooldownMode(state?.cooldownMode ?? state?.accessDeniedCooldownMode),
    useShortCooldown: state?.useShortCooldown === true || state?.accessDeniedUseShortCooldown === true,
  };
}

export function parseMissevanCooldownStatePayload(payload = {}) {
  return {
    appVersion: normalizeVersion(payload?.appVersion),
    direct: normalizeMissevanRouteCooldownState(payload),
    primary: normalizeMissevanRouteCooldownState({
      accessUntil: payload?.primaryAccessDeniedUntil,
      cooldownMode: payload?.primaryAccessDeniedCooldownMode,
      useShortCooldown: payload?.primaryAccessDeniedUseShortCooldown,
    }),
    secondary: normalizeMissevanRouteCooldownState({
      accessUntil: payload?.secondaryAccessDeniedUntil,
      cooldownMode: payload?.secondaryAccessDeniedCooldownMode,
      useShortCooldown: payload?.secondaryAccessDeniedUseShortCooldown,
    }),
  };
}

export function buildMissevanRouteCooldownStateAfterAccessDenied(state = {}, options = {}) {
  const normalizedState = normalizeMissevanRouteCooldownState(state);
  const now = Number(options.now ?? Date.now());
  const baseCooldownMs = Number(options.baseCooldownMs ?? MISSEVAN_COOLDOWN_MS);
  const repeatCooldownMs = Number(options.repeatCooldownMs ?? MISSEVAN_REPEAT_COOLDOWN_MS);
  const useShortCooldown = normalizedState.useShortCooldown;

  return {
    accessUntil: now + (useShortCooldown ? repeatCooldownMs : baseCooldownMs),
    cooldownMode: useShortCooldown ? "repeat" : "base",
    useShortCooldown,
  };
}

function buildMissevanRouteRepeatReadyState(state = {}) {
  const normalizedState = normalizeMissevanRouteCooldownState(state);
  const shouldUseRepeatCooldown =
    normalizedState.useShortCooldown
    || ["base", "repeat", "repeat_ready"].includes(normalizedState.cooldownMode);

  return {
    accessUntil: 0,
    useShortCooldown: shouldUseRepeatCooldown,
    cooldownMode: shouldUseRepeatCooldown ? "repeat_ready" : "none",
  };
}

export function getNearestMissevanAccessUntil(states = [], now = Date.now()) {
  const futureAccessTimes = states
    .map((state) => Number(state?.accessUntil ?? state?.accessDeniedUntil ?? 0))
    .filter((value) => Number.isFinite(value) && value > now);
  return futureAccessTimes.length ? Math.min(...futureAccessTimes) : 0;
}

export function selectMissevanRequestRoute({
  directState = {},
  fallbackRoutes = [],
  now = Date.now(),
} = {}) {
  const normalizedDirectState = normalizeMissevanRouteCooldownState(directState);
  if (normalizedDirectState.accessUntil <= now) {
    return { type: "direct", routeKey: "direct", cooldownUntil: 0 };
  }

  const enabledRoutes = (Array.isArray(fallbackRoutes) ? fallbackRoutes : [])
    .filter((route) => route?.enabled !== false);
  const availableRoute = enabledRoutes.find(
    (route) => normalizeMissevanRouteCooldownState(route?.state).accessUntil <= now
  );
  if (availableRoute) {
    return {
      type: "fallback",
      routeKey: String(availableRoute.key || ""),
      cooldownUntil: 0,
    };
  }

  return {
    type: "blocked",
    routeKey: "",
    cooldownUntil: getNearestMissevanAccessUntil(
      [
        normalizedDirectState,
        ...enabledRoutes.map((route) => normalizeMissevanRouteCooldownState(route?.state)),
      ],
      now
    ),
  };
}

function getDirectCooldownState() {
  return {
    accessUntil: accessDeniedUntil,
    cooldownMode: accessDeniedCooldownMode,
    useShortCooldown: accessDeniedUseShortCooldown,
  };
}

function applyDirectCooldownState(state = {}) {
  const normalizedState = normalizeMissevanRouteCooldownState(state);
  accessDeniedUntil = normalizedState.accessUntil;
  accessDeniedCooldownMode = normalizedState.cooldownMode;
  accessDeniedUseShortCooldown = normalizedState.useShortCooldown;
  syncRenderKeepAlive();
}

function syncRenderKeepAlive() {
  if (renderKeepAliveService && renderKeepAliveConfig) {
    renderKeepAliveService.sync(resolveRenderKeepAliveState(renderKeepAliveConfig, accessDeniedUntil));
  }
}

function getFallbackCooldownState(routeKey) {
  return normalizeMissevanRouteCooldownState(fallbackAccessDeniedCooldowns[routeKey]);
}

function applyFallbackCooldownState(routeKey, state = {}) {
  if (!fallbackAccessDeniedCooldowns[routeKey]) {
    return;
  }
  fallbackAccessDeniedCooldowns[routeKey] = normalizeMissevanRouteCooldownState(state);
}

function getAllMissevanCooldownStates() {
  return [
    getDirectCooldownState(),
    getFallbackCooldownState("primary"),
    getFallbackCooldownState("secondary"),
  ];
}

function getNearestMissevanCooldownUntil() {
  return getNearestMissevanAccessUntil(getAllMissevanCooldownStates());
}

function getCooldownStatePayload() {
  const primaryCooldown = getFallbackCooldownState("primary");
  const secondaryCooldown = getFallbackCooldownState("secondary");
  return {
    appVersion: APP_VERSION,
    accessDeniedUntil,
    accessDeniedCooldownMode,
    accessDeniedUseShortCooldown,
    primaryAccessDeniedUntil: primaryCooldown.accessUntil,
    primaryAccessDeniedCooldownMode: primaryCooldown.cooldownMode,
    primaryAccessDeniedUseShortCooldown: primaryCooldown.useShortCooldown,
    secondaryAccessDeniedUntil: secondaryCooldown.accessUntil,
    secondaryAccessDeniedCooldownMode: secondaryCooldown.cooldownMode,
    secondaryAccessDeniedUseShortCooldown: secondaryCooldown.useShortCooldown,
  };
}

function applyLoadedCooldownState(payload) {
  const parsed = parseMissevanCooldownStatePayload(payload);
  applyDirectCooldownState(parsed.direct);
  applyFallbackCooldownState("primary", parsed.primary);
  applyFallbackCooldownState("secondary", parsed.secondary);
}

function armRepeatCooldownIfNeeded() {
  applyDirectCooldownState(buildMissevanRouteRepeatReadyState(getDirectCooldownState()));
}

async function writeCooldownStateToUpstash(payload = null) {
  if (!shouldPersistAccessDeniedCooldown()) {
    return;
  }

  if (!upstashClient.enabled) {
    logCooldownPersistenceUnavailable(
      "Persistent Missevan cooldown is enabled, but Upstash Redis is not configured."
    );
    return;
  }

  try {
    const serializedState = JSON.stringify(payload ?? getCooldownStatePayload());
    await upstashClient.command(["SET", MISSEVAN_COOLDOWN_KEY, serializedState]);
  } catch (error) {
    void logger.error("missevan_cooldown_persist_failed", error);
  }
}

async function clearCooldownStateFromUpstash() {
  if (!shouldPersistAccessDeniedCooldown()) {
    return;
  }

  if (!upstashClient.enabled) {
    logCooldownPersistenceUnavailable(
      "Persistent Missevan cooldown is enabled, but Upstash Redis is not configured."
    );
    return;
  }

  try {
    await writeCooldownStateToUpstash({
      ...getCooldownStatePayload(),
      accessDeniedUntil: 0,
      accessDeniedCooldownMode: "none",
      accessDeniedUseShortCooldown: false,
    });
  } catch (error) {
    void logger.error("missevan_cooldown_clear_failed", error);
  }
}

async function persistAccessDeniedCooldown() {
  await writeCooldownStateToUpstash();
}

async function clearPersistedAccessDeniedCooldown() {
  await clearCooldownStateFromUpstash();
}

async function loadAccessDeniedCooldown() {
  if (!shouldPersistAccessDeniedCooldown()) {
    cooldownStateLoaded = true;
    lastCooldownRefreshSucceeded = true;
    return;
  }

  if (!upstashClient.enabled) {
    cooldownStateLoaded = false;
    lastCooldownRefreshSucceeded = false;
    logCooldownPersistenceUnavailable(
      "Persistent Missevan cooldown is enabled, but Upstash Redis is not configured."
    );
    return;
  }

  try {
    const raw = await upstashClient.command(["GET", MISSEVAN_COOLDOWN_KEY]);
    cooldownStateLoaded = true;
    lastCooldownRefreshSucceeded = true;
    if (!raw) {
      applyDirectCooldownState();
      applyFallbackCooldownState("primary");
      applyFallbackCooldownState("secondary");
      await persistAccessDeniedCooldown();
      return;
    }

    applyLoadedCooldownState(JSON.parse(raw));
  } catch (error) {
    cooldownStateLoaded = false;
    lastCooldownRefreshSucceeded = false;
    void logger.error("missevan_cooldown_read_failed", error);
    return;
  }

  if (accessDeniedUntil > 0 && accessDeniedUntil <= Date.now()) {
    armRepeatCooldownIfNeeded();
    await persistAccessDeniedCooldown();
  }
}

async function refreshMissevanCooldownState(force = false) {
  if (!shouldPersistAccessDeniedCooldown()) {
    return;
  }

  if (!force && cooldownRefreshPromise) {
    return cooldownRefreshPromise;
  }

  cooldownRefreshPromise = loadAccessDeniedCooldown()
    .finally(() => {
      cooldownRefreshPromise = null;
    });
  return cooldownRefreshPromise;
}

async function persistCurrentAppVersionToCooldownState() {
  if (!shouldPersistAccessDeniedCooldown()) {
    return;
  }

  if (!upstashClient.enabled) {
    return;
  }

  if (!cooldownStateLoaded || !lastCooldownRefreshSucceeded) {
    return;
  }

  await writeCooldownStateToUpstash();
}

function buildMissevanAccessDeniedResponse(error, fallbackMessage = "Missevan request failed") {
  const message = error instanceof Error ? error.message : String(error);
  return {
    success: false,
    accessDenied: isMissevanAccessDenied(error),
    message: fallbackMessage,
    error: message,
    cooldownUntil: getNearestMissevanCooldownUntil(),
  };
}

function isInAccessDeniedCooldown() {
  if (accessDeniedUntil > 0 && accessDeniedUntil <= Date.now()) {
    armRepeatCooldownIfNeeded();
    void persistAccessDeniedCooldown();
    return false;
  }

  return Date.now() < accessDeniedUntil;
}

function isMissevanFallbackRouteInCooldown(route) {
  const routeState = getFallbackCooldownState(route?.key);
  if (routeState.accessUntil > 0 && routeState.accessUntil <= Date.now()) {
    applyFallbackCooldownState(route?.key, buildMissevanRouteRepeatReadyState(routeState));
    void persistAccessDeniedCooldown();
    return false;
  }

  return Date.now() < routeState.accessUntil;
}

function markAccessDeniedCooldown() {
  applyDirectCooldownState(buildMissevanRouteCooldownStateAfterAccessDenied(getDirectCooldownState()));
  cooldownStateLoaded = true;
  lastCooldownRefreshSucceeded = true;
  void persistAccessDeniedCooldown();
}

function markMissevanFallbackRouteCooldown(route) {
  applyFallbackCooldownState(
    route?.key,
    buildMissevanRouteCooldownStateAfterAccessDenied(getFallbackCooldownState(route?.key))
  );
  cooldownStateLoaded = true;
  lastCooldownRefreshSucceeded = true;
  void persistAccessDeniedCooldown();
}

function markSuccessfulMissevanRequest() {
  if (accessDeniedUntil === 0 && accessDeniedUseShortCooldown === false) {
    return;
  }

  accessDeniedUntil = 0;
  accessDeniedCooldownMode = "none";
  accessDeniedUseShortCooldown = false;
  cooldownStateLoaded = true;
  lastCooldownRefreshSucceeded = true;
  void clearPersistedAccessDeniedCooldown();
  syncRenderKeepAlive();
}

function isCooldownError(error) {
  return String(error?.message || error).startsWith("ACCESS_DENIED_COOLDOWN:");
}

function isMissevanAccessDenied(error) {
  return isAccessDeniedError(error) || isCooldownError(error);
}

function getCooldownRemainingMs() {
  return Math.max(0, accessDeniedUntil - Date.now());
}

function createCooldownError(remainingMs = getCooldownRemainingMs()) {
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  return new Error(`ACCESS_DENIED_COOLDOWN:${seconds}`);
}

function ensureMissevanEnabled(res) {
  if (MISSEVAN_ENABLED) {
    return true;
  }

  res.status(403).json({
    success: false,
    accessDenied: false,
    message: "Missevan disabled",
  });
  return false;
}

function getCachedValue(cache, key, ttlMs) {
  const cached = cache.get(String(key));
  if (!cached) {
    return null;
  }

  if (Date.now() - cached.createdAt > ttlMs) {
    cache.delete(String(key));
    return null;
  }

  return cached.value;
}

function setCachedValue(cache, key, value, maxEntries = null) {
  const cacheKey = String(key);
  if (cache.has(cacheKey)) {
    cache.delete(cacheKey);
  }

  cache.set(cacheKey, {
    value,
    createdAt: Date.now(),
  });

  if (maxEntries == null || !Number.isFinite(Number(maxEntries))) {
    return;
  }

  const normalizedMaxEntries = Math.max(0, Math.floor(Number(maxEntries)));
  while (cache.size > normalizedMaxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey == null) {
      break;
    }
    cache.delete(oldestKey);
  }
}

function getHourInRanksCacheTimeZone(now = Date.now(), timeZone = "Asia/Shanghai") {
  const parts = getDateTimePartsInRanksCacheTimeZone(now, timeZone);
  return Number.isInteger(parts.hour) ? parts.hour : new Date(now).getHours();
}

function getDateTimePartsInRanksCacheTimeZone(now = Date.now(), timeZone = "Asia/Shanghai") {
  const date = now instanceof Date ? now : new Date(now);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const year = Number(parts.find((part) => part.type === "year")?.value);
    const month = Number(parts.find((part) => part.type === "month")?.value);
    const dayOfMonth = Number(parts.find((part) => part.type === "day")?.value);
    const hour = Number(parts.find((part) => part.type === "hour")?.value);
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(dayOfMonth) &&
      Number.isInteger(hour) &&
      hour >= 0 &&
      hour <= 23
    ) {
      return { year, month, dayOfMonth, hour };
    }
  } catch (_) {
    if (timeZone !== "Asia/Shanghai") {
      return getDateTimePartsInRanksCacheTimeZone(now, "Asia/Shanghai");
    }
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    dayOfMonth: date.getDate(),
    hour: date.getHours(),
  };
}

function getFixedUtcMinusFourParts(now = Date.now()) {
  const date = now instanceof Date ? now : new Date(now);
  const shifted = new Date(date.getTime() - 4 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const dayOfMonth = shifted.getUTCDate();
  return {
    year,
    month,
    dayOfMonth,
    dateId: formatFixedUtcMinusFourDateId(year, month, dayOfMonth),
    day: shifted.getUTCDay(),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

function formatFixedUtcMinusFourDateId(year, month, dayOfMonth) {
  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(dayOfMonth).padStart(2, "0"),
  ].join("-");
}

function getPreviousFixedUtcMinusFourDateId(parts) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.dayOfMonth - 1));
  return formatFixedUtcMinusFourDateId(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  );
}

function buildRanksProbePhase(active, phase = "idle", ttlMs = Infinity) {
  return { active, phase, ttlMs };
}

function getDailyCrossMidnightProbePhase(minutes, config) {
  const { start, expectedStart, expectedEnd, stop, prefix } = config;
  if (minutes >= start) {
    if (minutes < expectedStart) {
      return buildRanksProbePhase(true, `${prefix}-warmup`, RANKS_META_PROBE_FALLBACK_TTL_MS);
    }
    if (minutes < expectedEnd) {
      return buildRanksProbePhase(true, `${prefix}-expected`, RANKS_META_PROBE_EXPECTED_TTL_MS);
    }
    return buildRanksProbePhase(true, `${prefix}-fallback`, RANKS_META_PROBE_FALLBACK_TTL_MS);
  }
  if (minutes < stop) {
    return buildRanksProbePhase(true, `${prefix}-fallback`, RANKS_META_PROBE_FALLBACK_TTL_MS);
  }
  return buildRanksProbePhase(false);
}

function getWeeklyThursdayCrossMidnightProbePhase(day, minutes, config) {
  const { start, expectedStart, expectedEnd, stop, prefix } = config;
  if (day === 4 && minutes >= start) {
    return buildRanksProbePhase(true, `${prefix}-warmup`, RANKS_META_PROBE_FALLBACK_TTL_MS);
  }
  if (day === 5 && minutes < stop) {
    if (minutes < expectedStart) {
      return buildRanksProbePhase(true, `${prefix}-warmup`, RANKS_META_PROBE_FALLBACK_TTL_MS);
    }
    if (minutes < expectedEnd) {
      return buildRanksProbePhase(true, `${prefix}-expected`, RANKS_META_PROBE_EXPECTED_TTL_MS);
    }
    return buildRanksProbePhase(true, `${prefix}-fallback`, RANKS_META_PROBE_FALLBACK_TTL_MS);
  }
  return buildRanksProbePhase(false);
}

export function getRanksMetaProbePlan(now = Date.now()) {
  const { day, minutes } = getFixedUtcMinusFourParts(now);
  return {
    normal: getDailyCrossMidnightProbePhase(minutes, {
      start: 19 * 60 + 6,
      expectedStart: 20 * 60 + 36,
      expectedEnd: 21 * 60 + 36,
      stop: 0,
      prefix: "normal",
    }),
    cv: getWeeklyThursdayCrossMidnightProbePhase(day, minutes, {
      start: 23 * 60 + 6,
      expectedStart: 16,
      expectedEnd: 66,
      stop: 4 * 60,
      prefix: "cv",
    }),
  };
}

export function getRanksMetaProbeCycleIds(now = Date.now()) {
  const parts = getFixedUtcMinusFourParts(now);
  const cvCycleDateId =
    parts.day === 5 && parts.minutes < 4 * 60
      ? getPreviousFixedUtcMinusFourDateId(parts)
      : parts.dateId;
  return {
    normal: `normal:${parts.dateId}`,
    cv: `cv:${cvCycleDateId}`,
  };
}

export function getRanksMetaProbeTtlForState(probePlan, cycleIds = {}, postRefreshBackoff = {}) {
  const activeTtls = ["normal", "cv"]
    .map((source) => {
      const plan = probePlan?.[source];
      if (!plan?.active) {
        return null;
      }
      const cycleId = normalizeTextValue(cycleIds?.[source]);
      const backedOffCycleId = normalizeTextValue(postRefreshBackoff?.[source]?.cycleId);
      if (cycleId && cycleId === backedOffCycleId) {
        return RANKS_META_POST_REFRESH_TTL_MS;
      }
      return Number(plan.ttlMs);
    })
    .filter((ttlMs) => Number.isFinite(ttlMs));
  return activeTtls.length ? Math.min(...activeTtls) : Infinity;
}

function normalizeRanksMetaUpdatedAt(value) {
  return normalizeTextValue(value?.updatedAt ?? value?.updated_at);
}

function getRanksMetaResource(section, key) {
  const resource = section?.resources?.[key];
  return resource && typeof resource === "object" && !Array.isArray(resource)
    ? resource
    : null;
}

function normalizeRanksMetaResource(section, key, fallbackToSection = false) {
  const resource = getRanksMetaResource(section, key);
  const hasResourceMap = Boolean(
    section?.resources && typeof section.resources === "object" && !Array.isArray(section.resources)
  );
  const shouldFallbackToSection = fallbackToSection && !hasResourceMap;
  const fallbackUpdatedAt = shouldFallbackToSection ? normalizeRanksMetaUpdatedAt(section) : "";
  const fallbackPublishedAt = shouldFallbackToSection
    ? normalizeTextValue(section?.publishedAt ?? section?.published_at)
    : "";
  const contentSha1 = normalizeTextValue(resource?.contentSha1 ?? (shouldFallbackToSection ? section?.contentSha1 : ""));
  return {
    updatedAt: normalizeRanksMetaUpdatedAt(resource) || fallbackUpdatedAt,
    publishedAt:
      normalizeTextValue(resource?.publishedAt ?? resource?.published_at) ||
      fallbackPublishedAt,
    ...([CV_RANKS_KEY, CV_RANK_TREND_V3_KEY].includes(key) && contentSha1 ? { contentSha1 } : {}),
  };
}

function normalizeRanksMeta(meta) {
  const growthSection = meta?.watchcountGrowth ?? meta?.growth;
  const cvTrend = normalizeRanksMetaResource(meta?.cv, CV_RANK_TREND_V3_KEY);
  return {
    ...(cvTrend.contentSha1 ? { cvTrend } : meta?.cvTrend ? { cvTrend: meta.cvTrend } : {}),
    normal: normalizeRanksMetaResource(meta?.normal, RANKS_KEY, true),
    cv: normalizeRanksMetaResource(meta?.cv, CV_RANKS_KEY, true),
    growth: normalizeRanksMetaResource(growthSection, WEEKLY_GROWTH_RANKS_KEY, true),
  };
}

function buildRanksResponseMeta(meta) {
  const normalized = normalizeRanksMeta(meta);
  return {
    normal: { publishedAt: normalized.normal.publishedAt },
    cv: { publishedAt: normalized.cv.publishedAt },
    growth: { publishedAt: normalized.growth.publishedAt },
  };
}

export function buildRanksMetaRefreshDecision(currentVersions = {}, meta = {}) {
  const normalizedMeta = normalizeRanksMeta(meta);
  const normalUpdatedAt = normalizedMeta.normal.updatedAt || normalizeTextValue(currentVersions.normalUpdatedAt);
  const cvUpdatedAt = normalizedMeta.cv.updatedAt || normalizeTextValue(currentVersions.cvUpdatedAt);
  const weeklyGrowthUpdatedAt =
    normalizedMeta.growth.updatedAt || normalizeTextValue(currentVersions.weeklyGrowthUpdatedAt);
  return {
    normalUpdatedAt,
    cvUpdatedAt,
    weeklyGrowthUpdatedAt,
    refreshNormal: Boolean(normalizedMeta.normal.updatedAt && normalizedMeta.normal.updatedAt !== normalizeTextValue(currentVersions.normalUpdatedAt)),
    refreshCv: Boolean(
      (normalizedMeta.cv.updatedAt && normalizedMeta.cv.updatedAt !== normalizeTextValue(currentVersions.cvUpdatedAt)) ||
      (Object.hasOwn(currentVersions, "cvContentSha1") && normalizedMeta.cv.contentSha1 &&
        normalizedMeta.cv.contentSha1 !== currentVersions.cvContentSha1) ||
      (normalizedMeta.cvTrend?.contentSha1 &&
        normalizedMeta.cvTrend.contentSha1 !== currentVersions.cvTrendContentSha1)
    ),
    refreshGrowth: Boolean(
      normalizedMeta.growth.updatedAt &&
        normalizedMeta.growth.updatedAt !== normalizeTextValue(currentVersions.weeklyGrowthUpdatedAt)
    ),
  };
}

export function getRanksCachePolicyForConfig(now = Date.now(), config = {}) {
  const timeZone = String(config.timeZone ?? "Asia/Shanghai").trim() || "Asia/Shanghai";
  const startHour = Number.isInteger(Number(config.startHour))
    ? Math.min(23, Math.max(0, Number(config.startHour)))
    : 7;
  const endHour = Number.isInteger(Number(config.endHour))
    ? Math.min(24, Math.max(0, Number(config.endHour)))
    : 10;
  const ttlMs = Number.isFinite(Number(config.ttlMs))
    ? Math.max(60 * 1000, Number(config.ttlMs))
    : 10 * 60 * 1000;
  const hour = getHourInRanksCacheTimeZone(now, timeZone);
  if (hour >= startHour && hour < endHour) {
    return { inUpdateWindow: true, ttlMs };
  }
  return { inUpdateWindow: false, ttlMs: Infinity };
}

export function isRanksCacheEntryFreshForConfig(loadedAt, now = Date.now(), config = {}) {
  const normalizedLoadedAt = Number(loadedAt);
  if (!Number.isFinite(normalizedLoadedAt) || normalizedLoadedAt <= 0) {
    return false;
  }
  const cachePolicy = getRanksCachePolicyForConfig(now, config);
  return now - normalizedLoadedAt < cachePolicy.ttlMs;
}

export function getRankDerivedCacheCycleIdForConfig(now = Date.now(), config = {}) {
  const timeZone = String(config.timeZone ?? "Asia/Shanghai").trim() || "Asia/Shanghai";
  const startHour = Number.isInteger(Number(config.startHour))
    ? Math.min(23, Math.max(0, Number(config.startHour)))
    : 7;
  const parts = getDateTimePartsInRanksCacheTimeZone(now, timeZone);
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.dayOfMonth));
  if (parts.hour < startHour) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return [
    String(date.getUTCFullYear()).padStart(4, "0"),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function isRankDerivedCacheEntryFreshForConfig(
  loadedAt,
  now = Date.now(),
  config = {}
) {
  if (!isRanksCacheEntryFreshForConfig(loadedAt, now, config)) {
    return false;
  }

  return getRankDerivedCacheCycleIdForConfig(loadedAt, config) ===
    getRankDerivedCacheCycleIdForConfig(now, config);
}

export function getRanksCachePolicy(now = Date.now()) {
  return getRanksCachePolicyForConfig(now, {
    timeZone: RANKS_CACHE_TIME_ZONE,
    startHour: RANKS_UPDATE_WINDOW_START_HOUR,
    endHour: RANKS_UPDATE_WINDOW_END_HOUR,
    ttlMs: RANKS_UPDATE_WINDOW_TTL_MS,
  });
}

export function isRanksCacheEntryFresh(loadedAt, now = Date.now()) {
  return isRanksCacheEntryFreshForConfig(loadedAt, now, {
    timeZone: RANKS_CACHE_TIME_ZONE,
    startHour: RANKS_UPDATE_WINDOW_START_HOUR,
    endHour: RANKS_UPDATE_WINDOW_END_HOUR,
    ttlMs: RANKS_UPDATE_WINDOW_TTL_MS,
  });
}

function isRankDerivedCacheEntryFresh(loadedAt, now = Date.now()) {
  return isRankDerivedCacheEntryFreshForConfig(loadedAt, now, {
    timeZone: RANKS_CACHE_TIME_ZONE,
    startHour: RANKS_UPDATE_WINDOW_START_HOUR,
    endHour: RANKS_UPDATE_WINDOW_END_HOUR,
    ttlMs: RANKS_UPDATE_WINDOW_TTL_MS,
  });
}

function normalizeKeyword(keyword) {
  return String(keyword ?? "").trim().slice(0, 200);
}

function isSameHostUsageLogRequest(req) {
  const requestHost = String(req.get("host") || "")
    .trim()
    .toLowerCase();
  if (!requestHost) {
    return false;
  }

  const origin = String(req.get("origin") || "").trim();
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === requestHost;
    } catch (_) {
      return false;
    }
  }

  const referer = String(req.get("referer") || "").trim();
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === requestHost;
    } catch (_) {
      return false;
    }
  }

  return false;
}

function normalizeSearchOffset(value) {
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0
    ? Math.floor(normalized)
    : 0;
}

function normalizeSearchLimit(value, defaultLimit = 5, maxLimit = 5) {
  const normalized = Number(value);
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return defaultLimit;
  }
  return Math.min(Math.floor(normalized), maxLimit);
}

const SEARCH_RESULT_LIMIT = 70;

function normalizeIds(values, limit = 200) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((item) => Number(item))
        .filter((item) => Number.isFinite(item) && item > 0)
    )
  ).slice(0, limit);
}

function normalizeDramaIds(ids) {
  return normalizeIds(ids, 200);
}

export function normalizeNewDramaIdsForPlatform(platform, ids) {
  if (platform === "manbo") {
    return normalizeStringIds(ids, 200);
  }
  if (platform === "missevan") {
    return normalizeDramaIds(ids).map((id) => String(id));
  }
  return [];
}

export function normalizeMissevanDramaCardItems(input = {}) {
  const normalizedItems = [];
  const seenResolvedItems = new Set();
  const seenInvalidItems = new Set();

  const pushItem = (item) => {
    if (!item || typeof item !== "object") {
      return;
    }
    if (item.type === "invalid") {
      const invalidKey = `invalid:${item.raw}`;
      if (!seenInvalidItems.has(invalidKey)) {
        seenInvalidItems.add(invalidKey);
        normalizedItems.push(item);
      }
      return;
    }

    const resolvedKey = `${item.type}:${item.id}`;
    if (!seenResolvedItems.has(resolvedKey)) {
      seenResolvedItems.add(resolvedKey);
      normalizedItems.push(item);
    }
  };

  normalizeDramaIds(input.dramaIds || []).forEach((id) => {
    pushItem({
      raw: String(id),
      type: "drama",
      id: String(id),
    });
  });

  (Array.isArray(input.items) ? input.items : []).forEach((item) => {
    const raw = typeof item === "string" ? item : item?.raw;
    const normalizedRaw = String(raw ?? "").trim();
    if (!normalizedRaw) {
      return;
    }
    pushItem(
      parseMissevanInputToken(normalizedRaw) || {
        raw: normalizedRaw,
        type: "invalid",
        id: "",
      }
    );
  });

  return normalizedItems.slice(0, 200);
}

export function dedupeMissevanDramaCardResults(cards = []) {
  return Array.from(
    (Array.isArray(cards) ? cards : [])
      .filter(Boolean)
      .reduce((map, card) => {
        const key = String(card?.id ?? "").trim();
        if (key && !map.has(key)) {
          map.set(key, card);
        }
        return map;
      }, new Map())
      .values()
  );
}

export function normalizeMissevanDirectSearchInput(keyword) {
  const raw = String(keyword ?? "").trim();
  if (!/^https?:\/\//i.test(raw)) {
    return null;
  }
  return parseMissevanInputToken(raw);
}

export function shouldUseMissevanApiFallback(value) {
  return String(value ?? "").trim() !== "0";
}

function buildKeywordTooShortSearchResponse(keyword, offset, limit, extraMeta = {}) {
  return {
    success: false,
    results: [],
    message: "关键词太短，请输入至少 2 个汉字，或 1 个汉字加 2 位字母/数字；纯字母/数字至少 3 位。",
    meta: {
      ...buildSearchPageMeta(keyword, 0, offset, limit),
      keywordTooShort: true,
      ...extraMeta,
    },
  };
}

export function buildMissevanSearchApiUsageLog(keyword, options = {}) {
  const matchedCount = Math.max(0, Math.floor(Number(options.matchedCount ?? 0) || 0));
  const error = options.error || null;
  const message = error ? String(error?.message || error) : "";
  return {
    platform: "missevan",
    action: "missevan_search_api",
    keyword: normalizeKeyword(keyword),
    success: !error && matchedCount > 0,
    matchedCount,
    cached: false,
    ...(error ? { accessDenied: isMissevanAccessDenied(error), error: message } : {}),
  };
}

export function buildManboSearchApiUsageLog(keyword, options = {}) {
  const matchedCount = Math.max(0, Math.floor(Number(options.matchedCount ?? 0) || 0));
  const error = options.error || null;
  const message = error ? String(error?.message || error) : "";
  return {
    platform: "manbo",
    action: "manbo_search_api",
    keyword: normalizeKeyword(keyword),
    success: !error && matchedCount > 0,
    matchedCount,
    cached: false,
    ...(error ? { error: message } : {}),
  };
}

export function buildCompatibilitySearchUsageLog(platform, keyword) {
  return {
    platform: normalizeTextValue(platform),
    action: "compatibility_search",
    keyword: normalizeKeyword(keyword),
  };
}

export function normalizeStatsTaskSource(value) {
  const source = normalizeTextValue(value);
  const refreshSuffix = "refresh";
  return source.endsWith(refreshSuffix)
    ? `${source.slice(0, -refreshSuffix.length).slice(0, 40)}${refreshSuffix}`
    : source.slice(0, 40);
}

const STATS_TASK_RESULT_LIST_KEYS = Object.freeze({
  id: "idResults",
  play_count: "playCountResults",
  revenue: "revenueResults",
});

export function buildStatsTaskKeywordText(taskType, result = null) {
  const resultListKey = STATS_TASK_RESULT_LIST_KEYS[normalizeTextValue(taskType)];
  if (!resultListKey) {
    return "";
  }
  return normalizeStringArray(
    (Array.isArray(result?.[resultListKey]) ? result[resultListKey] : [])
      .map((item) => item?.title),
    200
  ).join(", ");
}

function normalizeNonNegativeIntegerText(value) {
  if (value == null || String(value).trim() === "") {
    return "";
  }
  const number = Number(value);
  return Number.isFinite(number) && number >= 0
    ? String(Math.floor(number))
    : "";
}

function normalizeRevenueText(value) {
  if (value == null || String(value).trim() === "") {
    return "";
  }
  const number = Number(value);
  return Number.isFinite(number) && number >= 0
    ? number.toFixed(2)
    : "";
}

export function buildStatsTaskKeyResultText(taskType, result = null) {
  const normalizedTaskType = normalizeTextValue(taskType);
  if (normalizedTaskType === "id") {
    return normalizeNonNegativeIntegerText(result?.totalUsers);
  }
  if (normalizedTaskType === "play_count") {
    return normalizeNonNegativeIntegerText(result?.playCountTotal);
  }
  if (normalizedTaskType !== "revenue") {
    return "";
  }

  const summary = result?.revenueSummary;
  const minRevenueText = summary?.minRevenueYuan == null
    ? ""
    : normalizeRevenueText(summary.minRevenueYuan);
  const maxRevenueText = summary?.maxRevenueYuan == null
    ? ""
    : normalizeRevenueText(summary.maxRevenueYuan);
  if (minRevenueText && maxRevenueText) {
    return minRevenueText === maxRevenueText
      ? minRevenueText
      : `${minRevenueText}\u2013${maxRevenueText}`;
  }
  return normalizeRevenueText(summary?.estimatedRevenueYuan);
}

export function buildUserActionKeywordText(action, fields = {}) {
  const normalizedAction = normalizeTextValue(action);
  if (normalizedAction === "ongoing_metric_change") {
    const metricLabels = {
      playback: "播放量",
      secondary: fields.platform === "manbo" ? "付费/收听" : "追剧",
      "paid-id": "付费ID",
    };
    const previousLabel = metricLabels[normalizeTextValue(fields.previousMetric)];
    const nextLabel = metricLabels[normalizeTextValue(fields.metric)];
    return previousLabel && nextLabel
      ? `连载中指标：${previousLabel}→${nextLabel}`
      : "";
  }
  if (normalizedAction === "share_image_generate") {
    const sourceLabels = { ongoing: "连载中", ranks: "榜单" };
    const sourceLabel = sourceLabels[normalizeTextValue(fields.source)];
    if (!sourceLabel) return "";
    const itemCount = Math.max(0, Math.floor(Number(fields.itemCount) || 0));
    return `${sourceLabel}图片分享（${itemCount}项${fields.isRetry === true ? "，重试" : ""}）`;
  }
  if (["search", "ranks", "ongoing"].includes(normalizedAction)) {
    return normalizeTextValue(fields.keyword);
  }
  if (["trend", "paid_id_click", "revenue_click", "drama_preview_open", "drama_preview_enter_statistics"].includes(normalizedAction)) {
    return normalizeTextValue(fields.dramaName);
  }
  if (normalizedAction === "compare") {
    return normalizeStringArray(fields.dramaTitles, 200).join(", ");
  }
  if (normalizedAction === "manual_import" || normalizedAction.endsWith("_open_search_result")) {
    return normalizeStringArray(fields.titles, 200).join(", ");
  }
  if (["cv_profile_open", "cv_rank_open_profile"].includes(normalizedAction)) {
    return normalizeTextValue(fields.cvName);
  }
  if (["favorite_add", "favorite_remove"].includes(normalizedAction)) {
    return normalizeTextValue(fields.dramaName);
  }
  if (normalizedAction === "external_open") {
    return normalizeTextValue(fields.title);
  }
  return "";
}

export function buildStatsTaskCompletedUsageLog(snapshot = {}) {
  const status = normalizeTextValue(snapshot?.status);
  if (!["completed", "failed", "cancelled"].includes(status)) {
    return null;
  }
  const source = normalizeStatsTaskSource(snapshot.source);
  const failedCount = Math.max(0, Math.floor(Number(snapshot.failedCount ?? 0) || 0));
  const accessDenied = Boolean(snapshot.accessDenied);
  const createdAt = Math.max(0, Number(snapshot.createdAt ?? 0) || 0);
  const updatedAt = Math.max(createdAt, Number(snapshot.updatedAt ?? 0) || 0);
  const taskType = normalizeTextValue(snapshot.taskType);
  const success = status === "completed" && !accessDenied && failedCount === 0;
  const keywordText = buildStatsTaskKeywordText(taskType, snapshot.result);
  const keyResultText = success
    ? buildStatsTaskKeyResultText(taskType, snapshot.result)
    : "";
  return {
    action: "calculate",
    platform: normalizeTextValue(snapshot.platform),
    taskId: normalizeTextValue(snapshot.taskId),
    taskType,
    status,
    success,
    ...(taskType === "revenue" ? { revenueStage: "server_base", paidCoefficient: 1 } : {}),
    ...(keywordText ? { keywordText } : {}),
    ...(keyResultText ? { keyResultText } : {}),
    ...(source ? { source } : {}),
    ...(updatedAt > createdAt ? { durationMs: updatedAt - createdAt } : {}),
    totalCount: Math.max(0, Math.floor(Number(snapshot.totalCount ?? 0) || 0)),
    completedCount: Math.max(0, Math.floor(Number(snapshot.completedCount ?? 0) || 0)),
    failedCount,
    accessDenied,
    ...(snapshot.error ? { errorMessage: normalizeTextValue(snapshot.error).slice(0, 512) } : {}),
    ...(status === "cancelled" ? { cancelled: true } : {}),
    ...(snapshot.resultIncomplete ? { resultIncomplete: true } : {}),
    result: snapshot.result ?? null,
  };
}

const FAVORITE_HISTORY_USAGE_ACTIONS = new Set([
  "favorite_history_import",
  "favorite_history_export",
  "favorite_history_download",
]);
const FAVORITE_USAGE_ACTIONS = new Set([
  "favorite_add",
  "favorite_remove",
  ...FAVORITE_HISTORY_USAGE_ACTIONS,
]);

function normalizeFavoriteUsageCount(value) {
  return Math.min(1_000_000, Math.max(0, Math.floor(Number(value) || 0)));
}

export function buildFavoriteUsageLog(payload = {}) {
  const platform = normalizeTextValue(payload.platform);
  const action = normalizeTextValue(payload.action);
  if (FAVORITE_HISTORY_USAGE_ACTIONS.has(action)) {
    const isDownload = action === "favorite_history_download";
    return {
      action,
      source: "favorites",
      format: isDownload ? "csv" : "json",
      favoriteCount: normalizeFavoriteUsageCount(payload.favoriteCount),
      ...(isDownload
        ? { rowCount: normalizeFavoriteUsageCount(payload.rowCount) }
        : { snapshotCount: normalizeFavoriteUsageCount(payload.snapshotCount) }),
      success: true,
    };
  }
  const dramaId = normalizeTextValue(payload.dramaId ?? payload.id).slice(0, 80);
  if (!["missevan", "manbo"].includes(platform) || !["favorite_add", "favorite_remove"].includes(action) || !dramaId) {
    return null;
  }

  const dramaName = normalizeTextValue(payload.dramaName ?? payload.name).slice(0, 200);
  const source = normalizeStatsTaskSource(payload.source);
  return {
    platform,
    action,
    dramaId,
    ...(dramaName ? { dramaName } : {}),
    ...(source ? { source } : {}),
    success: true,
  };
}

const USAGE_LOG_PLATFORMS = new Set(["missevan", "manbo"]);
const ONGOING_USAGE_METRICS = new Set(["playback", "secondary", "paid-id"]);

export function buildOngoingMetricChangeUsageLog(payload = {}) {
  const platform = normalizeTextValue(payload.platform);
  const source = normalizeTextValue(payload.source);
  const previousMetric = normalizeTextValue(payload.previousMetric);
  const metric = normalizeTextValue(payload.metric);
  if (
    !USAGE_LOG_PLATFORMS.has(platform) ||
    source !== "ongoing" ||
    !ONGOING_USAGE_METRICS.has(previousMetric) ||
    !ONGOING_USAGE_METRICS.has(metric) ||
    previousMetric === metric ||
    payload.success !== true
  ) {
    return null;
  }
  return {
    platform,
    action: "ongoing_metric_change",
    source,
    previousMetric,
    metric,
    success: true,
  };
}

export function buildShareImageGenerateUsageLog(payload = {}) {
  const platform = normalizeTextValue(payload.platform);
  const source = normalizeTextValue(payload.source);
  const itemCount = Number(payload.itemCount);
  if (
    !(USAGE_LOG_PLATFORMS.has(platform) || (source === "ranks" && platform === "cv")) ||
    !["ongoing", "ranks"].includes(source) ||
    !Number.isSafeInteger(itemCount) ||
    itemCount < 1 ||
    itemCount > 100_000 ||
    typeof payload.isRetry !== "boolean" ||
    payload.success !== true
  ) {
    return null;
  }

  const entry = {
    platform,
    action: "share_image_generate",
    source,
    itemCount,
    isRetry: payload.isRetry,
    success: true,
  };
  if (source === "ongoing") {
    const metric = normalizeTextValue(payload.metric);
    if (!ONGOING_USAGE_METRICS.has(metric)) return null;
    entry.metric = metric;
  } else {
    const categoryKey = normalizeTextValue(payload.categoryKey).slice(0, 80);
    const rankKey = normalizeTextValue(payload.rankKey).slice(0, 80);
    if (!categoryKey || !rankKey) return null;
    entry.categoryKey = categoryKey;
    entry.rankKey = rankKey;
  }
  return entry;
}

export function buildCvProfileOpenUsageLog(payload = {}) {
  const requestedAction = normalizeTextValue(payload.action);
  if (!["cv_profile_open", "cv_rank_open_profile"].includes(requestedAction)) {
    return null;
  }

  const cvName = normalizeTextValue(payload.cvName).slice(0, 200);
  const requestedSource = normalizeTextValue(payload.source).slice(0, 40);
  const source = ["search", "search_suggestion"].includes(requestedSource)
    ? requestedSource
    : ["home", "ranks"].includes(requestedSource)
      ? "ranks"
      : "";
  const platform = normalizeTextValue(payload.platform);
  if (
    !cvName ||
    !source ||
    (source === "ranks" && !["missevan", "manbo", "cv"].includes(platform))
  ) {
    return null;
  }

  const rankKey = normalizeTextValue(payload.rankKey).slice(0, 80);
  return {
    action: "cv_profile_open",
    cvName,
    source,
    ...(source === "ranks" ? {
      platform,
      ...(rankKey ? { rankKey } : {}),
    } : {}),
    success: true,
  };
}

export function buildTrendOpenUsageLog(payload = {}) {
  const platform = normalizeTextValue(payload.platform);
  const dramaId = normalizeTextValue(payload.dramaId ?? payload.id).slice(0, 80);
  const dramaName = normalizeTextValue(payload.dramaName).slice(0, 200);
  const source = normalizeTextValue(payload.source).slice(0, 40);
  const rankKey = normalizeTextValue(payload.rankKey).slice(0, 80);
  const isPeakSeriesTrend = platform === "missevan" && rankKey === "peak" && Boolean(dramaId);
  const isDramaTrend = ["missevan", "manbo"].includes(platform) && (isNumericId(dramaId) || isPeakSeriesTrend);
  const isCvTrend = platform === "cv" && ["cv", "cv-paid", "cv-series-count"].includes(rankKey) && Boolean(dramaId) && Boolean(dramaName);

  if (!isDramaTrend && !isCvTrend) {
    return null;
  }

  return {
    platform,
    action: "trend",
    dramaId,
    ...(dramaName ? { dramaName } : {}),
    ...(source ? { source } : {}),
    ...(rankKey ? { rankKey } : {}),
    success: true,
  };
}

function normalizeStringIds(values, limit = 200) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((item) => String(item ?? "").trim())
        .filter((item) => /^\d+$/.test(item))
    )
  ).slice(0, limit);
}

function isNumericId(value) {
  return /^\d+$/.test(String(value ?? "").trim());
}

const CHINESE_DIGIT_MAP = {
  ["\u96f6"]: 0,
  ["\u4e00"]: 1,
  ["\u4e8c"]: 2,
  ["\u4e24"]: 2,
  ["\u4e09"]: 3,
  ["\u56db"]: 4,
  ["\u4e94"]: 5,
  ["\u516d"]: 6,
  ["\u4e03"]: 7,
  ["\u516b"]: 8,
  ["\u4e5d"]: 9,
};

function parseChineseInteger(raw) {
  const text = String(raw ?? "").trim();
  if (!text) {
    return null;
  }

  if (/^\d+$/.test(text)) {
    return Number(text);
  }

  if (text === "\u5341") {
    return 10;
  }

  let total = 0;
  let section = 0;
  let current = 0;

  for (const char of text) {
    if (char in CHINESE_DIGIT_MAP) {
      current = CHINESE_DIGIT_MAP[char];
      continue;
    }

    if (char === "\u5341") {
      section += (current || 1) * 10;
      current = 0;
      continue;
    }

    if (char === "\u767e") {
      section += (current || 1) * 100;
      current = 0;
      continue;
    }

    if (char === "\u5343") {
      section += (current || 1) * 1000;
      current = 0;
      continue;
    }

    if (char === "\u4e07") {
      total += (section + current || 1) * 10000;
      section = 0;
      current = 0;
      continue;
    }

    return null;
  }

  const value = total + section + current;
  return Number.isFinite(value) && value > 0 ? value : null;
}

function extractManboFreeMainCount(text) {
  const match = String(text ?? "").match(
    /\u524d\s*([0-9\u96f6\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343\u4e07]+)\s*[\u96c6\u671f][^\uff0c\u3002\n]{0,12}\u514d\u8d39/u
  );
  return match ? parseChineseInteger(match[1]) : null;
}

function inferManboEpisodeNeedPay(set, dramaMeta) {
  void dramaMeta;

  return (
    Number(set?.payType ?? set?.setPayType ?? 0) === 1 ||
    Number(set?.vipFree ?? 0) === 1 ||
    Number(set?.price ?? 0) > 0 ||
    Number(set?.memberPrice ?? 0) > 0
  ) ? 1 : 0;
}

function normalizeRawInputItems(items) {
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      if (typeof item === "string") {
        return { raw: item.trim() };
      }

      if (item && typeof item === "object") {
        return {
          raw: String(item.raw ?? "").trim(),
          resolvedShareData:
            item.resolvedShareData && typeof item.resolvedShareData === "object"
              ? item.resolvedShareData
              : null,
        };
      }

      return { raw: "" };
    })
    .filter((item) => item.raw)
    .slice(0, 200);
}

function normalizeTextValue(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeStringArray(values, limit = 100) {
  const seen = new Set();
  return (Array.isArray(values) ? values : [])
    .map((item) => normalizeTextValue(item))
    .filter((item) => {
      if (!item || seen.has(item)) {
        return false;
      }
      seen.add(item);
      return true;
    })
    .slice(0, limit);
}

function normalizeNumericArray(values, limit = 100) {
  const seen = new Set();
  return (Array.isArray(values) ? values : [])
    .map((item) => Number(item))
    .filter((item) => {
      if (!Number.isFinite(item) || item <= 0 || seen.has(item)) {
        return false;
      }
      seen.add(item);
      return true;
    })
    .slice(0, limit);
}

function normalizeStringIdArray(values, limit = 1000) {
  const seen = new Set();
  return (Array.isArray(values) ? values : [])
    .map((item) => String(item ?? "").trim())
    .filter((item) => {
      if (!/^\d+$/.test(item) || seen.has(item)) {
        return false;
      }
      seen.add(item);
      return true;
    })
    .slice(0, limit);
}

function normalizeStringMap(mapLike) {
  const result = {};
  if (!mapLike || typeof mapLike !== "object") {
    return result;
  }
  Object.entries(mapLike).forEach(([key, value]) => {
    const normalizedKey = String(key ?? "").trim();
    const normalizedValue = normalizeTextValue(value);
    if (normalizedKey && normalizedValue) {
      result[normalizedKey] = normalizedValue;
    }
  });
  return result;
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function createEmptyManboInfoSnapshot() {
  return {
    version: 1,
    updatedAt: 0,
    records: [],
  };
}

function createEmptyMissevanInfoSnapshot() {
  return {};
}

function createEmptyCvInfoSnapshot() {
  return {
    schemaVersion: 1,
    updatedAt: 0,
    records: [],
    diagnostics: {
      duplicatePlatformIdCount: 0,
      duplicatePlatformIds: [],
      invalidIdCount: 0,
      noIdRecordCount: 0,
    },
  };
}

function createEmptyNewDramaIdsSnapshot() {
  return {
    manbo: [],
    missevan: [],
  };
}

function getInfoStore(platform) {
  return platform === "manbo" ? manboInfoStore : missevanInfoStore;
}

let cvCatalogCache = {
  missevanRecords: null,
  manboRecords: null,
  cvInfoRecords: null,
  catalog: [],
};

function getCvCatalog({
  missevanRecords = missevanInfoStore.records,
  manboRecords = manboInfoStore.records,
  cvInfoRecords = cvInfoStore.records,
} = {}) {
  if (
    cvCatalogCache.missevanRecords === missevanRecords &&
    cvCatalogCache.manboRecords === manboRecords &&
    cvCatalogCache.cvInfoRecords === cvInfoRecords
  ) {
    return cvCatalogCache.catalog;
  }
  const catalog = buildCvCatalog({
    missevanRecords,
    manboRecords,
    cvInfoRecords,
  });
  cvCatalogCache = {
    missevanRecords,
    manboRecords,
    cvInfoRecords,
    catalog,
  };
  return catalog;
}

function buildEmptyCvSearchResult(keyword = "") {
  return {
    success: false,
    results: [],
    meta: {
      keyword: normalizeTextValue(keyword),
      matchedCount: 0,
      exactMatch: false,
      source: "library_only",
    },
  };
}

function buildCvSearchResult(keyword, offset = 0) {
  if (Number(offset) > 0) {
    return buildEmptyCvSearchResult(keyword);
  }
  const result = searchCvCatalog(getCvCatalog(), keyword, 10);
  return {
    success: result.results.length > 0,
    results: result.results,
    meta: {
      keyword: normalizeTextValue(keyword),
      matchedCount: result.matchedCount,
      exactMatch: result.exactMatch,
      source: "library_only",
    },
  };
}

export function hasCvProfileLibraryData(missevanRecords, manboRecords) {
  return (
    Array.isArray(missevanRecords) &&
    missevanRecords.length > 0 &&
    Array.isArray(manboRecords) &&
    manboRecords.length > 0
  );
}

function normalizeNewDramaIdsSnapshot(snapshot) {
  const nextSnapshot =
    snapshot && typeof snapshot === "object"
      ? snapshot
      : createEmptyNewDramaIdsSnapshot();
  return {
    manbo: normalizeStringIdArray(nextSnapshot.manbo, 5000),
    missevan: normalizeStringIdArray(nextSnapshot.missevan, 5000),
  };
}

async function readJsonFileIfExists(filePath) {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return JSON.parse(content);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export function normalizeManboLibraryRecord(record) {
  const dramaId = String(record?.dramaId ?? "").trim();
  if (!isNumericId(dramaId)) {
    return null;
  }

  const name = normalizeTextValue(record?.name);
  const aliases = getDramaSearchAliases(record);
  const normalizePositionalStrings = (values) =>
    (Array.isArray(values) ? values : [])
      .map((item) => normalizeTextValue(item))
      .slice(0, 20);
  const mainCvNicknames = normalizePositionalStrings(record?.mainCvNicknames);
  const mainCvNames = normalizePositionalStrings(record?.mainCvNames);
  const mainCvRoleNames = normalizePositionalStrings(record?.mainCvRoleNames);
  const seriesTitle = normalizeTextValue(record?.seriesTitle);
  const author = normalizeTextValue(record?.author);
  return {
    dramaId,
    name,
    normalizedName: normalizeSearchText(record?.normalizedName || name),
    aliases,
    cover: normalizeTextValue(record?.cover),
    needpay: Boolean(record?.needpay),
    vipFree: Number(record?.vipFree ?? 0) === 1,
    mainCvNicknames,
    mainCvNames,
    catalog: normalizeOptionalFiniteNumber(record?.catalog),
    createTime: normalizeTextValue(record?.createTime),
    catalogName: normalizeTextValue(record?.catalogName),
    type: normalizeOptionalFiniteNumber(record?.type),
    genre: normalizeTextValue(record?.genre),
    mainCvIds: (Array.isArray(record?.mainCvIds) ? record.mainCvIds : [])
      .map(normalizeCvPlatformId)
      .slice(0, 20),
    mainCvRoleNames,
    seriesTitle,
    author,
    searchPinyinTokens: buildCombinedPinyinSearchTokens([
      name,
      aliases,
      mainCvNicknames,
      mainCvNames,
      mainCvRoleNames,
      seriesTitle,
      author,
    ]),
    searchPinyinUnits: buildCombinedPinyinSearchUnits([
      stripSearchSeasonSuffix(name),
      aliases,
      mainCvNicknames,
      mainCvNames,
      mainCvRoleNames,
      stripSearchSeasonSuffix(seriesTitle),
      author,
    ]),
  };
}

const RANK_CATEGORY_CONFIG = Object.freeze({
  missevan: [
    {
      key: "new",
      label: "新品榜",
      ranks: [
        { key: "new_daily", label: "日榜" },
        { key: "new_weekly", label: "周榜" },
      ],
    },
    {
      key: "popular",
      label: "人气榜",
      ranks: [
        { key: "popular_weekly", label: "周榜" },
        { key: "popular_monthly", label: "月榜" },
      ],
    },
    {
      key: "bestseller",
      label: "畅销榜",
      ranks: [
        { key: "bestseller_weekly", label: "周榜" },
        { key: "bestseller_monthly", label: "月榜" },
      ],
    },
    {
      key: "peak",
      label: "巅峰榜",
      ranks: [{ key: "peak", label: "巅峰榜" }],
    },
  ],
  manbo: [
    {
      key: "hot",
      label: "热播榜",
      ranks: [{ key: "hot", label: "热播榜" }],
    },
    {
      key: "box_office",
      label: "票房榜",
      ranks: [
        { key: "box_office_total", label: "总榜" },
        { key: "box_office_member", label: "会员剧" },
        { key: "box_office_paid", label: "付费剧" },
      ],
    },
    {
      key: "diamond",
      label: "钻石榜",
      ranks: [{ key: "diamond_monthly", label: "月榜" }],
    },
    {
      key: "peak",
      label: "巅峰榜",
      ranks: [{ key: "peak", label: "巅峰榜" }],
    },
  ],
});

function normalizeRankNumber(value) {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : null;
}

function getRankPosition(item, index) {
  const value = item?.position;
  const position = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(position) && position > 0 ? position : index + 1;
}

function buildRankPaidIdMetric(value) {
  if (isSkippedDanmakuMetricValue(value)) {
    return { danmaku_uid_count: null, danmaku_uid_count_skipped: true };
  }
  return { danmaku_uid_count: normalizeOptionalFiniteNumber(value) };
}

function normalizeRankCatalogName(drama) {
  const catalogName = normalizeTextValue(
    drama?.catalogName ??
      drama?.catalog_name ??
      drama?.categoryName ??
      drama?.category_name
  );
  if (catalogName === "有声书") {
    return "有声剧";
  }
  return ["广播剧", "有声剧", "有声漫"].includes(catalogName) ? catalogName : "";
}

function getRankContentTypeLabel(drama) {
  return normalizeRankCatalogName(drama);
}

function getRankPaymentLabel(drama) {
  const payStatus = normalizeTextValue(
    drama?.payStatus ?? drama?.paystatus ?? drama?.pay_status
  );
  if (["免费", "付费", "会员"].includes(payStatus)) {
    return payStatus;
  }
  const paymentLabel = normalizeTextValue(drama?.payment_label);
  if (["免费", "付费", "会员"].includes(paymentLabel)) {
    return paymentLabel;
  }
  if (drama?.isVIP === true || drama?.is_member === true) {
    return "会员";
  }
  return "";
}

function getMissevanPeakSeriesRecord(peakTrendSnapshot, seriesName) {
  const normalizedName = normalizeTextValue(seriesName);
  const series = peakTrendSnapshot?.series && typeof peakTrendSnapshot.series === "object"
    ? peakTrendSnapshot.series
    : {};
  if (!normalizedName) {
    return null;
  }
  if (series[normalizedName] && typeof series[normalizedName] === "object") {
    return series[normalizedName];
  }
  return Object.values(series).find((record) =>
    record && typeof record === "object" && normalizeTextValue(record.name) === normalizedName
  ) || null;
}

function normalizeDramaCardUsageAction(value) {
  const action = normalizeTextValue(value);
  return [
    "ranks_open_search_result",
    "ongoing_open_search_result",
    "cv_profile_open_search_result",
    "search_suggestion_open_search_result",
  ].includes(action)
    ? action
    : "manual_import";
}

function buildMissevanRankCard(rankKey, item, index, dramas, peakTrendSnapshot = null) {
  if (rankKey === "peak") {
    const name = normalizeTextValue(item?.name);
    if (!name) {
      return null;
    }
    const dramaIds = normalizeStringIds(item?.dramaIds, 100);
    const mainCvs = normalizeStringArray(item?.cvs, 20);
    const peakSeriesRecord = getMissevanPeakSeriesRecord(peakTrendSnapshot, name);
    return {
      rank: getRankPosition(item, index),
      name,
      cover: normalizeTextValue(item?.cover),
      view_count: normalizeRankNumber(item?.view_count) ?? 0,
      daily_view_delta: getPeakSeriesDailyViewDelta(peakSeriesRecord),
      drama_ids: dramaIds,
      main_cvs: mainCvs,
      main_cv_text: buildMainCvText(mainCvs),
      platform: "missevan",
      type: "peak",
    };
  }

  const dramaId = String((typeof item === "object" ? item?.dramaId : item) ?? "").trim();
  if (!isNumericId(dramaId)) {
    return null;
  }

  const drama = dramas?.[dramaId];
  if (!drama || typeof drama !== "object") {
    return null;
  }

  const mainCvs = normalizeStringArray(drama.maincvs, 20);
  const rankCatalogName = normalizeRankCatalogName({
    ...drama,
    catalogName: normalizeTextValue(item?.catalogName) || drama.catalogName,
  });

  return {
    rank: getRankPosition(item, index),
    id: Number(dramaId),
    name: normalizeTextValue(drama.name),
    cover: normalizeTextValue(drama.cover),
    view_count: normalizeRankNumber(drama.view_count) ?? 0,
    subscription_num: normalizeRankNumber(drama.subscription_num),
    reward_num: normalizeRankNumber(drama.reward_num),
    reward_total: normalizeRankNumber(drama.reward_total),
    updated_at: normalizeTextValue(drama.updated_at),
    is_member: drama.isVIP === true,
    payment_label: getRankPaymentLabel({
      ...drama,
      isVIP: item?.isVIP ?? drama.isVIP,
      payStatus: item?.payStatus ?? drama.payStatus,
    }),
    content_type_label: getRankContentTypeLabel({
      ...drama,
      catalogName: normalizeTextValue(item?.catalogName) || drama.catalogName,
    }),
    catalogName: rankCatalogName,
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    platform: "missevan",
    type: "drama",
    ...buildRankPaidIdMetric(drama.danmaku_uid_count),
  };
}

function buildManboRankCard(rankKey, rank, item, index, dramas) {
  const dramaId = String(item?.dramaId ?? "").trim();
  if (!isNumericId(dramaId)) {
    return null;
  }

  const drama = dramas?.[dramaId];
  if (!drama || typeof drama !== "object") {
    return null;
  }

  const unitName = normalizeTextValue(rank?.unitName || "排行值");
  const rankValue =
    item?.diamondValue != null
      ? normalizeRankNumber(item.diamondValue)
      : normalizeRankNumber(item?.hotValue);
  const mainCvs = normalizeStringArray(drama.maincvs, 20);

  const rankCatalogName = normalizeRankCatalogName({
    ...drama,
    catalogName: normalizeTextValue(item?.catalogName) || drama.catalogName,
  });

  return {
    rank: getRankPosition(item, index),
    id: dramaId,
    name: normalizeTextValue(drama.name),
    cover: normalizeTextValue(drama.cover),
    view_count: normalizeRankNumber(drama.view_count) ?? 0,
    subscription_num: normalizeRankNumber(drama.favorite_count),
    pay_count: normalizeRankNumber(drama.pay_count),
    diamond_value: normalizeRankNumber(drama.diamond_value),
    updated_at: normalizeTextValue(drama.updated_at),
    is_member: drama.isVIP === true,
    payment_label: getRankPaymentLabel({
      ...drama,
      isVIP: item?.isVIP ?? drama.isVIP,
      payStatus: item?.payStatus ?? drama.payStatus,
    }),
    content_type_label: getRankContentTypeLabel({
      ...drama,
      catalogName: normalizeTextValue(item?.catalogName) || drama.catalogName,
    }),
    catalogName: rankCatalogName,
    rank_value_label: unitName,
    rank_value: rankValue,
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    platform: "manbo",
    ...(rankKey !== "peak" ? buildRankPaidIdMetric(drama.danmaku_uid_count) : {}),
  };
}

function buildNormalizedRank(rankKey, rankConfig, rank, platformPayload, platform, peakTrendSnapshot = null) {
  if (!rank || typeof rank !== "object") {
    return null;
  }

  const sourceItems = Array.isArray(rank.items) ? rank.items : [];
  const dramas =
    platformPayload?.dramas && typeof platformPayload.dramas === "object"
      ? platformPayload.dramas
      : {};
  const items = sourceItems
    .map((item, index) =>
      platform === "missevan"
        ? buildMissevanRankCard(rankKey, item, index, dramas, peakTrendSnapshot)
        : buildManboRankCard(rankKey, rank, item, index, dramas)
    )
    .filter(Boolean);

  return {
    key: rankKey,
    label: rankConfig.label,
    name: normalizeTextValue(rank.name || rankConfig.label),
    fetchedAt: normalizeTextValue(rank.fetched_at),
    unitName: normalizeTextValue(rank.unitName),
    items,
  };
}

function normalizeCvRankWork(work, platform) {
  if (!work || typeof work !== "object") {
    return null;
  }

  const dramaId = normalizeTextValue(work.dramaId ?? work.id);
  const title = normalizeTextValue(work.title ?? work.name);
  if (!["missevan", "manbo"].includes(platform) || !isNumericId(dramaId) || !title) {
    return null;
  }

  return {
    platform,
    dramaId,
    title,
    cover: normalizeTextValue(work.cover),
    mainCvs: normalizeStringArray(work.mainCvs ?? work.main_cvs, 20),
    viewCount: normalizeRankNumber(work.viewCount ?? work.view_count),
    isPaid: work.isPaid === true || work.is_paid === true,
  };
}

function getPlaybackRankWorkRefs(row, scope) {
  const works = Array.isArray(row.works) ? row.works : [];
  return works.map((work) => ({
    platform: scope === "combined" ? work?.platform : scope,
    dramaId: work?.dramaId ?? work?.id,
  }));
}

function getLaborRankWorkRefs(row, scope) {
  const groups = Array.isArray(row.works) ? row.works : [];
  const platforms = scope === "combined" ? ["missevan", "manbo"] : [scope];
  return platforms.flatMap((platform) => groups.flatMap((group) => {
    const ids = scope === "combined" ? group?.dramaIds?.[platform] : group?.dramaIds;
    return Array.isArray(ids) ? ids.map((dramaId) => ({ platform, dramaId })) : [];
  }));
}

function normalizeCvRankItem(item, index, platform, options = {}) {
  if (!item || typeof item !== "object") {
    return null;
  }

  const cvName = normalizeTextValue(item.cvName ?? item.name);
  if (!cvName) {
    return null;
  }

  const rawWorks = Array.isArray(item.works) ? item.works : [];
  const workRefs = getPlaybackRankWorkRefs(item, platform);
  const cvKey = normalizeCvKey(item.cvKey);
  const works = attachCvSeries(rawWorks
    .map((work, index) => normalizeCvRankWork(work, workRefs[index].platform))
    .filter(Boolean), options.seriesIndex);
  const series = groupCvSeries(works);
  const explicitWorkCount = normalizeRankNumber(item.workCount ?? item.work_count);
  const itemGeneratedAt = normalizeTextValue(item.generated_at ?? item.generatedAt);
  const scope = options.scope === "paid" ? "paid" : "total";

  return {
    rank: normalizeRankNumber(item.rank) ?? index + 1,
    cvName,
    ...(cvKey ? { cvKey } : {}),
    avatar: normalizeTextValue(item.avatar),
    totalViewCount: normalizeRankNumber(item.totalViewCount ?? item.total_view_count) ?? 0,
    workCount: explicitWorkCount ?? works.length,
    topWorks: works.slice(0, 3),
    seriesCount: series.length,
    series,
    topSeries: series.slice(0, 3),
    works,
    trendKind: "cv",
    trendScope: scope,
    playbackDelta: buildCvTrendWeeklyDelta({
      cvName: cvKey,
      platform,
      scope,
      trendSnapshots: options.cvTrendSnapshots,
      date: options.currentSnapshotDate,
      requiredPlatforms: workRefs.map((work) => work.platform),
      currentGeneratedAt: options.currentSnapshotGeneratedAt || itemGeneratedAt,
      publicationId: options.publicationId,
    }),
  };
}

function buildNormalizedCvRank(cvSnapshot, platform, options = {}) {
  const scope = options.scope === "paid" ? "paid" : "total";
  const sourceKey = scope === "paid" ? "paidRankings" : "rankings";
  const fetchedAt = normalizeTextValue(cvSnapshot?.generated_at ?? cvSnapshot?.generatedAt);
  const rankings = Array.isArray(cvSnapshot?.[sourceKey]?.[platform])
    ? cvSnapshot[sourceKey][platform]
    : [];
  const items = rankings
    .map((item, index) =>
      normalizeCvRankItem(item, index, platform, {
        ...options,
        currentSnapshotDate: cvSnapshot?.date || fetchedAt.slice(0, 10),
        currentSnapshotGeneratedAt: fetchedAt,
        publicationId: cvSnapshot?.publicationId,
      })
    )
    .filter(Boolean);

  if (!items.length) {
    return null;
  }

  return {
    key: scope === "paid" ? "cv-paid" : "cv",
    label: scope === "paid" ? "付费榜" : "总榜",
    name: scope === "paid" ? "CV付费榜" : "CV总榜",
    fetchedAt,
    unitName: scope === "paid" ? "付费剧播放量" : "总播放量",
    items,
  };
}

function buildNormalizedCvSeriesCountRank(cvSnapshot, platform, options = {}) {
  if (!cvSnapshot) return null;
  const meta = cvSnapshot.seriesCountMeta?.[platform] || {};
  const playbackSnapshotAt = normalizeTextValue(cvSnapshot.generated_at ?? cvSnapshot.generatedAt);
  const playbackSnapshotDate = normalizeTextValue(cvSnapshot.date) || playbackSnapshotAt.slice(0, 10);
  const rankings = Array.isArray(cvSnapshot.seriesCountRankings?.[platform])
    ? cvSnapshot.seriesCountRankings[platform] : [];
  const items = filterItemsByRank(rankings, 30).map((item) => {
    const cvName = normalizeTextValue(item?.cvName);
    const seriesCount = normalizeRankNumber(item?.seriesCount);
    if (!cvName || item.seriesCount == null || !Number.isInteger(seriesCount) || seriesCount < 0) return null;
    const cvKey = normalizeCvKey(item.cvKey);
    const trendSnapshots = options.cvTrendSnapshots;
    const playback = getCvRankPlayback(cvKey, platform, trendSnapshots, playbackSnapshotAt, playbackSnapshotDate, cvSnapshot.publicationId);
    const details = playback?.works || new Map();
    const works = (Array.isArray(item.works) ? item.works : []).flatMap((group) =>
      (Array.isArray(group.dramaIds) ? group.dramaIds : []).map((rawId) => {
        const id = normalizeTextValue(rawId);
        const stored = options.cvWorkMetadata?.[platform]?.get(id);
        const detail = details.get(id);
        const work = normalizeCvRankWork({
          dramaId: id,
          title: detail?.title || detail?.name || stored?.title || stored?.name || group.title,
          cover: detail?.cover || stored?.cover,
          viewCount: detail?.viewCount ?? detail?.view_count,
          mainCvs: detail?.mainCvs || detail?.main_cvs || (platform === "missevan"
            ? getMissevanMainCvNames({ maincvs: stored?.maincvs || [], cvnames: stored?.cvnames || {} })
            : getManboMainCvNames(stored || {})),
          isPaid: detail?.isPaid ?? detail?.is_paid ?? stored?.needpay,
        }, platform);
        return work ? { ...work, seriesId: `${platform}:${group.seriesKey}`, seriesTitle: group.title } : null;
      }).filter(Boolean)
    );
    const series = groupCvSeries(works, { requireCompletePlayback: true });
    return {
      rank: Number(item.rank),
      cvName,
      ...(cvKey ? { cvKey } : {}),
      avatar: normalizeTextValue(item.avatar || playback?.avatar),
      seriesCount,
      workCount: works.length,
      totalViewCount: playback?.total ?? null,
      playbackDate: playback?.total != null ? playbackSnapshotDate : "",
      ...(playback?.total != null ? {
        playbackDelta: buildCvTrendWeeklyDelta({
          cvName: cvKey, platform, scope: "total",
          trendSnapshots, date: playbackSnapshotDate,
          currentGeneratedAt: playbackSnapshotAt,
          publicationId: cvSnapshot.publicationId,
        }),
      } : {}),
      works, series, topWorks: works.slice(0, 3),
      topSeries: series.filter((group) => Number.isFinite(group.playCount)).slice(0, 3),
    };
  }).filter(Boolean);
  return {
    key: "cv-series-count", label: "勤劳榜", name: "CV勤劳榜", unitName: "系列总数",
    fetchedAt: normalizeTextValue(meta.generated_at),
    sourceVersions: meta.sourceVersions || {},
    items: sortRankTiesByPlayback(items),
  };
}

// For published cross-platform groups, keep the producer's series identity and
// only enrich the individual releases from the platform catalogs.
function normalizePublishedCvSeries(groups, options, getReleases, requireCompletePlayback) {
  const series = [];
  for (const group of Array.isArray(groups) ? groups : []) {
    const id = normalizeTextValue(group?.seriesKey);
    const title = normalizeTextValue(group?.title);
    if (!id || !title) continue;
    const works = getReleases(group).map((release) => {
      const platform = release?.platform;
      const dramaId = normalizeTextValue(release?.dramaId);
      const stored = options.cvWorkMetadata?.[platform]?.get(dramaId);
      const work = normalizeCvRankWork({
        dramaId,
        title: release?.title || stored?.title || stored?.name || title,
        cover: stored?.cover,
        viewCount: release?.viewCount,
        mainCvs: platform === "missevan"
          ? getMissevanMainCvNames({ maincvs: stored?.maincvs || [], cvnames: stored?.cvnames || {} })
          : getManboMainCvNames(stored || {}),
        isPaid: stored?.needpay,
      }, platform);
      return work ? { ...work, seriesId: id, seriesTitle: title } : null;
    }).filter(Boolean);
    if (!works.length) continue;
    const counts = works.map((work) => work.viewCount).filter(Number.isFinite);
    series.push({
      id,
      title,
      playCount: counts.length && (!requireCompletePlayback || counts.length === works.length)
        ? counts.reduce((total, count) => total + count, 0) : null,
      works: works.sort((left, right) => (right.viewCount ?? -1) - (left.viewCount ?? -1)),
    });
  }
  return series.sort((left, right) => (right.playCount ?? -1) - (left.playCount ?? -1));
}

function getCvRankPlayback(cvKey, platform, trendSnapshots, fetchedAt, date, publicationId) {
  const trend = trendSnapshots?.[platform];
  const record = findCvTrendRecord(trend, cvKey);
  const sample = record?.samples?.[date];
  if (!matchesCvTrendPublication(trendSnapshots, publicationId) ||
    !matchesCvRankSample(sample, fetchedAt, publicationId)) return null;
  const works = Date.parse(trend.updated_at) === Date.parse(fetchedAt) && Array.isArray(record.works)
    ? record.works : [];
  return {
    total: sample.metrics?.totalViewCount == null ? null : normalizeRankNumber(sample.metrics.totalViewCount),
    avatar: record.avatar,
    works: new Map(works.filter((work) => !work?.platform || work.platform === platform)
      .map((work) => [normalizeTextValue(work?.dramaId ?? work?.id), work])),
  };
}

function matchesCvRankSample(sample, fetchedAt, publicationId) {
  return Boolean(publicationId && sample?.publicationId === publicationId &&
    Date.parse(sample.generated_at ?? sample.generatedAt) === Date.parse(fetchedAt));
}

function getCombinedLaborPlayback(cvKey, workRefs, trendSnapshots, fetchedAt, sampleDate, publicationId) {
  const platforms = [...new Set(workRefs.map((work) => work.platform))];
  const byPlatform = Object.fromEntries(platforms.map((platform) => [
    platform, getCvRankPlayback(cvKey, platform, trendSnapshots, fetchedAt, sampleDate, publicationId),
  ]));
  const totals = platforms.map((platform) => byPlatform[platform]?.total);
  return {
    byPlatform,
    platform: platforms.length === 1 ? platforms[0] : "combined",
    total: totals.length && totals.every(Number.isFinite) ? totals.reduce((sum, value) => sum + value, 0) : null,
  };
}

function normalizePublishedCvSeriesRankItem(row, options, isPartner, fetchedAt, sampleDate) {
  const rank = normalizeRankNumber(row?.rank);
  const count = row?.[isPartner ? "workCount" : "seriesCount"];
  const cvs = (Array.isArray(row?.cvs) ? row.cvs : []).map((cv) => ({
    cvName: normalizeTextValue(cv?.cvName),
    ...(normalizeCvKey(cv?.cvKey) ? { cvKey: cv.cvKey } : {}),
    avatar: normalizeTextValue(cv?.avatar),
  }));
  const cvName = normalizeTextValue(row?.cvName);
  const cvKey = normalizeCvKey(row?.cvKey);
  if (!Number.isInteger(rank) || rank < 1 || !Number.isInteger(count) || count < 0 ||
    (isPartner ? cvs.length !== 2 || cvs.some((cv) => !cv.cvName) : !cvName)) return null;
  const workRefs = isPartner ? [] : getLaborRankWorkRefs(row, "combined");
  const trendSnapshots = options.cvTrendSnapshots;
  const playback = isPartner ? null : getCombinedLaborPlayback(
    cvKey, workRefs, trendSnapshots, fetchedAt, sampleDate, options.publicationId
  );
  const series = normalizePublishedCvSeries(row.works, options, (group) => {
    if (isPartner) return Array.isArray(group.releases) ? group.releases : [];
    return ["missevan", "manbo"].flatMap((platform) => {
      const ids = group.dramaIds?.[platform];
      return Array.isArray(ids) ? ids.map((dramaId) => {
        const detail = playback.byPlatform[platform]?.works.get(normalizeTextValue(dramaId));
        return { platform, dramaId, title: detail?.title, viewCount: detail?.viewCount };
      }) : [];
    });
  }, !isPartner);
  const works = series.flatMap((group) => group.works);
  const topSeries = (isPartner ? series : series.filter((group) => Number.isFinite(group.playCount)))
    .slice(0, 3);
  return {
    rank,
    ...(isPartner ? { cvs } : { cvName, ...(cvKey ? { cvKey } : {}), avatar: normalizeTextValue(row.avatar), playbackPlatform: playback.platform }),
    seriesCount: count,
    workCount: isPartner ? count : works.length,
    totalViewCount: playback ? playback.total
      : row.totalViewCount == null ? null : normalizeRankNumber(row.totalViewCount),
    series,
    topSeries,
    works,
    ...(playback?.total != null ? {
      playbackDelta: buildCvTrendWeeklyDelta({
        cvName: cvKey, platform: playback.platform, scope: "total", date: sampleDate,
        trendSnapshots, currentGeneratedAt: fetchedAt,
        requiredPlatforms: workRefs.map((work) => work.platform),
        publicationId: options.publicationId,
      }),
    } : {}),
    topWorks: works.slice(0, 3),
  };
}

const CV_RANK_CATEGORIES = [
  { key: "total", label: "总榜", source: "rankings", legacyKey: "cv", unit: "总播放量", names: { combined: "播放总榜", missevan: "猫耳播放榜", manbo: "漫播播放榜" } },
  { key: "paid", label: "付费榜", source: "paidRankings", legacyKey: "cv-paid", unit: "付费剧播放量", names: { combined: "付费总榜", missevan: "猫耳付费榜", manbo: "漫播付费榜" } },
  { key: "labor", label: "勤劳榜", source: "seriesCountRankings", legacyKey: "cv-series-count", unit: "系列总数", names: { combined: "勤劳总榜", missevan: "猫耳勤劳榜", manbo: "漫播勤劳榜" } },
  { key: "partner", label: "搭档榜", source: "partnerRankings", legacyKey: "", unit: "", names: { workCount: "搭档次数榜", viewCount: "搭档播放榜" } },
];

function buildCvRankPlatform(snapshot, legacyPlatforms, options) {
  const fetchedAt = normalizeTextValue(snapshot?.generated_at ?? snapshot?.generatedAt);
  const sampleDate = normalizeTextValue(snapshot?.date) || fetchedAt.slice(0, 10);
  const rankOptions = { ...options, publicationId: snapshot?.publicationId };
  const categories = CV_RANK_CATEGORIES.map(({ key, label, source, legacyKey, unit, names }) => {
    const isPartner = key === "partner";
    const scopes = isPartner
      ? [["workCount", "次数"], ["viewCount", "播放"]]
      : [["combined", "合计"], ["missevan", "猫耳"], ["manbo", "漫播"]];
    const ranks = scopes.map(([scope, scopeLabel]) => {
      const rows = snapshot?.[source]?.[scope];
      const available = Array.isArray(rows);
      const sourcePlatform = scope === "missevan" || scope === "manbo" ? scope : "";
      const legacyRank = legacyPlatforms[sourcePlatform]?.categories
        ?.find((category) => category.key === "cv")?.ranks.find((rank) => rank.key === legacyKey);
      let items = legacyRank?.items || [];
      if (available && !sourcePlatform) {
        items = rows.map((row, index) => isPartner || key === "labor"
          ? normalizePublishedCvSeriesRankItem(row, rankOptions, isPartner, fetchedAt, sampleDate)
          : normalizeCvRankItem(row, index, "combined", {
            ...rankOptions, scope: key, currentSnapshotDate: sampleDate, currentSnapshotGeneratedAt: fetchedAt,
          })).filter(Boolean);
      }
      if ((!sourcePlatform && key === "labor") || (isPartner && scope === "workCount")) {
        items = sortRankTiesByPlayback(items);
      }
      return {
        ...legacyRank,
        key: scope,
        label: scopeLabel,
        name: names[scope],
        unitName: isPartner ? (scope === "workCount" ? "合作系列数" : "总播放量") : unit,
        rankKind: key,
        sourcePlatform,
        fetchedAt: available ? (key === "labor"
          ? normalizeTextValue(snapshot?.seriesCountMeta?.[scope]?.generated_at) || fetchedAt
          : fetchedAt) : "",
        available,
        items,
      };
    });
    return { key, label, ranks };
  });
  return { key: "cv", label: "CV", categories };
}

function buildNormalizedCvRankCategory(cvSnapshot, platform, cvTrendOptions = {}) {
  const ranks = [
    buildNormalizedCvRank(cvSnapshot, platform, {
      ...cvTrendOptions,
      scope: "total",
    }),
    buildNormalizedCvRank(cvSnapshot, platform, {
      ...cvTrendOptions,
      scope: "paid",
    }),
    buildNormalizedCvSeriesCountRank(cvSnapshot, platform, cvTrendOptions),
  ].filter(Boolean);

  if (!ranks.length) {
    return null;
  }

  return {
    key: "cv",
    label: "CV榜",
    ranks,
  };
}

const WEEKLY_GROWTH_PERIOD_CONFIG = Object.freeze([
  { sourceKey: "weekly", key: "growth_weekly", label: "周榜", name: "7日飙升榜" },
  { sourceKey: "fourWeek", key: "growth_monthly", label: "月榜", name: "4周飙升榜" },
]);

function normalizeWeeklyGrowthPeriod(period) {
  const startDate = normalizeTextValue(period?.startDate ?? period?.start_date);
  const endDate = normalizeTextValue(period?.endDate ?? period?.end_date);
  return startDate && endDate ? { startDate, endDate } : null;
}

function normalizeWeeklyGrowthRankItem(item, index, platform, coverMap = {}) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return null;
  }
  const dramaId = normalizeTextValue(item.dramaId ?? item.id);
  const title = normalizeTextValue(item.title ?? item.name);
  if (!isNumericId(dramaId) || !title) {
    return null;
  }
  const mainCvs = normalizeStringArray(item.mainCvs ?? item.main_cvs, 20);
  return {
    rank: normalizeRankNumber(item.rank) ?? index + 1,
    id: dramaId,
    name: title,
    cover: normalizeTextValue(item.cover) || normalizeTextValue(coverMap?.[dramaId]),
    view_count: normalizeRankNumber(item.viewCount ?? item.view_count) ?? 0,
    view_count_increase:
      normalizeRankNumber(item.viewCountIncrease ?? item.view_count_increase) ?? 0,
    payment_label: getRankPaymentLabel({ payStatus: item.payStatus ?? item.pay_status }),
    content_type_label: getRankContentTypeLabel({
      catalogName: item.catalogName ?? item.catalog_name,
    }),
    catalogName: normalizeRankCatalogName({
      catalogName: item.catalogName ?? item.catalog_name,
    }),
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    create_time: normalizeTextValue(item.createTime ?? item.create_time),
    is_new: item.isNew === true || item.is_new === true,
    new_reason: normalizeTextValue(item.newReason ?? item.new_reason),
    platform,
    type: "drama",
  };
}

function buildNormalizedWeeklyGrowthRank(
  weeklyGrowthSnapshot,
  platform,
  config,
  coverMap = {}
) {
  const sourceItems = weeklyGrowthSnapshot?.rankings?.[config.sourceKey]?.[platform];
  if (!Array.isArray(sourceItems)) {
    return null;
  }
  const statisticsPeriod = normalizeWeeklyGrowthPeriod(
    weeklyGrowthSnapshot?.statisticsPeriods?.[config.sourceKey]?.[platform]
  );
  return {
    key: config.key,
    label: config.label,
    name: config.name,
    fetchedAt: normalizeTextValue(
      weeklyGrowthSnapshot?.generated_at ?? weeklyGrowthSnapshot?.generatedAt
    ),
    unitName: "播放量增量",
    statisticsPeriod,
    items: sourceItems
      .map((item, index) =>
        normalizeWeeklyGrowthRankItem(item, index, platform, coverMap)
      )
      .filter(Boolean),
  };
}

function buildNormalizedWeeklyGrowthCategory(
  weeklyGrowthSnapshot,
  platform,
  coverMap = {}
) {
  const ranks = WEEKLY_GROWTH_PERIOD_CONFIG
    .map((config) =>
      buildNormalizedWeeklyGrowthRank(weeklyGrowthSnapshot, platform, config, coverMap)
    )
    .filter(Boolean);
  return ranks.length
    ? {
        key: "growth",
        label: "飙升榜",
        ranks,
      }
    : null;
}

function buildCvRanksSummary(cvSnapshot) {
  return {
    updatedAt: normalizeTextValue(cvSnapshot?.generated_at ?? cvSnapshot?.generatedAt),
    ...(cvSnapshot?.cvIdentityVersion === 1 ? {
      date: normalizeTextValue(cvSnapshot.date),
      publicationId: normalizeTextValue(cvSnapshot.publicationId),
    } : {}),
    resourceUpdatedAt: getCvSnapshotUpdatedAt(cvSnapshot),
    seriesCountMeta: cvSnapshot?.seriesCountMeta || {},
    missevanDramaCount: normalizeRankNumber(cvSnapshot?.missevanDramaCount) ?? 0,
    manboDramaCount: normalizeRankNumber(cvSnapshot?.manboDramaCount) ?? 0,
  };
}

function buildWeeklyGrowthSummary(weeklyGrowthSnapshot) {
  const missevanDramaCount = weeklyGrowthSnapshot?.missevanDramaCount;
  const manboDramaCount = weeklyGrowthSnapshot?.manboDramaCount;
  return {
    updatedAt: normalizeTextValue(
      weeklyGrowthSnapshot?.generated_at ?? weeklyGrowthSnapshot?.generatedAt
    ),
    date: normalizeTextValue(weeklyGrowthSnapshot?.date),
    missevanDramaCount:
      missevanDramaCount == null ? null : normalizeRankNumber(missevanDramaCount),
    manboDramaCount:
      manboDramaCount == null ? null : normalizeRankNumber(manboDramaCount),
  };
}

function buildNormalizedRankPlatform(
  snapshot,
  platform,
  peakTrendSnapshot = null,
  cvSnapshot = null,
  cvTrendOptions = {},
  weeklyGrowthSnapshot = null,
  weeklyGrowthCovers = {}
) {
  const platformPayload =
    snapshot?.[platform] && typeof snapshot[platform] === "object"
      ? snapshot[platform]
      : {};
  const ranks =
    platformPayload?.ranks && typeof platformPayload.ranks === "object"
      ? platformPayload.ranks
      : {};

  const categories = (RANK_CATEGORY_CONFIG[platform] || [])
    .map((category) => {
      const normalizedRanks = category.ranks
        .map((rankConfig) =>
          buildNormalizedRank(
            rankConfig.key,
            rankConfig,
            ranks[rankConfig.key],
            platformPayload,
            platform,
            peakTrendSnapshot
          )
        )
        .filter(Boolean);

      if (!normalizedRanks.length) {
        return null;
      }

      return {
        key: category.key,
        label: category.label,
        ranks: normalizedRanks,
      };
    })
    .filter(Boolean);
  const growthCategory = buildNormalizedWeeklyGrowthCategory(
    weeklyGrowthSnapshot,
    platform,
    weeklyGrowthCovers
  );
  if (growthCategory) {
    categories.push(growthCategory);
  }
  const cvCategory = buildNormalizedCvRankCategory(cvSnapshot, platform, cvTrendOptions);
  if (cvCategory) {
    categories.push(cvCategory);
  }

  return {
    key: platform,
    label: platform === "missevan" ? "猫耳" : "漫播",
    categories,
  };
}

export function buildNormalizedRanksResponse(
  snapshot,
  peakTrendSnapshot = null,
  cvSnapshot = null,
  cvTrendOptions = {},
  weeklyGrowthSnapshot = null,
  weeklyGrowthCovers = { missevan: {}, manbo: {} }
) {
  const safeSnapshot =
    snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
      ? snapshot
      : {};
  const cvSummary = buildCvRanksSummary(cvSnapshot);
  // Hash the effective mapping, not the read time: identical refreshes and stale
  // fallbacks keep their validator, while mapping recovery invalidates old ETags.
  cvSummary.seriesMappingVersion = createHash("sha256")
    .update(JSON.stringify(
      [...(cvTrendOptions.seriesIndex || new Map()).entries()]
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([id, series]) => [id, series.seriesId, series.seriesTitle])
    ))
    .digest("hex");
  const growthSummary = buildWeeklyGrowthSummary(weeklyGrowthSnapshot);
  const meta = buildRanksResponseMeta(cvTrendOptions.meta);
  const safeWeeklyGrowthCovers =
    weeklyGrowthCovers && typeof weeklyGrowthCovers === "object" && !Array.isArray(weeklyGrowthCovers)
      ? weeklyGrowthCovers
      : {};

  const legacyPlatforms = {
    missevan: buildNormalizedRankPlatform(
      safeSnapshot,
      "missevan",
      peakTrendSnapshot,
      cvSnapshot,
      cvTrendOptions,
      weeklyGrowthSnapshot,
      safeWeeklyGrowthCovers.missevan || {}
    ),
    manbo: buildNormalizedRankPlatform(
      safeSnapshot,
      "manbo",
      null,
      cvSnapshot,
      cvTrendOptions,
      weeklyGrowthSnapshot,
      safeWeeklyGrowthCovers.manbo || {}
    ),
  };
  return {
    success: true,
    schemaVersion: RANKS_RESPONSE_SCHEMA_VERSION,
    updatedAt: normalizeTextValue(safeSnapshot?._meta?.updated_at),
    cvSummary,
    growthSummary,
    meta,
    platforms: { ...legacyPlatforms, cv: buildCvRankPlatform(cvSnapshot, legacyPlatforms, cvTrendOptions) },
  };
}

const ranksPlatformHashes = new WeakMap();

function getRanksPlatformHash(platforms) {
  if (!platforms) return "";
  if (!ranksPlatformHashes.has(platforms)) {
    // Enrichment can recover without a new publication. Include the rendered data.
    ranksPlatformHashes.set(platforms, createHash("sha256").update(JSON.stringify(platforms)).digest("hex"));
  }
  return ranksPlatformHashes.get(platforms);
}

export function getRanksResponseCacheValidator(response = {}) {
  return [
    response?.schemaVersion || RANKS_RESPONSE_SCHEMA_VERSION,
    normalizeTextValue(response?.updatedAt),
    createHash("sha256").update(JSON.stringify([response.cvSummary, response.growthSummary])).digest("hex"),
    getRanksPlatformHash(response.platforms),
    normalizeTextValue(response?.meta?.normal?.publishedAt),
    normalizeTextValue(response?.meta?.cv?.publishedAt),
    normalizeTextValue(response?.meta?.growth?.publishedAt),
  ].join(":");
}

async function readRanksSnapshot() {
  if (!upstashClient.enabled) {
    throw new Error("Upstash Redis is not configured");
  }

  const raw = await upstashClient.command(["GET", RANKS_KEY]);
  if (!raw) {
    return {};
  }
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

async function readRanksJsonKey(key) {
  if (!upstashClient.enabled) {
    throw new Error("Upstash Redis is not configured");
  }

  const raw = await upstashClient.command(["GET", key]);
  if (!raw) {
    return null;
  }
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

function getRanksSnapshotUpdatedAt(snapshot) {
  return normalizeTextValue(snapshot?._meta?.updated_at ?? snapshot?._meta?.updatedAt);
}

function getCvSnapshotUpdatedAt(snapshot) {
  const playbackTime = normalizeTextValue(snapshot?.generated_at ?? snapshot?.generatedAt);
  return [playbackTime, ...Object.values(snapshot?.seriesCountMeta || {}).map((meta) => normalizeTextValue(meta?.generated_at))]
    .filter(Boolean).reduce((latest, time) => Date.parse(time) > Date.parse(latest) || !latest ? time : latest, "");
}

function getWeeklyGrowthSnapshotUpdatedAt(snapshot) {
  return normalizeTextValue(snapshot?.generated_at ?? snapshot?.generatedAt);
}

function collectWeeklyGrowthDramaIds(snapshot, platform) {
  return Array.from(new Set(
    WEEKLY_GROWTH_PERIOD_CONFIG.flatMap(({ sourceKey }) => {
      const items = snapshot?.rankings?.[sourceKey]?.[platform];
      return (Array.isArray(items) ? items : [])
        .map((item) => normalizeTextValue(item?.dramaId ?? item?.id))
        .filter(isNumericId);
    })
  ));
}

async function buildWeeklyGrowthCoverMaps(snapshot) {
  const covers = { missevan: {}, manbo: {} };
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return covers;
  }
  await Promise.all([
    ensureInfoStoreLoaded(missevanInfoStore),
    ensureInfoStoreLoaded(manboInfoStore),
  ]);
  ["missevan", "manbo"].forEach((platform) => {
    const store = getInfoStore(platform);
    collectWeeklyGrowthDramaIds(snapshot, platform).forEach((dramaId) => {
      const cover = normalizeTextValue(store.byDramaId.get(dramaId)?.cover);
      if (cover) {
        covers[platform][dramaId] = cover;
      }
    });
  });
  return covers;
}

function collectPeakSeriesNames(snapshot) {
  const items = snapshot?.missevan?.ranks?.peak?.items;
  return Array.from(new Set((Array.isArray(items) ? items : [])
    .map((item) => normalizeTextValue(item?.name))
    .filter(Boolean))).sort();
}

function collectCvRankKeys(snapshot) {
  return ["rankings", "paidRankings", "seriesCountRankings"].flatMap((group) =>
    ["missevan", "manbo", "combined"].flatMap((platform) => {
      const rows = snapshot?.[group]?.[platform];
      return (Array.isArray(rows) ? rows : []).map((row) => normalizeCvKey(row?.cvKey));
    })
  );
}

async function readNormalRanksBundle() {
  const snapshot = await readRanksSnapshot();
  const peakTrendSnapshot = await readPeakRankTrendV2Snapshots(
    collectPeakSeriesNames(snapshot)
  ).catch(() => null);
  return {
    snapshot,
    peakTrendSnapshot,
    updatedAt: getRanksSnapshotUpdatedAt(snapshot),
  };
}

async function ensureCvRankWorkMetadata(snapshot) {
  if (!snapshot) return;
  await Promise.allSettled([
    ensureInfoStoreLoaded(missevanInfoStore),
    ensureInfoStoreLoaded(manboInfoStore),
  ]);
}

async function readCvRanksBundle(options = {}) {
  const tolerateError = options?.tolerateError === true;
  let cvSnapshot = null;
  let cvTrendSnapshots = null;
  try {
    cvSnapshot = await readRanksJsonKey(CV_RANKS_KEY);
    await ensureCvRankWorkMetadata(cvSnapshot);
    cvTrendSnapshots = await readCvRankTrendV3Snapshots(
      collectCvRankKeys(cvSnapshot)
    );
  } catch (error) {
    if (!tolerateError) {
      throw error;
    }
    void logger.operation("cv_ranks_snapshot_read_failed", {}, "warn", error);
  }
  return {
    cvSnapshot,
    cvTrendSnapshots,
    updatedAt: getCvSnapshotUpdatedAt(cvSnapshot),
  };
}

async function readGrowthRanksBundle(options = {}) {
  const tolerateError = options?.tolerateError === true;
  let weeklyGrowthSnapshot = null;
  let weeklyGrowthCovers = { missevan: {}, manbo: {} };
  try {
    weeklyGrowthSnapshot = await readRanksJsonKey(WEEKLY_GROWTH_RANKS_KEY);
    weeklyGrowthCovers = await buildWeeklyGrowthCoverMaps(weeklyGrowthSnapshot);
  } catch (error) {
    if (!tolerateError) {
      throw error;
    }
    void logger.operation("weekly_growth_ranks_snapshot_read_failed", {}, "warn", error);
  }
  return {
    weeklyGrowthSnapshot,
    weeklyGrowthCovers,
    weeklyGrowthUpdatedAt: getWeeklyGrowthSnapshotUpdatedAt(weeklyGrowthSnapshot),
  };
}

export function parseRanksBatchJson(value, fallback = null, options = {}) {
  try {
    if (value == null || value === "") {
      return fallback;
    }
    return typeof value === "string" ? JSON.parse(value) : value;
  } catch (error) {
    if (options?.tolerateError === true) {
      return fallback;
    }
    throw error;
  }
}

async function readInitialRanksBatch() {
  if (!upstashClient.enabled) {
    throw new Error("Upstash Redis is not configured");
  }
  const values = await readUpstashData([
    "MGET",
    RANKS_KEY,
    CV_RANKS_KEY,
    WEEKLY_GROWTH_RANKS_KEY,
    RANKS_META_KEY,
  ], {
    source: "ranks_cold_start",
    key: [
      RANKS_KEY,
      CV_RANKS_KEY,
      WEEKLY_GROWTH_RANKS_KEY,
      RANKS_META_KEY,
    ].join(","),
  });
  if (!Array.isArray(values) || values.length !== 4) {
    throw new Error("Invalid initial ranks MGET response");
  }
  const snapshot = parseRanksBatchJson(values[0], {});
  const cvSnapshot = parseRanksBatchJson(values[1], null, { tolerateError: true });
  await ensureCvRankWorkMetadata(cvSnapshot);
  const weeklyGrowthSnapshot = parseRanksBatchJson(values[2], null, { tolerateError: true });
  const [peakTrendSnapshot, cvTrendSnapshots] = await Promise.all([
    readPeakRankTrendV2Snapshots(collectPeakSeriesNames(snapshot)).catch(() => null),
    readCvRankTrendV3Snapshots(collectCvRankKeys(cvSnapshot)).catch(() => null),
  ]);
  const weeklyGrowthCovers = await buildWeeklyGrowthCoverMaps(weeklyGrowthSnapshot);
  return {
    normalBundle: {
      snapshot,
      peakTrendSnapshot,
      updatedAt: getRanksSnapshotUpdatedAt(snapshot),
    },
    cvBundle: {
      cvSnapshot,
      cvTrendSnapshots,
      updatedAt: getCvSnapshotUpdatedAt(cvSnapshot),
    },
    growthBundle: {
      weeklyGrowthSnapshot,
      weeklyGrowthCovers,
      weeklyGrowthUpdatedAt: getWeeklyGrowthSnapshotUpdatedAt(weeklyGrowthSnapshot),
    },
    meta: normalizeRanksMeta(parseRanksBatchJson(values[3], null, { tolerateError: true })),
  };
}

function updateCombinedRanksResponseCache() {
  const response = buildNormalizedRanksResponse(
    ranksCache.normalSnapshot,
    ranksCache.peakTrendSnapshot,
    ranksCache.cvSnapshot,
    {
      cvTrendSnapshots: ranksCache.cvTrendSnapshots,
      cvWorkMetadata: { missevan: missevanInfoStore.byDramaId, manbo: manboInfoStore.byDramaId },
      seriesIndex: cvSeriesStore.index,
      meta: ranksCache.meta,
    },
    ranksCache.weeklyGrowthSnapshot,
    ranksCache.weeklyGrowthCovers
  );
  ranksCache.response = response;
  ranksCache.loadedAt = Date.now();
  ranksCache.normalUpdatedAt = response.updatedAt || ranksCache.normalUpdatedAt;
  ranksCache.cvUpdatedAt = response.cvSummary?.resourceUpdatedAt || response.cvSummary?.updatedAt || ranksCache.cvUpdatedAt;
  ranksCache.weeklyGrowthUpdatedAt =
    response.growthSummary?.updatedAt || ranksCache.weeklyGrowthUpdatedAt;
  return response;
}

function updateRanksResponseMetaCache(meta = ranksCache.meta) {
  if (!ranksCache.response) {
    return null;
  }
  ranksCache.response = {
    ...ranksCache.response,
    meta: buildRanksResponseMeta(meta),
  };
  return ranksCache.response;
}

async function readInitialRanksMeta(readMeta, now) {
  try {
    const meta = normalizeRanksMeta(await readMeta());
    ranksCache.meta = meta;
    ranksCache.metaLoadedAt = now;
    ranksCache.metaLoadFailedAt = 0;
    return meta;
  } catch (error) {
    void logger.operation("ranks_meta_cold_read_failed", {}, "warn", error);
    ranksCache.metaLoadFailedAt = now;
    return normalizeRanksMeta(ranksCache.meta);
  }
}

function hasNormalRanksSnapshot(snapshot) {
  return Boolean(snapshot && typeof snapshot === "object" && !Array.isArray(snapshot));
}

function requireRanksSnapshot(snapshot, label) {
  if (!hasNormalRanksSnapshot(snapshot)) {
    throw new Error(`${label} snapshot is unavailable`);
  }
  return snapshot;
}

function getActiveRanksMetaProbeTtl(
  probePlan,
  cycleIds = getRanksMetaProbeCycleIds(),
  postRefreshBackoff = ranksCache.metaPostRefreshBackoff
) {
  return getRanksMetaProbeTtlForState(probePlan, cycleIds, postRefreshBackoff);
}

async function readCachedRanksMeta(
  probePlan,
  now = Date.now(),
  cycleIds = getRanksMetaProbeCycleIds(now),
  options = {}
) {
  const readMeta = typeof options?.readRanksMeta === "function"
    ? options.readRanksMeta
    : () => readRanksJsonKey(RANKS_META_KEY);
  const ttlOverrideMs = Number(options?.ttlMsOverride);
  const ttlMs = Number.isFinite(ttlOverrideMs)
    ? Math.max(60 * 1000, ttlOverrideMs)
    : getActiveRanksMetaProbeTtl(probePlan, cycleIds);
  if (!Number.isFinite(ttlMs)) {
    return { meta: ranksCache.meta, status: "hit" };
  }
  if (ranksCache.meta && now - ranksCache.metaLoadedAt < ttlMs) {
    return { meta: ranksCache.meta, status: "meta-hit" };
  }
  if (ranksCache.metaLoadFailedAt > 0 && now - ranksCache.metaLoadFailedAt < ttlMs) {
    throw new Error("Ranks meta probe is in failure backoff");
  }
  if (ranksCache.metaLoadPromise) {
    return ranksCache.metaLoadPromise;
  }

  ranksCache.metaLoadPromise = (async () => {
    try {
      const meta = normalizeRanksMeta(await readMeta());
      ranksCache.meta = meta;
      ranksCache.metaLoadedAt = now;
      ranksCache.metaLoadFailedAt = 0;
      return { meta, status: "meta-refresh" };
    } catch (error) {
      ranksCache.metaLoadFailedAt = now;
      throw error;
    } finally {
      ranksCache.metaLoadPromise = null;
    }
  })();
  return ranksCache.metaLoadPromise;
}

function recordRanksMetaPostRefreshBackoff(source, cycleIds, now = Date.now()) {
  const normalizedSource = source === "cv" ? "cv" : source === "normal" ? "normal" : "";
  const cycleId = normalizeTextValue(cycleIds?.[normalizedSource]);
  if (!normalizedSource || !cycleId) {
    return;
  }
  ranksCache.metaPostRefreshBackoff[normalizedSource] = {
    cycleId,
    recordedAt: now,
  };
}

async function loadInitialRanksResponse() {
  await cvSeriesStore.read();
  const [normalBundle, cvBundle, growthBundle] = await Promise.all([
    readNormalRanksBundle(),
    readCvRanksBundle({ tolerateError: true }),
    readGrowthRanksBundle({ tolerateError: true }),
  ]);
  ranksCache.normalSnapshot = normalBundle.snapshot;
  ranksCache.peakTrendSnapshot = normalBundle.peakTrendSnapshot;
  ranksCache.normalUpdatedAt = normalBundle.updatedAt;
  ranksCache.cvSnapshot = cvBundle.cvSnapshot;
  ranksCache.cvTrendSnapshots = cvBundle.cvTrendSnapshots;
  ranksCache.weeklyGrowthSnapshot = growthBundle.weeklyGrowthSnapshot;
  ranksCache.weeklyGrowthCovers = growthBundle.weeklyGrowthCovers;
  ranksCache.cvUpdatedAt = cvBundle.updatedAt;
  ranksCache.weeklyGrowthUpdatedAt = growthBundle.weeklyGrowthUpdatedAt;
  return updateCombinedRanksResponseCache();
}

async function readOngoingIds(platform) {
  if (!upstashClient.enabled) {
    throw new Error("Upstash Redis is not configured");
  }

  const raw = await upstashClient.command(["GET", `${ONGOING_KEY_PREFIX}:${platform}`]);
  if (!raw) {
    return [];
  }
  if (typeof raw !== "string") {
    return normalizeOngoingIdList(raw);
  }
  try {
    return normalizeOngoingIdList(JSON.parse(raw));
  } catch (_) {
    return normalizeOngoingIdList(raw);
  }
}

function isRanksResponseVersionTooOld(response, now = Date.now()) {
  const updatedAtMs = Date.parse(response?.updatedAt || "");
  return Number.isFinite(updatedAtMs) && now >= updatedAtMs + RANKS_EXPECTED_REFRESH_INTERVAL_MS;
}

function getRanksProbePhaseHeaderValue(probePlan = {}) {
  return ["normal", "cv"]
    .map((source) => normalizeTextValue(probePlan?.[source]?.phase))
    .filter(Boolean)
    .join(",");
}

export async function getCachedRanksResponse(options = {}) {
  if (!options.readCvRanksBundle && !options.readRanksMeta) await cvSeriesStore.read();
  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const readNormalBundle = options.readNormalRanksBundle || readNormalRanksBundle;
  const readCvBundle = options.readCvRanksBundle || readCvRanksBundle;
  const readGrowthBundle = options.readGrowthRanksBundle || readGrowthRanksBundle;
  const readMeta = options.readRanksMeta || (() => readRanksJsonKey(RANKS_META_KEY));
  if (ranksCache.loadPromise) {
    return ranksCache.loadPromise;
  }

  ranksCache.loadPromise = (async () => {
    try {
      if (!ranksCache.response || ranksCache.response.schemaVersion !== RANKS_RESPONSE_SCHEMA_VERSION) {
        let normalBundle;
        let cvBundle;
        let growthBundle;
        if (
          !options.readNormalRanksBundle &&
          !options.readCvRanksBundle &&
          !options.readGrowthRanksBundle &&
          !options.readRanksMeta
        ) {
          const batch = await readInitialRanksBatch();
          normalBundle = batch.normalBundle;
          cvBundle = batch.cvBundle;
          growthBundle = batch.growthBundle;
          ranksCache.meta = batch.meta;
          ranksCache.metaLoadedAt = now;
          ranksCache.metaLoadFailedAt = 0;
        } else {
          [normalBundle, cvBundle, growthBundle] = await Promise.all([
            readNormalBundle(),
            readCvBundle({ tolerateError: true }),
            readGrowthBundle({ tolerateError: true }),
            readInitialRanksMeta(readMeta, now),
          ]);
        }
        ranksCache.normalSnapshot = normalBundle.snapshot;
        ranksCache.peakTrendSnapshot = normalBundle.peakTrendSnapshot;
        ranksCache.normalUpdatedAt = normalBundle.updatedAt;
        ranksCache.cvSnapshot = cvBundle.cvSnapshot;
        ranksCache.cvTrendSnapshots = cvBundle.cvTrendSnapshots;
        ranksCache.weeklyGrowthSnapshot = growthBundle.weeklyGrowthSnapshot || null;
        ranksCache.weeklyGrowthCovers = growthBundle.weeklyGrowthCovers || { missevan: {}, manbo: {} };
        ranksCache.cvUpdatedAt = cvBundle.updatedAt;
        ranksCache.cvContentSha1 = cvBundle.cvSnapshot ? ranksCache.meta?.cv?.contentSha1 || "" : "";
        ranksCache.weeklyGrowthUpdatedAt = growthBundle.weeklyGrowthUpdatedAt || "";
        const response = updateCombinedRanksResponseCache();
        return { response, cacheStatus: "cold-refresh", probePhase: "" };
      }

      const probePlan = getRanksMetaProbePlan(now);
      const probeCycleIds = getRanksMetaProbeCycleIds(now);
      const activeMetaProbeTtlMs = getActiveRanksMetaProbeTtl(probePlan, probeCycleIds);
      const responseVersionTooOld = isRanksResponseVersionTooOld(ranksCache.response, now);
      const shouldUseFallbackMetaProbe = responseVersionTooOld || !Number.isFinite(activeMetaProbeTtlMs);
      const probePhase = getRanksProbePhaseHeaderValue(probePlan);

      let metaResult;
      try {
        metaResult = await readCachedRanksMeta(probePlan, now, probeCycleIds, {
          ttlMsOverride: shouldUseFallbackMetaProbe ? RANKS_META_PROBE_FALLBACK_TTL_MS : undefined,
          readRanksMeta: readMeta,
        });
      } catch (error) {
        void logger.operation("ranks_meta_read_failed", {}, "warn", error);
        return { response: ranksCache.response, cacheStatus: "stale", probePhase };
      }

      const decision = buildRanksMetaRefreshDecision(
        {
          normalUpdatedAt: ranksCache.normalUpdatedAt,
          cvUpdatedAt: ranksCache.cvUpdatedAt,
          cvContentSha1: ranksCache.cvContentSha1,
          cvTrendContentSha1: ranksCache.cvTrendSnapshots?.contentSha1,
          weeklyGrowthUpdatedAt: ranksCache.weeklyGrowthUpdatedAt,
        },
        metaResult.meta
      );
      if (!decision.refreshNormal && !decision.refreshCv && !decision.refreshGrowth) {
        return {
          response: updateRanksResponseMetaCache(metaResult.meta),
          cacheStatus: metaResult.status || "meta-hit",
          probePhase,
        };
      }

      const refreshStatuses = [];
      if (decision.refreshNormal) {
        try {
          const normalBundle = await readNormalBundle();
          ranksCache.normalSnapshot = requireRanksSnapshot(
            normalBundle.snapshot,
            "Normal ranks"
          );
          ranksCache.peakTrendSnapshot = normalBundle.peakTrendSnapshot;
          ranksCache.normalUpdatedAt = normalBundle.updatedAt || decision.normalUpdatedAt;
          recordRanksMetaPostRefreshBackoff("normal", probeCycleIds, now);
          refreshStatuses.push("normal-refresh");
        } catch (error) {
          void logger.operation("normal_ranks_refresh_failed", {}, "warn", error);
          refreshStatuses.push("stale");
        }
      }

      if (decision.refreshCv) {
        try {
          const cvBundle = await readCvBundle();
          ranksCache.cvSnapshot = requireRanksSnapshot(cvBundle.cvSnapshot, "CV ranks");
          ranksCache.cvTrendSnapshots = cvBundle.cvTrendSnapshots;
          ranksCache.cvUpdatedAt = cvBundle.updatedAt || decision.cvUpdatedAt;
          ranksCache.cvContentSha1 = metaResult.meta.cv.contentSha1;
          const trendVersion = metaResult.meta.cvTrend?.contentSha1;
          const snapshotTime = Date.parse(cvBundle.cvSnapshot.generated_at ?? cvBundle.cvSnapshot.generatedAt);
          const trendMatches = trendVersion === cvBundle.cvTrendSnapshots?.contentSha1 &&
            (!cvBundle.cvSnapshot.publicationId || matchesCvTrendPublication(cvBundle.cvTrendSnapshots, cvBundle.cvSnapshot.publicationId)) &&
            ["missevan", "manbo"].every((platform) =>
              Date.parse(cvBundle.cvTrendSnapshots?.[platform]?.updated_at) === snapshotTime);
          if (!Array.isArray(cvBundle.cvSnapshot.seriesCountRankings?.combined) || trendMatches) {
            recordRanksMetaPostRefreshBackoff("cv", probeCycleIds, now);
          } else {
            delete ranksCache.metaPostRefreshBackoff.cv;
          }
          refreshStatuses.push("cv-refresh");
        } catch (error) {
          void logger.operation("cv_ranks_refresh_failed", {}, "warn", error);
          refreshStatuses.push("stale");
        }
      }

      if (decision.refreshGrowth) {
        try {
          const growthBundle = await readGrowthBundle();
          ranksCache.weeklyGrowthSnapshot = requireRanksSnapshot(
            growthBundle.weeklyGrowthSnapshot,
            "Weekly growth ranks"
          );
          ranksCache.weeklyGrowthCovers =
            growthBundle.weeklyGrowthCovers || { missevan: {}, manbo: {} };
          ranksCache.weeklyGrowthUpdatedAt =
            growthBundle.weeklyGrowthUpdatedAt || decision.weeklyGrowthUpdatedAt;
          refreshStatuses.push("growth-refresh");
        } catch (error) {
          void logger.operation("weekly_growth_ranks_refresh_failed", {}, "warn", error);
          refreshStatuses.push("stale");
        }
      }

      const response = updateCombinedRanksResponseCache();
      if (refreshStatuses.includes("normal-refresh")) {
        ranksCache.normalUpdatedAt = decision.normalUpdatedAt || ranksCache.normalUpdatedAt;
      }
      if (refreshStatuses.includes("cv-refresh")) {
        ranksCache.cvUpdatedAt = decision.cvUpdatedAt || ranksCache.cvUpdatedAt;
      }
      if (refreshStatuses.includes("growth-refresh")) {
        ranksCache.weeklyGrowthUpdatedAt =
          decision.weeklyGrowthUpdatedAt || ranksCache.weeklyGrowthUpdatedAt;
      }
      return {
        response,
        cacheStatus: refreshStatuses.includes("stale") ? "stale" : refreshStatuses.join("+"),
        probePhase,
      };
    } finally {
      ranksCache.loadPromise = null;
    }
  })();

  return ranksCache.loadPromise;
}

function normalizeAdminCacheRefreshTarget(value) {
  const target = normalizeTextValue(value).toLowerCase();
  return [
    "ranks:normal",
    "ranks:cv",
    "ranks:growth",
    "ranks",
    "ongoing:missevan",
    "ongoing:manbo",
    "ongoing",
    "all",
  ].includes(target)
    ? target
    : "";
}

function getAdminRefreshErrorMessage(error) {
  return error instanceof Error ? error.message : String(error || "Unknown error");
}

function getAuthorizationValue(request = {}) {
  const headers = request.headers && typeof request.headers === "object" ? request.headers : {};
  return String(
    request.authorization ??
      headers.authorization ??
      headers.Authorization ??
      ""
  ).trim();
}

function getAdminCacheRefreshReason(value) {
  return normalizeTextValue(value).slice(0, 200);
}

export async function refreshAdminRanksCacheTarget(options = {}) {
  if (!options.readCvRanksBundle && !options.readRanksMeta) await cvSeriesStore.read({ force: options.force === true });
  const target = normalizeAdminCacheRefreshTarget(options.target || "ranks");
  const force = options.force === true;
  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const readNormalBundle = options.readNormalRanksBundle || readNormalRanksBundle;
  const readCvBundle = options.readCvRanksBundle || readCvRanksBundle;
  const readGrowthBundle = options.readGrowthRanksBundle || readGrowthRanksBundle;
  const readMeta = options.readRanksMeta || (() => readRanksJsonKey(RANKS_META_KEY));
  const refreshNormal = target === "ranks" || target === "ranks:normal";
  const refreshCv = target === "ranks" || target === "ranks:cv";
  const refreshGrowth = target === "ranks" || target === "ranks:growth";
  const statuses = [];
  let nextNormalSnapshot = ranksCache.normalSnapshot;
  let nextPeakTrendSnapshot = ranksCache.peakTrendSnapshot;
  let nextCvSnapshot = ranksCache.cvSnapshot;
  let nextCvTrendSnapshots = ranksCache.cvTrendSnapshots;
  let nextWeeklyGrowthSnapshot = ranksCache.weeklyGrowthSnapshot;
  let nextWeeklyGrowthCovers = ranksCache.weeklyGrowthCovers;
  let nextNormalUpdatedAt = ranksCache.normalUpdatedAt;
  let nextCvUpdatedAt = ranksCache.cvUpdatedAt;
  let nextWeeklyGrowthUpdatedAt = ranksCache.weeklyGrowthUpdatedAt;
  const cacheIsCold =
    !ranksCache.response ||
    ranksCache.response.schemaVersion !== RANKS_RESPONSE_SCHEMA_VERSION;

  if (cacheIsCold) {
    statuses.push("cold-refresh");
  }

  const rawMeta = await readMeta();
  const isMetaObject = Boolean(rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta));
  const meta = isMetaObject ? normalizeRanksMeta(rawMeta) : null;
  const hasRequiredMeta = Boolean(
    meta &&
      (!refreshNormal || meta.normal.updatedAt) &&
      (!refreshCv || meta.cv.updatedAt) &&
      (!refreshGrowth || meta.growth.updatedAt)
  );
  if (!hasRequiredMeta) {
    if (force) {
      throw new Error("Ranks meta is unavailable");
    }
    return {
      target,
      success: true,
      cacheStatus: statuses.join("+") || "meta-hit",
      normalUpdatedAt: ranksCache.response?.updatedAt || ranksCache.normalUpdatedAt || "",
      cvUpdatedAt: ranksCache.response?.cvSummary?.resourceUpdatedAt || ranksCache.response?.cvSummary?.updatedAt || ranksCache.cvUpdatedAt || "",
      weeklyGrowthUpdatedAt:
        ranksCache.response?.growthSummary?.updatedAt || ranksCache.weeklyGrowthUpdatedAt || "",
    };
  }

  const nextMeta = normalizeRanksMeta(ranksCache.meta);
  if (refreshNormal) {
    nextMeta.normal = meta.normal;
  }
  if (refreshCv) {
    nextMeta.cv = meta.cv;
    if (meta.cvTrend) nextMeta.cvTrend = meta.cvTrend;
    else delete nextMeta.cvTrend;
  }
  if (refreshGrowth) {
    nextMeta.growth = meta.growth;
  }

  if (force) {
    if (refreshNormal) {
      const normalBundle = await readNormalBundle();
      nextNormalSnapshot = requireRanksSnapshot(normalBundle.snapshot, "Normal ranks");
      nextPeakTrendSnapshot = normalBundle.peakTrendSnapshot;
      nextNormalUpdatedAt = normalBundle.updatedAt || nextNormalUpdatedAt;
      statuses.push("normal-refresh");
    }
    if (refreshCv) {
      const cvBundle = await readCvBundle();
      nextCvSnapshot = requireRanksSnapshot(cvBundle.cvSnapshot, "CV ranks");
      nextCvTrendSnapshots = cvBundle.cvTrendSnapshots;
      nextCvUpdatedAt = cvBundle.updatedAt || nextCvUpdatedAt;
      statuses.push("cv-refresh");
    }
    if (refreshGrowth) {
      const growthBundle = await readGrowthBundle();
      nextWeeklyGrowthSnapshot = requireRanksSnapshot(
        growthBundle.weeklyGrowthSnapshot,
        "Weekly growth ranks"
      );
      nextWeeklyGrowthCovers =
        growthBundle.weeklyGrowthCovers || { missevan: {}, manbo: {} };
      nextWeeklyGrowthUpdatedAt =
        growthBundle.weeklyGrowthUpdatedAt || nextWeeklyGrowthUpdatedAt;
      statuses.push("growth-refresh");
    }
  } else {
    const decision = buildRanksMetaRefreshDecision(
      {
        normalUpdatedAt: ranksCache.normalUpdatedAt,
        cvUpdatedAt: ranksCache.cvUpdatedAt,
        cvContentSha1: ranksCache.cvContentSha1,
        cvTrendContentSha1: ranksCache.cvTrendSnapshots?.contentSha1,
        weeklyGrowthUpdatedAt: ranksCache.weeklyGrowthUpdatedAt,
      },
      meta
    );
    if (refreshNormal && decision.refreshNormal) {
      const normalBundle = await readNormalBundle();
      nextNormalSnapshot = requireRanksSnapshot(normalBundle.snapshot, "Normal ranks");
      nextPeakTrendSnapshot = normalBundle.peakTrendSnapshot;
      nextNormalUpdatedAt = normalBundle.updatedAt || decision.normalUpdatedAt;
      statuses.push("normal-refresh");
    }
    if (refreshCv && decision.refreshCv) {
      const cvBundle = await readCvBundle();
      nextCvSnapshot = requireRanksSnapshot(cvBundle.cvSnapshot, "CV ranks");
      nextCvTrendSnapshots = cvBundle.cvTrendSnapshots;
      nextCvUpdatedAt = cvBundle.updatedAt || decision.cvUpdatedAt;
      statuses.push("cv-refresh");
    }
    if (refreshGrowth && decision.refreshGrowth) {
      const growthBundle = await readGrowthBundle();
      nextWeeklyGrowthSnapshot = requireRanksSnapshot(
        growthBundle.weeklyGrowthSnapshot,
        "Weekly growth ranks"
      );
      nextWeeklyGrowthCovers =
        growthBundle.weeklyGrowthCovers || { missevan: {}, manbo: {} };
      nextWeeklyGrowthUpdatedAt =
        growthBundle.weeklyGrowthUpdatedAt || decision.weeklyGrowthUpdatedAt;
      statuses.push("growth-refresh");
    }
    if (!statuses.length) {
      statuses.push("meta-hit");
    }
  }

  ranksCache.normalSnapshot = nextNormalSnapshot;
  ranksCache.peakTrendSnapshot = nextPeakTrendSnapshot;
  ranksCache.cvSnapshot = nextCvSnapshot;
  ranksCache.cvTrendSnapshots = nextCvTrendSnapshots;
  ranksCache.weeklyGrowthSnapshot = nextWeeklyGrowthSnapshot;
  ranksCache.weeklyGrowthCovers = nextWeeklyGrowthCovers;
  ranksCache.normalUpdatedAt = nextNormalUpdatedAt;
  ranksCache.cvUpdatedAt = nextCvUpdatedAt;
  if (statuses.includes("cv-refresh")) {
    ranksCache.cvContentSha1 = nextMeta?.cv?.contentSha1 || "";
  }
  ranksCache.weeklyGrowthUpdatedAt = nextWeeklyGrowthUpdatedAt;
  ranksCache.meta = nextMeta;
  ranksCache.metaLoadedAt = target === "ranks" ? now : 0;
  ranksCache.metaLoadFailedAt = 0;

  const response = hasNormalRanksSnapshot(nextNormalSnapshot)
    ? updateCombinedRanksResponseCache()
    : ranksCache.response;
  return {
    target,
    success: true,
    cacheStatus: statuses.join("+"),
    normalUpdatedAt: response?.updatedAt || ranksCache.normalUpdatedAt || "",
    cvUpdatedAt: response?.cvSummary?.resourceUpdatedAt || response?.cvSummary?.updatedAt || ranksCache.cvUpdatedAt || "",
    weeklyGrowthUpdatedAt:
      response?.growthSummary?.updatedAt || ranksCache.weeklyGrowthUpdatedAt || "",
  };
}

export function __getRanksCacheForTest() {
  return {
    normalSnapshot: ranksCache.normalSnapshot,
    peakTrendSnapshot: ranksCache.peakTrendSnapshot,
    cvSnapshot: ranksCache.cvSnapshot,
    weeklyGrowthSnapshot: ranksCache.weeklyGrowthSnapshot,
    weeklyGrowthCovers: ranksCache.weeklyGrowthCovers,
    normalUpdatedAt: ranksCache.normalUpdatedAt,
    cvUpdatedAt: ranksCache.cvUpdatedAt,
    weeklyGrowthUpdatedAt: ranksCache.weeklyGrowthUpdatedAt,
    meta: ranksCache.meta,
    response: ranksCache.response,
    loadedAt: ranksCache.loadedAt,
  };
}

export function __setRanksCacheForTest(patch = {}) {
  Object.assign(ranksCache, { metaLoadFailedAt: 0 }, patch);
}

async function refreshAdminOngoingCachePlatform(platform) {
  const normalizedPlatform = platform === "manbo" ? "manbo" : platform === "missevan" ? "missevan" : "";
  if (!normalizedPlatform) {
    throw new Error("Invalid ongoing platform");
  }
  const response = await getCachedOngoingResponse(normalizedPlatform, { force: true });
  return {
    target: `ongoing:${normalizedPlatform}`,
    success: true,
    updatedAt: normalizeTextValue(response?.updatedAt ?? response?.latestUpdatedAt),
  };
}

function getAdminCacheRefreshTasks(target) {
  if (target === "all") {
    return [
      { kind: "ranks", target: "ranks" },
      { kind: "ongoing", platform: "missevan" },
      { kind: "ongoing", platform: "manbo" },
    ];
  }
  if (
    target === "ranks" ||
    target === "ranks:normal" ||
    target === "ranks:cv" ||
    target === "ranks:growth"
  ) {
    return [{ kind: "ranks", target }];
  }
  if (target === "ongoing") {
    return [
      { kind: "ongoing", platform: "missevan" },
      { kind: "ongoing", platform: "manbo" },
    ];
  }
  if (target === "ongoing:missevan") {
    return [{ kind: "ongoing", platform: "missevan" }];
  }
  if (target === "ongoing:manbo") {
    return [{ kind: "ongoing", platform: "manbo" }];
  }
  return [];
}

function summarizeAdminCacheRefreshResults(results = []) {
  const errors = results
    .filter((result) => !result.success)
    .map((result) => `${result.target}: ${result.error}`);
  const ranksResult = [...results].reverse().find((result) => result.success && result.kind === "ranks");
  return {
    success: errors.length === 0,
    cacheStatus: ranksResult?.cacheStatus || "",
    normalUpdatedAt: ranksResult?.normalUpdatedAt || ranksCache.normalUpdatedAt || "",
    cvUpdatedAt: ranksResult?.cvUpdatedAt || ranksCache.cvUpdatedAt || "",
    weeklyGrowthUpdatedAt:
      ranksResult?.weeklyGrowthUpdatedAt || ranksCache.weeklyGrowthUpdatedAt || "",
    errors,
  };
}

export async function executeAdminCacheRefresh(request = {}, dependencies = {}) {
  const adminToken =
    typeof dependencies.adminToken === "string"
      ? dependencies.adminToken.trim()
      : ADMIN_CACHE_REFRESH_TOKEN;
  if (!adminToken) {
    return {
      status: 404,
      payload: { success: false, message: "Admin cache refresh is unavailable" },
    };
  }

  const expectedAuthorization =
    typeof dependencies.adminToken === "string"
      ? `Bearer ${adminToken}`
      : `Bearer ${ADMIN_CACHE_REFRESH_TOKEN}`;
  if (getAuthorizationValue(request) !== expectedAuthorization) {
    return {
      status: 403,
      payload: { success: false, message: "Forbidden admin cache refresh request" },
    };
  }

  const body = request.body && typeof request.body === "object" ? request.body : {};
  const target = normalizeAdminCacheRefreshTarget(body.target || "ranks");
  if (!target) {
    return {
      status: 400,
      payload: { success: false, message: "Invalid cache refresh target" },
    };
  }

  const force = body.force === true;
  const reason = getAdminCacheRefreshReason(body.reason);
  const refreshRanks = dependencies.refreshRanks || refreshAdminRanksCacheTarget;
  const refreshOngoing = dependencies.refreshOngoing || refreshAdminOngoingCachePlatform;
  const results = [];

  for (const task of getAdminCacheRefreshTasks(target)) {
    try {
      if (task.kind === "ranks") {
        const result = await refreshRanks({ target: task.target, force });
        results.push({ kind: "ranks", target: task.target, ...result, success: true });
      } else {
        const result = await refreshOngoing(task.platform);
        results.push({ kind: "ongoing", target: `ongoing:${task.platform}`, ...result, success: true });
      }
    } catch (error) {
      results.push({
        kind: task.kind,
        target: task.kind === "ranks" ? task.target : `ongoing:${task.platform}`,
        success: false,
        error: getAdminRefreshErrorMessage(error),
      });
    }
  }

  const summary = summarizeAdminCacheRefreshResults(results);
  const logEntry = {
    action: "cache_refresh",
    target,
    force,
    ...(reason ? { reason } : {}),
    success: summary.success,
    ...(summary.cacheStatus ? { cacheStatus: summary.cacheStatus } : {}),
    normalUpdatedAt: summary.normalUpdatedAt,
    cvUpdatedAt: summary.cvUpdatedAt,
    weeklyGrowthUpdatedAt: summary.weeklyGrowthUpdatedAt,
    errors: summary.errors,
  };
  if (dependencies.writeLog) {
    await dependencies.writeLog(logEntry);
  } else {
    await writeUsageLog(logEntry);
  }

  return {
    status: summary.success ? 200 : 207,
    payload: {
      success: summary.success,
      target,
      force,
      ...(reason ? { reason } : {}),
      results,
      ...summary,
    },
  };
}

async function getNormalRankTrendWindowEndDate(fallbackDate = "") {
  const cachedPublishedAt = normalizeTextValue(ranksCache.meta?.normal?.publishedAt);
  try {
    const { meta } = await readCachedRanksMeta(null, Date.now(), undefined, {
      ttlMsOverride: RANKS_META_PROBE_FALLBACK_TTL_MS,
    });
    return resolveRankTrendWindowEndDate(meta.normal.publishedAt, fallbackDate);
  } catch (error) {
    void logger.operation("rank_trend_meta_read_failed", {}, "warn", error);
    return resolveRankTrendWindowEndDate(cachedPublishedAt, fallbackDate);
  }
}

function getRankTrendCacheKey(
  platform,
  dramaId,
  latestIndexDate = "",
  sourceVersion = "",
  windowEndDate = ""
) {
  return `${RANK_TRENDS_RESPONSE_SCHEMA_VERSION}:${platform}:${dramaId}:${latestIndexDate}:${windowEndDate}:${sourceVersion}`;
}

function pruneRankTrendCacheEntries(platform, dramaId, activeCacheKey) {
  const cacheKeyPrefix = `${RANK_TRENDS_RESPONSE_SCHEMA_VERSION}:${platform}:${dramaId}:`;
  for (const cacheKey of rankTrendsCache.keys()) {
    if (cacheKey !== activeCacheKey && cacheKey.startsWith(cacheKeyPrefix)) {
      rankTrendsCache.delete(cacheKey);
    }
  }
}

function normalizeRequestedTrendIds(value) {
  return Array.from(new Set((Array.isArray(value) ? value : value == null ? [] : [value])
    .map((item) => String(item ?? "").trim())
    .filter(Boolean))).sort();
}

function getRankTrendAggregateCacheKey(platform, ids = []) {
  const signature = normalizeRequestedTrendIds(ids).join(",") || "all";
  return `${RANK_TRENDS_RESPONSE_SCHEMA_VERSION}:${platform}:${signature}`;
}

async function readRankTrendV2Snapshot(platform, ids) {
  const normalizedPlatform = String(platform ?? "").trim();
  const normalizedIds = normalizeRequestedTrendIds(ids);
  const key = RANK_TREND_V2_KEYS[normalizedPlatform];
  if (!key || !normalizedIds.length) {
    return null;
  }
  const rawValues = await readUpstashData(["HMGET", key, "__meta__", ...normalizedIds], {
    source: "rank_trend_v2",
    key,
  });
  if (!Array.isArray(rawValues) || rawValues.length !== normalizedIds.length + 1) {
    return null;
  }
  let meta;
  try {
    meta = JSON.parse(rawValues[0]);
  } catch (_) {
    return null;
  }
  if (Number(meta?.version) !== 2 || String(meta?.platform ?? "") !== normalizedPlatform) {
    return null;
  }
  const dramas = {};
  normalizedIds.forEach((id, index) => {
    try {
      const record = JSON.parse(rawValues[index + 1]);
      if (record && String(record.id ?? id) === id) {
        dramas[id] = record;
      }
    } catch (_) {
      // Missing or malformed entities are omitted without consulting retired keys.
    }
  });
  return {
    version: 2,
    platform: normalizedPlatform,
    updated_at: String(meta.updated_at ?? ""),
    dates: Array.isArray(meta.dates) ? meta.dates : [],
    dramas,
    _dataSource: "v2",
  };
}

async function getCachedRankTrendAggregateSnapshot(platform, options = {}) {
  const normalizedPlatform = String(platform ?? "").trim();
  const forceRefresh = options?.force === true;
  const ids = normalizeRequestedTrendIds(options?.ids);
  if (!ids.length) {
    return null;
  }
  const cacheKey = getRankTrendAggregateCacheKey(normalizedPlatform, ids);
  const now = Date.now();
  const cached = rankTrendAggregateCache.get(cacheKey);
  if (
    !forceRefresh &&
    cached &&
    "snapshot" in cached &&
    isRankDerivedCacheEntryFresh(cached.loadedAt, now)
  ) {
    return cached.snapshot;
  }
  if (cached?.loadPromise) {
    return cached.loadPromise;
  }

  const loadPromise = (async () => {
    let snapshot = null;
    try {
      snapshot = await readRankTrendV2Snapshot(normalizedPlatform, ids);
    } catch (error) {
      void logger.operation(
        "rank_trend_v2_read_failed",
        { platform: normalizedPlatform },
        "warn",
        error
      );
    }
    if (!snapshot) {
      const error = new Error("Rank trend v2 is unavailable");
      error.status = 503;
      throw error;
    }
    if (!isRankTrendAggregateSnapshot(snapshot, normalizedPlatform)) {
      const error = new Error("Rank trend aggregate is unavailable");
      error.status = 503;
      throw error;
    }
    rankTrendAggregateCache.set(cacheKey, {
      snapshot,
      loadedAt: Date.now(),
      loadPromise: null,
    });
    return snapshot;
  })();

  rankTrendAggregateCache.set(cacheKey, {
    snapshot: cached?.snapshot || null,
    loadedAt: cached?.loadedAt || 0,
    loadPromise,
  });

  try {
    return await loadPromise;
  } catch (error) {
    if (cached?.snapshot) {
      rankTrendAggregateCache.set(cacheKey, {
        snapshot: cached.snapshot,
        loadedAt: cached.loadedAt,
        loadPromise: null,
      });
      return cached.snapshot;
    }
    rankTrendAggregateCache.delete(cacheKey);
    throw error;
  }
}

async function getCachedWeeklyPlaybackSnapshot(platform, options = {}) {
  return weeklyPlaybackStore.getSnapshot(platform, options);
}

async function getCachedWeeklyRankTrendResponse(platform, dramaId) {
  const normalizedPlatform = String(platform ?? "").trim();
  const normalizedDramaId = String(dramaId ?? "").trim();
  const [weeklyPlaybackSnapshot, aggregateSnapshot] = await Promise.all([
    getCachedWeeklyPlaybackSnapshot(normalizedPlatform, { ids: [normalizedDramaId] }).catch(() => null),
    getCachedRankTrendAggregateSnapshot(normalizedPlatform, { ids: [normalizedDramaId] }).catch(() => null),
  ]);
  if (!weeklyPlaybackSnapshot) {
    return {
      success: false,
      status: 503,
      platform: normalizedPlatform,
      id: normalizedDramaId,
      kind: "weekly_playback",
      message: "Rank trends are unavailable",
    };
  }

  const latestDate = [
    weeklyPlaybackSnapshot?.dates?.at(-1) || "",
    normalizeRankTrendDates(aggregateSnapshot).at(-1) || "",
  ].filter(Boolean).sort().at(-1) || "";
  const sourceVersion = [
    weeklyPlaybackSnapshot?.generatedAt || weeklyPlaybackSnapshot?.version || "",
    aggregateSnapshot?.updated_at ?? aggregateSnapshot?.updatedAt ?? "",
  ].map((value) => String(value).trim()).filter(Boolean).join("|") || "unavailable";
  const cacheKey = getRankTrendCacheKey(
    `${normalizedPlatform}:weekly_playback`,
    normalizedDramaId,
    latestDate,
    sourceVersion
  );
  const now = Date.now();
  const cached = rankTrendsCache.get(cacheKey);
  if (cached?.response && isRankDerivedCacheEntryFresh(cached.loadedAt, now)) {
    return cached.response;
  }
  if (cached?.loadPromise) {
    return cached.loadPromise;
  }

  const loadPromise = (async () => {
    const response = buildWeeklyPlaybackTrendResponse({
      platform: normalizedPlatform,
      id: normalizedDramaId,
      weeklyPlaybackSnapshot,
      metricAggregateSnapshot: aggregateSnapshot,
      allowMetricFallback: true,
    });
    if (response && typeof response === "object") {
      response.schemaVersion = RANK_TRENDS_RESPONSE_SCHEMA_VERSION;
    }
    await Promise.resolve();
    if (rankTrendsCache.get(cacheKey)?.loadPromise === loadPromise) {
      rankTrendsCache.set(cacheKey, {
        response,
        loadedAt: Date.now(),
        loadPromise: null,
      });
    }
    return response;
  })();

  rankTrendsCache.set(cacheKey, {
    response: null,
    loadedAt: 0,
    loadPromise,
  });
  pruneRankTrendCacheEntries(
    `${normalizedPlatform}:weekly_playback`,
    normalizedDramaId,
    cacheKey
  );

  try {
    return await loadPromise;
  } catch (error) {
    rankTrendsCache.delete(cacheKey);
    throw error;
  }
}

function getOngoingCacheKey(platform, currentMonth, windowEndDate = "") {
  return `${ONGOING_RESPONSE_SCHEMA_VERSION}:${currentMonth}:${platform}:${windowEndDate}`;
}

async function getCachedOngoingResponse(platform, options = {}) {
  const normalizedPlatform = String(platform ?? "").trim();
  const forceRefresh = options?.force === true;
  const now = Date.now();
  const currentMonth = getBeijingYearMonth(now);
  const windowEndDateHint = await getNormalRankTrendWindowEndDate("");
  const cacheKey = getOngoingCacheKey(normalizedPlatform, currentMonth, windowEndDateHint);
  const cached = ongoingCache.get(cacheKey);
  if (
    windowEndDateHint &&
    !forceRefresh &&
    cached?.response &&
    isRankDerivedCacheEntryFresh(cached.loadedAt, now)
  ) {
    return cached.response;
  }
  if (cached?.loadPromise) {
    return cached.loadPromise;
  }

  let recoveryCached = cached;
  const loadPromise = (async () => {
    const ongoingIds = await readOngoingIds(normalizedPlatform);
    const infoStore = getInfoStore(normalizedPlatform);
    if (!ongoingIds.length) {
      const response = buildOngoingResponse({
        platform: normalizedPlatform,
        ongoingIds: [],
        indexSnapshot: { platform: normalizedPlatform, dates: [] },
        metricSnapshotsByDate: {},
        createTimesById: {},
        currentMonth,
        windowEndDate: windowEndDateHint,
        weeklyPlaybackSnapshot: null,
      });
      response.schemaVersion = ONGOING_RESPONSE_SCHEMA_VERSION;
      ongoingCache.set(cacheKey, {
        response,
        loadedAt: Date.now(),
        loadPromise: null,
      });
      return response;
    }
    const [aggregateSnapshot, weeklyPlaybackSnapshot] = await Promise.all([
      getCachedRankTrendAggregateSnapshot(normalizedPlatform, {
        force: forceRefresh,
        ids: ongoingIds,
      }),
      getCachedWeeklyPlaybackSnapshot(normalizedPlatform, {
        force: forceRefresh,
        ids: ongoingIds,
      }).catch(() => null),
      ensureInfoStoreLoaded(infoStore, forceRefresh).catch(() => infoStore),
    ]);
    if (!isRankTrendAggregateSnapshot(aggregateSnapshot, normalizedPlatform)) {
      const error = new Error("Ongoing rank trend aggregate is unavailable");
      error.status = 503;
      throw error;
    }
    const latestIndexDate = normalizeRankTrendDates(aggregateSnapshot).at(-1) || "";
    const windowEndDate = await getNormalRankTrendWindowEndDate(latestIndexDate);
    const resolvedCacheKey = getOngoingCacheKey(normalizedPlatform, currentMonth, windowEndDate);
    const resolvedCached = ongoingCache.get(resolvedCacheKey);
    if (resolvedCached?.response) {
      recoveryCached = resolvedCached;
    }
    if (resolvedCacheKey !== cacheKey) {
      if (
        !forceRefresh &&
        resolvedCached?.response &&
        isRankDerivedCacheEntryFresh(resolvedCached.loadedAt, Date.now())
      ) {
        if (resolvedCacheKey !== cacheKey && ongoingCache.get(cacheKey)?.loadPromise === loadPromise) {
          ongoingCache.delete(cacheKey);
        }
        return resolvedCached.response;
      }
      if (resolvedCached?.loadPromise && resolvedCached.loadPromise !== loadPromise) {
        if (resolvedCacheKey !== cacheKey && ongoingCache.get(cacheKey)?.loadPromise === loadPromise) {
          ongoingCache.delete(cacheKey);
        }
        return resolvedCached.loadPromise;
      }
    }
    const { indexSnapshot, metricSnapshotsByDate } =
      buildMetricSnapshotsFromRankTrendAggregate(aggregateSnapshot, normalizedPlatform);
    const createTimesById = Object.fromEntries(
      ongoingIds.map((id) => [
        id,
        normalizeTextValue(infoStore.byDramaId.get(String(id))?.createTime),
      ])
    );
    const staticDramasById = Object.fromEntries(
      ongoingIds.map((id) => {
        const aggregateDrama = aggregateSnapshot?.dramas?.[String(id)];
        const infoDrama = infoStore.byDramaId.get(String(id));
        const aggregateName = normalizeTextValue(aggregateDrama?.name ?? aggregateDrama?.title);
        const infoName = normalizeTextValue(infoDrama?.name ?? infoDrama?.title);
        const aggregateCover = normalizeTextValue(aggregateDrama?.cover);
        const infoCover = normalizeTextValue(infoDrama?.cover);
        return [id, {
          ...(infoDrama && typeof infoDrama === "object" ? infoDrama : {}),
          ...(aggregateDrama && typeof aggregateDrama === "object" ? aggregateDrama : {}),
          ...(aggregateName || infoName ? { name: aggregateName || infoName } : {}),
          ...(aggregateCover || infoCover ? { cover: aggregateCover || infoCover } : {}),
        }];
      })
    );
    const response = buildOngoingResponse({
      platform: normalizedPlatform,
      ongoingIds,
      indexSnapshot,
      metricSnapshotsByDate,
      createTimesById,
      currentMonth,
      staticDramasById,
      windowEndDate,
      weeklyPlaybackSnapshot,
    });
    if (response && typeof response === "object") {
      response.schemaVersion = ONGOING_RESPONSE_SCHEMA_VERSION;
    }
    ongoingCache.set(resolvedCacheKey, {
      response,
      loadedAt: Date.now(),
      loadPromise: null,
    });
    if (resolvedCacheKey !== cacheKey && ongoingCache.get(cacheKey)?.loadPromise === loadPromise) {
      ongoingCache.delete(cacheKey);
    }
    return response;
  })();

  ongoingCache.set(cacheKey, {
    response: null,
    loadedAt: 0,
    loadPromise,
  });

  try {
    return await loadPromise;
  } catch (error) {
    if (ongoingCache.get(cacheKey)?.loadPromise === loadPromise) {
      ongoingCache.delete(cacheKey);
    }
    if (recoveryCached?.response) {
      ongoingCache.set(cacheKey, {
        response: recoveryCached.response,
        loadedAt: recoveryCached.loadedAt,
        loadPromise: null,
      });
    } else {
      ongoingCache.delete(cacheKey);
    }
    throw error;
  }
}

async function readCvRankTrendV3Snapshots(cvKeys) {
  const keys = [...new Set(cvKeys.map(normalizeCvKey).filter(Boolean))].sort();
  if (!keys.length) return null;
  const rawValues = await readUpstashData([
    "HMGET", CV_RANK_TREND_V3_KEY, "__meta__",
    ...keys.flatMap((key) => ["missevan", "manbo"].map((platform) => `${platform}:${key}`)),
  ], { source: "cv_trend_v3", key: CV_RANK_TREND_V3_KEY });
  return buildCvRankTrendV3Snapshots(rawValues, keys);
}

export function buildCvRankTrendV3Snapshots(rawValues, keys) {
  if (!Array.isArray(rawValues) || rawValues.length !== 1 + keys.length * 2) return null;
  let meta;
  try {
    meta = JSON.parse(rawValues[0]);
  } catch {
    return null;
  }
  if (meta?.kind !== "cv" || meta.cvIdentityVersion !== 1 || ![2, 3].includes(meta.version)) return null;

  const snapshots = {
    cvIdentityVersion: 1,
    contentSha1: normalizeTextValue(meta.contentSha1),
    publicationId: normalizeTextValue(meta.publicationId),
    requestedKeys: new Set(keys),
  };
  ["missevan", "manbo"].forEach((platform, platformIndex) => {
    const platformMeta = meta.platforms?.[platform];
    if (!platformMeta) {
      snapshots[platform] = null;
      return;
    }
    const cvs = {};
    keys.forEach((key, keyIndex) => {
      const raw = rawValues[1 + keyIndex * 2 + platformIndex];
      if (!raw || !normalizeCvKey(key) || (!key.startsWith("person:") && !key.startsWith(`${platform}:id:`))) return;
      try {
        const record = JSON.parse(raw);
        if (record?.version !== 3 || record.cvKey !== key) return;
        const samples = Object.fromEntries(Object.entries(record.samples || {}).filter(([, sample]) => sample?.cvKey === key));
        cvs[key] = { ...record, samples };
      } catch {
        // Skip malformed records while keeping the rest of the board available.
      }
    });
    snapshots[platform] = {
      version: 3, kind: "cv", platform,
      updated_at: normalizeTextValue(platformMeta.updated_at),
      dates: Array.isArray(platformMeta.dates) ? platformMeta.dates : [],
      cvs,
    };
  });
  return snapshots;
}

async function readPeakRankTrendV2Snapshot(seriesName) {
  const normalizedName = String(seriesName ?? "").trim();
  if (!normalizedName) {
    return null;
  }
  const snapshot = await readPeakRankTrendV2Snapshots([normalizedName]);
  return snapshot?.series?.[normalizedName] ? snapshot : null;
}

async function readPeakRankTrendV2Snapshots(seriesNames) {
  const normalizedNames = Array.from(new Set((Array.isArray(seriesNames) ? seriesNames : [seriesNames])
    .map((name) => String(name ?? "").trim())
    .filter(Boolean))).sort();
  if (!normalizedNames.length) {
    return null;
  }
  const rawValues = await readUpstashData([
    "HMGET",
    MISSEVAN_PEAK_SERIES_TREND_V2_KEY,
    "__meta__",
    ...normalizedNames,
  ], {
    source: "peak_trend_v2",
    key: MISSEVAN_PEAK_SERIES_TREND_V2_KEY,
  });
  if (!Array.isArray(rawValues) || rawValues.length !== normalizedNames.length + 1) {
    return null;
  }
  try {
    const meta = JSON.parse(rawValues[0]);
    if (Number(meta?.version) !== 2 || String(meta?.platform ?? "") !== "missevan") {
      return null;
    }
    const series = {};
    normalizedNames.forEach((name, index) => {
      try {
        const record = rawValues[index + 1] ? JSON.parse(rawValues[index + 1]) : null;
        if (record && typeof record === "object") {
          series[name] = record;
        }
      } catch (_) {
        // A malformed entity is omitted while the base peak rank remains available.
      }
    });
    return {
      version: 2,
      platform: "missevan",
      rank: "peak",
      metric: "view_count",
      updated_at: String(meta.updated_at ?? ""),
      dates: Array.isArray(meta.dates) ? meta.dates : [],
      series,
    };
  } catch (_) {
    return null;
  }
}

const cvTrendCatalogPending = {
  success: false,
  status: 503,
  code: "CV_CATALOG_PENDING",
  message: "CV 目录暂未就绪，身份确认后才会显示趋势。",
};

async function getReadyCvTrendCatalog() {
  const stores = [missevanInfoStore, manboInfoStore, cvInfoStore];
  await Promise.allSettled(stores.map(ensureInfoStoreReadyForSearch));
  // A failed initial read also sets loaded, using an empty fallback without a verified hash.
  return stores.every((store) => store.contentSha1) ? getCvCatalog() : null;
}

function resolveCvTrendIdentity(catalog, cvName, profileId) {
  const identity = resolveCvCatalogEntry(catalog, cvName, profileId);
  const { entry } = identity;
  if (entry && (normalizeCvKey(profileId) || resolveCvCatalogEntry([entry], cvName).entry)) return identity;
  return { entry: null, status: identity.status === 409 ? 409 : 404 };
}

function unconfirmedCvTrend(status = 404) {
  return {
    success: false, status, code: "CV_IDENTITY_UNCONFIRMED",
    message: "暂无可确认属于此 CV 的趋势数据。",
  };
}

function scopeCvTrendToRanks(trendSnapshots, cvKey, rankData, cutoffDate = rankData?.cvSummary?.date) {
  if (!trendSnapshots) return null;
  const { date, publicationId, updatedAt } = rankData?.cvSummary || {};
  const currentBatch = matchesCvTrendPublication(trendSnapshots, publicationId);
  return {
    ...trendSnapshots,
    ...Object.fromEntries(["missevan", "manbo"].map((platform) => {
      const snapshot = trendSnapshots[platform];
      if (!snapshot) return [platform, snapshot];
      const record = findCvTrendRecord(snapshot, cvKey);
      const samples = Object.fromEntries(Object.entries(record?.samples || {}).filter(([sampleDate, sample]) =>
        !cutoffDate || sampleDate < cutoffDate ||
        (sampleDate === cutoffDate && cutoffDate === date && currentBatch &&
          matchesCvRankSample(sample, updatedAt, publicationId))
      ));
      return [platform, { ...snapshot, cvs: record ? { [cvKey]: { ...record, samples } } : {} }];
    })),
  };
}

export function buildCvTrendResponseWithRanks({ cvName, profileId, rankData, catalog, trendSnapshots }) {
  if (!catalog?.length) return cvTrendCatalogPending;
  const { entry, status } = resolveCvTrendIdentity(catalog, cvName, profileId);
  const cvKey = getCvCatalogTrendKey(entry);
  if (!cvKey) return unconfirmedCvTrend(status === 409 ? 409 : 404);

  const platforms = ["missevan", "manbo"];
  // The trend metadata can locate the current week, but only the ranks can
  // authorize displaying that week's sample.
  const windowEndDate = rankData?.cvSummary?.date || platforms.flatMap((platform) => {
    const snapshot = trendSnapshots?.[platform];
    return [...(snapshot?.dates || []), snapshot?.updated_at?.slice(0, 10)];
  }).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date || "")).sort().at(-1);
  const scopedTrends = windowEndDate ? scopeCvTrendToRanks(trendSnapshots, cvKey, rankData, windowEndDate) : null;
  const requiredPlatforms = new Set(platforms.filter((platform) =>
    entry.workIds?.[platform]?.length ||
    Object.keys(findCvTrendRecord(scopedTrends?.[platform], cvKey)?.samples || {}).length
  ));
  for (const category of rankData?.platforms?.cv?.categories || []) {
    if (category.key === "partner") continue;
    const items = category.ranks.find((board) => board.key === "combined")?.items || [];
    for (const item of items) {
      if (item.cvKey !== cvKey) continue;
      for (const work of item.works || []) requiredPlatforms.add(work.platform);
    }
  }

  const response = buildCvTrendResponse({
    id: entry.name,
    cvKey,
    windowEndDate,
    trendSnapshots: scopedTrends,
    requiredPlatforms,
  });
  const cvRanks = buildCvProfileRanks({ catalog, entry, rankData, trendSnapshots: scopedTrends });
  return {
    ...response,
    ...(response.status === 404 ? { message: "暂无可确认属于此 CV 的趋势数据。" } : {}),
    schemaVersion: RANK_TRENDS_RESPONSE_SCHEMA_VERSION,
    cvRanks,
  };
}

export async function getCachedCvRankTrendResponse(cvName, profileId = "", {
  readRanks = getCachedRanksResponse,
  readTrend = readCvRankTrendV3Snapshots,
  getCatalog = getReadyCvTrendCatalog,
  getBatch = () => ranksCache.cvTrendSnapshots,
  getRankVersion = () => ranksCache.cvContentSha1,
} = {}) {
  const normalizedCvName = normalizeTextValue(cvName);
  const normalizedProfileId = normalizeTextValue(profileId);
  const catalog = await getCatalog();
  if (!catalog?.length) return cvTrendCatalogPending;
  const { entry, status } = resolveCvTrendIdentity(catalog, normalizedCvName, normalizedProfileId);
  const cvKey = getCvCatalogTrendKey(entry);
  if (!cvKey) return unconfirmedCvTrend(status === 409 ? 409 : 404);
  const rankData = await readRanks().then(({ response }) => response).catch((error) => {
    void logger.operation("cv_trend_rank_badges_read_failed", { cvName: normalizedCvName }, "warn", error);
    return null;
  });
  const batch = getBatch();
  const sourceVersion = JSON.stringify([
    getRankVersion(), batch?.contentSha1, rankData ? getRanksResponseCacheValidator(rankData) : "",
  ]);
  const cacheKey = JSON.stringify([RANK_TRENDS_RESPONSE_SCHEMA_VERSION, "cv-v3", cvKey]);
  const cached = rankTrendsCache.get(cacheKey);
  const matchingCache = cached?.sourceVersion === sourceVersion && cached.catalogRef?.deref() === catalog ? cached : null;
  if (matchingCache?.response && isRankDerivedCacheEntryFresh(matchingCache.loadedAt)) {
    return matchingCache.response;
  }
  if (matchingCache?.loadPromise) {
    return matchingCache.loadPromise;
  }
  const catalogRef = new WeakRef(catalog);

  const loadPromise = (async () => {
    const trendSnapshots = batch?.requestedKeys?.has(cvKey)
      ? batch
      : await readTrend([cvKey]).catch((error) => {
        void logger.operation("cv_trend_v3_read_failed", { cvName: normalizedCvName }, "warn", error);
        return null;
      });
    const response = buildCvTrendResponseWithRanks({
      cvName: normalizedCvName,
      profileId: normalizedProfileId,
      catalog,
      rankData,
      trendSnapshots,
    });
    // The batch path has no asynchronous read before the cache entry is set.
    await Promise.resolve();
    if (rankTrendsCache.get(cacheKey)?.loadPromise === loadPromise) {
      if (response.status === 503 || !rankData) {
        if (matchingCache?.response) {
          rankTrendsCache.set(cacheKey, matchingCache);
          return matchingCache.response;
        }
        rankTrendsCache.delete(cacheKey);
      } else {
        rankTrendsCache.set(cacheKey, { response, sourceVersion, catalogRef, loadedAt: Date.now() });
      }
    }
    return response;
  })();

  rankTrendsCache.set(cacheKey, { loadPromise, sourceVersion, catalogRef });
  try {
    return await loadPromise;
  } catch (error) {
    if (rankTrendsCache.get(cacheKey)?.loadPromise === loadPromise) rankTrendsCache.delete(cacheKey);
    throw error;
  }
}

export async function getCachedRankTrendResponse(platform, dramaId, requestedKind = "") {
  const normalizedPlatform = String(platform ?? "").trim();
  const normalizedDramaId = String(dramaId ?? "").trim();

  if (normalizedPlatform === "missevan" && !isNumericId(normalizedDramaId)) {
    const windowEndDateHint = await getNormalRankTrendWindowEndDate("");
    // The publication metadata invalidates the response without reading its entity.
    // With no publication date, the normal derived-cache expiry still refreshes it.
    const cacheKey = getRankTrendCacheKey(
      normalizedPlatform,
      normalizedDramaId,
      "",
      `${MISSEVAN_PEAK_SERIES_TREND_V2_KEY}:${normalizeTextValue(ranksCache.meta?.normal?.updatedAt)}`,
      windowEndDateHint
    );
    const now = Date.now();
    const cached = rankTrendsCache.get(cacheKey);
    if (cached?.response && isRankDerivedCacheEntryFresh(cached.loadedAt, now)) {
      return cached.response;
    }
    if (cached?.loadPromise) {
      return cached.loadPromise;
    }

    const loadPromise = (async () => {
      let peakSnapshot = null;
      let readFailed = false;
      try {
        peakSnapshot = await readPeakRankTrendV2Snapshot(normalizedDramaId);
      } catch (error) {
        readFailed = true;
        void logger.operation(
          "peak_trend_v2_read_failed",
          { dramaId: normalizedDramaId },
          "warn",
          error
        );
      }
      const peakIndexDate = normalizeRankTrendDates(peakSnapshot).at(-1) || "";
      const windowEndDate = windowEndDateHint || peakIndexDate;
      const response = readFailed ? {
        success: false,
        status: 503,
        platform: normalizedPlatform,
        id: normalizedDramaId,
        message: "Rank trends are unavailable",
      } : buildPeakSeriesTrendResponse({
        id: normalizedDramaId,
        peakSnapshot,
        windowEndDate,
      });
      if (response && typeof response === "object") {
        response.schemaVersion = RANK_TRENDS_RESPONSE_SCHEMA_VERSION;
      }
      if (response?.status === 503 && cached?.response) {
        rankTrendsCache.set(cacheKey, {
          response: cached.response,
          loadedAt: cached.loadedAt,
          loadPromise: null,
        });
        return cached.response;
      }
      if (response?.status === 503) {
        rankTrendsCache.delete(cacheKey);
        return response;
      }
      if (rankTrendsCache.get(cacheKey)?.loadPromise === loadPromise) {
        rankTrendsCache.set(cacheKey, {
          response,
          loadedAt: Date.now(),
          loadPromise: null,
        });
      }
      return response;
    })();

    pruneRankTrendCacheEntries(normalizedPlatform, normalizedDramaId, cacheKey);
    rankTrendsCache.set(cacheKey, {
      response: null,
      loadedAt: 0,
      loadPromise,
    });

    try {
      return await loadPromise;
    } catch (error) {
      rankTrendsCache.delete(cacheKey);
      throw error;
    }
  }

  if (String(requestedKind ?? "").trim() === "weekly_playback") {
    return getCachedWeeklyRankTrendResponse(normalizedPlatform, normalizedDramaId);
  }

  let aggregateSnapshot = null;
  try {
    aggregateSnapshot = await getCachedRankTrendAggregateSnapshot(normalizedPlatform, {
      ids: [normalizedDramaId],
    });
  } catch (_) {
    aggregateSnapshot = null;
  }

  const metricSampleCount = countValidMetricSamples({
    platform: normalizedPlatform,
    aggregateSnapshot,
    id: normalizedDramaId,
  });
  if (metricSampleCount < 5) {
    const weeklyPlaybackSnapshot = await getCachedWeeklyPlaybackSnapshot(normalizedPlatform, {
      ids: [normalizedDramaId],
    }).catch(() => null);
    if (weeklyPlaybackSnapshot) {
      const response = buildWeeklyPlaybackTrendResponse({
        platform: normalizedPlatform,
        id: normalizedDramaId,
        weeklyPlaybackSnapshot,
        metricAggregateSnapshot: aggregateSnapshot,
        allowMetricFallback: false,
      });
      if (response && typeof response === "object") {
        response.schemaVersion = RANK_TRENDS_RESPONSE_SCHEMA_VERSION;
      }
      return response;
    }
    if (!aggregateSnapshot) {
      return {
        success: false,
        status: 503,
        platform: normalizedPlatform,
        id: normalizedDramaId,
        kind: "weekly_playback",
        message: "Rank trends are unavailable",
      };
    }
    return buildWeeklyPlaybackTrendResponse({
      platform: normalizedPlatform,
      id: normalizedDramaId,
      weeklyPlaybackSnapshot: null,
      metricAggregateSnapshot: aggregateSnapshot,
      allowMetricFallback: false,
    });
  }

  const hasUsableAggregate = isRankTrendAggregateSnapshot(aggregateSnapshot, normalizedPlatform);
  const aggregateDates = hasUsableAggregate ? normalizeRankTrendDates(aggregateSnapshot) : [];
  const latestIndexDate = aggregateDates.at(-1) || "";
  const windowEndDate = await getNormalRankTrendWindowEndDate(latestIndexDate);
  const aggregateSourceVersion = hasUsableAggregate
    ? String(aggregateSnapshot?.updated_at ?? aggregateSnapshot?.updatedAt ?? "").trim()
    : "unavailable";
  const cacheKey = getRankTrendCacheKey(
    normalizedPlatform,
    normalizedDramaId,
    latestIndexDate,
    aggregateSourceVersion,
    windowEndDate
  );
  const now = Date.now();
  const cached = rankTrendsCache.get(cacheKey);
  if (cached?.response && isRankDerivedCacheEntryFresh(cached.loadedAt, now)) {
    return cached.response;
  }
  if (cached?.loadPromise) {
    return cached.loadPromise;
  }

  const loadPromise = (async () => {
    const response = buildAggregatedRankTrendResponse({
      platform: normalizedPlatform,
      id: normalizedDramaId,
      aggregateSnapshot,
      windowEndDate,
    });
    const lastRank = aggregateSnapshot?.dramas?.[normalizedDramaId]?.lastRank;
    if (response?.success && lastRank?.date && Array.isArray(lastRank?.ranks)) {
      const hasLastRankDate = response.rankHistory?.some((entry) => entry?.date === lastRank.date);
      if (!hasLastRankDate) {
        response.rankHistory = [
          ...(Array.isArray(response.rankHistory) ? response.rankHistory : []),
          { date: lastRank.date, ranks: lastRank.ranks },
        ].sort((left, right) => left.date.localeCompare(right.date));
      }
    }
    if (response && typeof response === "object") {
      response.schemaVersion = RANK_TRENDS_RESPONSE_SCHEMA_VERSION;
    }
    await Promise.resolve();
    if (rankTrendsCache.get(cacheKey)?.loadPromise === loadPromise) {
      rankTrendsCache.set(cacheKey, {
        response,
        loadedAt: Date.now(),
        loadPromise: null,
      });
    }
    return response;
  })();

  pruneRankTrendCacheEntries(normalizedPlatform, normalizedDramaId, cacheKey);
  rankTrendsCache.set(cacheKey, {
    response: null,
    loadedAt: 0,
    loadPromise,
  });

  try {
    return await loadPromise;
  } catch (error) {
    rankTrendsCache.delete(cacheKey);
    throw error;
  }
}

function normalizeMissevanSeasonRecord(node, fallbackSeriesTitle = "", seasonKey = "") {
  const dramaId = Number(node?.dramaId ?? 0);
  if (!Number.isFinite(dramaId) || dramaId <= 0) {
    return null;
  }

  const title = normalizeTextValue(node?.title);
  const aliases = getDramaSearchAliases(node);
  const seriesTitle = normalizeTextValue(node?.seriesTitle || fallbackSeriesTitle || title);
  const cvroles = normalizeStringMap(node?.cvroles);
  const cvnames = normalizeStringMap(node?.cvnames);
  const author = normalizeTextValue(node?.author);
  return {
    title,
    aliases,
    dramaId,
    soundIds: normalizeStringIdArray(node?.soundIds, 500),
    ...(Array.isArray(node?.paidSoundIds) ? {
      paidSoundIds: normalizeStringIdArray(node.paidSoundIds, 500)
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    } : {}),
    price: normalizeMissevanNonnegativeNumber(node?.price),
    vipPrice: normalizeMissevanNonnegativeNumber(node?.vip_price),
    episodePrice: normalizeMissevanNonnegativeNumber(node?.episode_price),
    maincvs: normalizeNumericArray(node?.maincvs, 20),
    type: normalizeOptionalFiniteNumber(node?.type),
    cvroles,
    cvnames,
    catalog: normalizeOptionalFiniteNumber(node?.catalog),
    createTime: normalizeTextValue(node?.createTime),
    author,
    seriesTitle,
    needpay: Boolean(node?.needpay),
    is_member: Boolean(node?.is_member),
    cover: normalizeTextValue(node?.cover),
    seasonKey: normalizeTextValue(seasonKey),
    searchPinyinTokens: buildCombinedPinyinSearchTokens([
      title,
      aliases,
      seriesTitle,
      Object.values(cvnames),
      Object.values(cvroles),
      author,
    ]),
    searchPinyinUnits: buildCombinedPinyinSearchUnits([
      stripSearchSeasonSuffix(title),
      aliases,
      stripSearchSeasonSuffix(seriesTitle),
      Object.values(cvnames),
      Object.values(cvroles),
      author,
    ]),
  };
}

function isMissevanFlatSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return false;
  }

  const entries = Object.entries(snapshot);
  if (!entries.length) {
    return true;
  }

  return entries.some(([key, node]) => {
    const normalized = normalizeMissevanSeasonRecord(node, "", key);
    return normalized && String(normalized.dramaId) === String(key).trim();
  });
}

function getMissevanLibraryRecordsFromSnapshot(snapshot) {
  const safeSnapshot =
    snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
      ? snapshot
      : createEmptyMissevanInfoSnapshot();
  const flatRecords = [];
  const byDramaId = new Map();

  if (isMissevanFlatSnapshot(safeSnapshot)) {
    Object.entries(safeSnapshot).forEach(([dramaId, node]) => {
      const normalized = normalizeMissevanSeasonRecord(
        node,
        node?.seriesTitle || node?.title || "",
        dramaId
      );
      if (!normalized) {
        return;
      }
      flatRecords.push(normalized);
      byDramaId.set(String(normalized.dramaId), normalized);
    });
    return { flatRecords, byDramaId };
  }

  Object.entries(safeSnapshot).forEach(([seriesTitle, seasons]) => {
    Object.entries(seasons || {}).forEach(([seasonKey, node]) => {
      const normalized = normalizeMissevanSeasonRecord(node, seriesTitle, seasonKey);
      if (!normalized) {
        return;
      }
      flatRecords.push(normalized);
      byDramaId.set(String(normalized.dramaId), normalized);
    });
  });

  return { flatRecords, byDramaId };
}

function applyInfoStoreSnapshot(store, snapshot) {
  const safeSnapshot =
    snapshot && typeof snapshot === "object"
      ? snapshot
      : store.platform === "manbo"
        ? createEmptyManboInfoSnapshot()
        : store.platform === "cv"
          ? createEmptyCvInfoSnapshot()
          : createEmptyMissevanInfoSnapshot();

  if (store.platform === "cv") {
    const records = Array.isArray(safeSnapshot.records)
      ? safeSnapshot.records.filter((record) => normalizeTextValue(record?.name))
      : [];
    store.snapshot = {
      schemaVersion: 1,
      updatedAt: Date.now(),
      records,
      diagnostics: safeSnapshot.diagnostics || createEmptyCvInfoSnapshot().diagnostics,
    };
    store.records = records;
    store.byDramaId = new Map();
  } else if (store.platform === "manbo") {
    const records = (Array.isArray(safeSnapshot.records) ? safeSnapshot.records : [])
      .map((record) => normalizeManboLibraryRecord(record))
      .filter(Boolean);
    store.snapshot = {
      version: Number(safeSnapshot.version ?? 1) || 1,
      updatedAt: Number(safeSnapshot.updatedAt ?? 0) || Date.now(),
      records,
    };
    store.records = records;
    store.byDramaId = new Map(records.map((record) => [record.dramaId, record]));
  } else {
    const { flatRecords, byDramaId } = getMissevanLibraryRecordsFromSnapshot(safeSnapshot);
    store.snapshot = safeSnapshot;
    store.records = flatRecords;
    store.byDramaId = byDramaId;
  }

  store.loaded = true;
  store.lastLoadedAt = Date.now();
}

export function getInfoStoreReadFailureSnapshot(store) {
  if (store?.loaded && store?.snapshot) {
    return cloneJson(store.snapshot);
  }
  return null;
}

function getInfoStores() {
  return [manboInfoStore, missevanInfoStore, cvInfoStore];
}

function parseInfoV2Meta(raw, store) {
  try {
    const meta = typeof raw === "string" ? JSON.parse(raw) : raw;
    const expectedKey = INFO_V2_KEYS[store.platform];
    if (
      Number(meta?.schemaVersion) !== INFO_META_SCHEMA_VERSIONS[store.platform] ||
      String(meta?.dataKey ?? "") !== expectedKey ||
      !/^[a-f0-9]{40}$/i.test(String(meta?.contentSha1 ?? "")) ||
      !Number.isSafeInteger(Number(meta?.bytes)) ||
      Number(meta?.bytes) < 0 ||
      !normalizeTextValue(meta?.updatedAt)
    ) {
      return null;
    }
    return meta;
  } catch (_) {
    return null;
  }
}

function getSha1(value) {
  return createHash("sha1").update(String(value ?? ""), "utf8").digest("hex");
}

function parseInfoStoreSnapshot(raw, store) {
  if (store.platform === "cv") {
    return parseCvIdMapSnapshot(raw);
  }
  return store.platform === "manbo"
    ? parseManboInfoSnapshotPreservingCvIds(raw)
    : JSON.parse(raw);
}

function logCvInfoDiagnostics(store, snapshot, contentSha1) {
  if (store.platform !== "cv" || store.diagnosticsSha1 === contentSha1) {
    return;
  }
  store.diagnosticsSha1 = contentSha1;
  const diagnostics = snapshot?.diagnostics || {};
  if (
    Number(diagnostics.duplicatePlatformIdCount) > 0 ||
    Number(diagnostics.invalidIdCount) > 0 ||
    Number(diagnostics.noIdRecordCount) > 0
  ) {
    void logger.warn("cv_info_data_quality", {
      contentSha1,
      duplicatePlatformIdCount: Number(diagnostics.duplicatePlatformIdCount) || 0,
      duplicatePlatformIds: Array.isArray(diagnostics.duplicatePlatformIds)
        ? diagnostics.duplicatePlatformIds
        : [],
      invalidIdCount: Number(diagnostics.invalidIdCount) || 0,
      noIdRecordCount: Number(diagnostics.noIdRecordCount) || 0,
    });
  }
}

async function loadInfoStoresV2() {
  if (infoStoresV2LoadPromise) {
    return infoStoresV2LoadPromise;
  }
  infoStoresV2LoadPromise = (async () => {
    const stores = getInfoStores();
    let unavailableStores = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const rawMetas = await readUpstashData([
        "MGET",
        ...stores.map((store) => INFO_V2_META_KEYS[store.platform]),
      ], {
        source: "info_meta_v2",
        key: stores.map((store) => INFO_V2_META_KEYS[store.platform]).join(","),
      });
      const metas = stores.map((store, index) => parseInfoV2Meta(rawMetas?.[index], store));
      const changedStores = stores.filter((store, index) =>
        metas[index] && (!store.loaded || store.contentSha1 !== metas[index].contentSha1)
      );
      const rawSnapshots = changedStores.length
        ? await readUpstashData([
            "MGET",
            ...changedStores.map((store) => INFO_V2_KEYS[store.platform]),
          ], {
            source: "info_body_v2",
            key: changedStores.map((store) => INFO_V2_KEYS[store.platform]).join(","),
            fallbackReason: attempt ? "sha_retry" : "",
          })
        : [];
      const prepared = new Map();
      let shouldRetry = false;
      changedStores.forEach((store, index) => {
        const raw = rawSnapshots?.[index];
        const meta = metas[stores.indexOf(store)];
        if (
          typeof raw !== "string" ||
          getSha1(raw) !== meta.contentSha1 ||
          Buffer.byteLength(raw, "utf8") !== Number(meta.bytes)
        ) {
          shouldRetry = true;
          return;
        }
        try {
          prepared.set(store, { snapshot: parseInfoStoreSnapshot(raw, store), meta });
        } catch (_) {
          shouldRetry = true;
        }
      });
      if (shouldRetry && attempt === 0) {
        continue;
      }
      unavailableStores = [];
      stores.forEach((store, index) => {
        const preparedEntry = prepared.get(store);
        if (preparedEntry) {
          applyInfoStoreSnapshot(store, preparedEntry.snapshot);
          logCvInfoDiagnostics(
            store,
            preparedEntry.snapshot,
            preparedEntry.meta.contentSha1
          );
          store.contentSha1 = preparedEntry.meta.contentSha1;
          store.dataSource = store.platform === "cv" ? "cvid-map:v1" : "v2";
          store.remoteAvailable = true;
          return;
        }
        if (metas[index] && store.loaded && store.contentSha1 === metas[index].contentSha1) {
          store.lastLoadedAt = Date.now();
          store.remoteAvailable = true;
          return;
        }
        store.remoteAvailable = store.loaded;
        unavailableStores.push(store);
      });
      break;
    }
    if (unavailableStores.length) {
      throw new Error(`Info v2 unavailable: ${unavailableStores.map((store) => store.platform).join(", ")}`);
    }
  })().finally(() => {
    infoStoresV2LoadPromise = null;
  });
  return infoStoresV2LoadPromise;
}

async function ensureInfoStoreLoaded(store, forceRefresh = false) {
  if (!runtimePolicy.cloudData) return store;
  const refreshIntervalMs = INFO_STORE_META_POLL_INTERVAL_MS;
  if (
    store.loaded &&
    !forceRefresh &&
    Date.now() - store.lastLoadedAt < refreshIntervalMs
  ) {
    return store;
  }

  if (store.loadPromise) {
    await store.loadPromise;
    return store;
  }

  store.loadPromise = (async () => {
    try {
      if (!upstashClient.enabled) {
        throw new Error("Upstash Redis is not configured");
      }
      await loadInfoStoresV2();
    } catch (error) {
      if (!store.loaded) {
        applyInfoStoreSnapshot(
          store,
          store.platform === "manbo"
            ? createEmptyManboInfoSnapshot()
            : store.platform === "cv"
              ? createEmptyCvInfoSnapshot()
              : createEmptyMissevanInfoSnapshot()
        );
      }
      void logger.error("info_store_load_failed", error, { platform: store.platform });
    } finally {
      store.loadPromise = null;
    }
  })();

  await store.loadPromise;
  return store;
}

async function ensureInfoStoreReadyForSearch(store) {
  if (!runtimePolicy.cloudData) return store;
  if (!store.loaded) {
    return ensureInfoStoreLoaded(store);
  }
  const refreshIntervalMs = INFO_STORE_META_POLL_INTERVAL_MS;
  if (Date.now() - store.lastLoadedAt >= refreshIntervalMs && !store.loadPromise) {
    void ensureInfoStoreLoaded(store).catch((error) => {
      void logger.warn("info_store_background_refresh_failed", {
        platform: store.platform,
        errorMessage: formatImageProxyError(error),
      });
    });
  }
  return store;
}

async function waitForMissevanInfoStore(signal) {
  signal?.throwIfAborted();
  const store = await waitForPromiseWithSignal(ensureInfoStoreReadyForSearch(missevanInfoStore), signal);
  signal?.throwIfAborted();
  return store;
}

async function readNewDramaIdsSnapshot() {
  if (!runtimePolicy.cloudData) return createEmptyNewDramaIdsSnapshot();
  if (upstashClient.enabled) {
    try {
      const raw = await upstashClient.command(["GET", newDramaIdsStore.key]);
      if (raw) {
        return normalizeNewDramaIdsSnapshot(JSON.parse(raw));
      }
    } catch (error) {
      void logger.error("new_drama_ids_upstash_read_failed", error, { key: newDramaIdsStore.key });
    }
  }

  const localSnapshot = await readJsonFileIfExists(newDramaIdsStore.fallbackPath);
  if (localSnapshot) {
    return normalizeNewDramaIdsSnapshot(localSnapshot);
  }

  return createEmptyNewDramaIdsSnapshot();
}

function applyNewDramaIdsSnapshot(snapshot) {
  newDramaIdsStore.snapshot = normalizeNewDramaIdsSnapshot(snapshot);
  newDramaIdsStore.loaded = true;
}

async function ensureNewDramaIdsLoaded(forceRefresh = false) {
  if (newDramaIdsStore.loaded && !forceRefresh) {
    return newDramaIdsStore.snapshot;
  }

  if (newDramaIdsStore.loadPromise) {
    await newDramaIdsStore.loadPromise;
    return newDramaIdsStore.snapshot;
  }

  newDramaIdsStore.loadPromise = (async () => {
    try {
      applyNewDramaIdsSnapshot(await readNewDramaIdsSnapshot());
    } catch (error) {
      if (!newDramaIdsStore.loaded) {
        applyNewDramaIdsSnapshot(createEmptyNewDramaIdsSnapshot());
      }
      void logger.error("new_drama_ids_snapshot_load_failed", error);
    } finally {
      newDramaIdsStore.loadPromise = null;
    }
  })();

  await newDramaIdsStore.loadPromise;
  return newDramaIdsStore.snapshot;
}

async function persistNewDramaIdsSnapshot(snapshot) {
  if (!runtimePolicy.cloudData) return;
  const normalizedSnapshot = normalizeNewDramaIdsSnapshot(snapshot);
  const payload = JSON.stringify(normalizedSnapshot);
  if (upstashClient.enabled) {
    await upstashClient.command(["SET", newDramaIdsStore.key, payload]);
  } else {
    await fs.mkdir(path.dirname(newDramaIdsStore.fallbackPath), { recursive: true });
    await fs.writeFile(newDramaIdsStore.fallbackPath, payload, "utf8");
  }
  applyNewDramaIdsSnapshot(normalizedSnapshot);
}

function queueNewDramaIdsAppend(platform, ids) {
  if (!runtimePolicy.cloudData) return Promise.resolve();
  const normalizedIds = normalizeStringIdArray(ids, 5000);
  if (!normalizedIds.length || !["manbo", "missevan"].includes(platform)) {
    return Promise.resolve();
  }

  newDramaIdsStore.writePromise = newDramaIdsStore.writePromise
    .catch(() => {})
    .then(async () => {
      const snapshot = cloneJson(await ensureNewDramaIdsLoaded(true));
      const merged = {
        ...createEmptyNewDramaIdsSnapshot(),
        ...snapshot,
      };
      merged[platform] = normalizeStringIdArray(
        []
          .concat(Array.isArray(merged[platform]) ? merged[platform] : [])
          .concat(normalizedIds),
        5000
      );
      await persistNewDramaIdsSnapshot(merged);
    });

  return newDramaIdsStore.writePromise;
}

async function filterUntrackedNewDramaIds(platform, ids) {
  if (!runtimePolicy.cloudData) return [];
  const normalizedIds = normalizeStringIdArray(ids, 5000);
  if (!normalizedIds.length || !["manbo", "missevan"].includes(platform)) {
    return [];
  }

  const store = getInfoStore(platform);
  await ensureInfoStoreLoaded(store, true);
  return normalizedIds.filter((id) => !store.byDramaId.has(String(id)));
}

function fireAndForget(label, task) {
  setTimeout(() => {
    Promise.resolve()
      .then(task)
      .catch((error) => {
        void logger.error("background_task_failed", error, { label });
      });
  }, 0);
}

async function mapWithConcurrency(items, limit, mapper) {
  const source = Array.isArray(items) ? items : [];
  const results = new Array(source.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(Number(limit) || 1, source.length || 1));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < source.length) {
        const currentIndex = cursor;
        cursor += 1;
        results[currentIndex] = await mapper(source[currentIndex], currentIndex);
      }
    })
  );

  return results;
}

function getSearchFieldScore(value, rawKeyword, normalizedKeyword) {
  const rawValue = normalizeTextValue(value);
  if (!rawValue) {
    return 0;
  }
  if (rawValue === rawKeyword) {
    return 900;
  }

  const normalizedValue = normalizeSearchText(rawValue);
  if (!normalizedValue || !normalizedKeyword) {
    return 0;
  }
  if (normalizedValue === normalizedKeyword) {
    return 780;
  }
  if (
    normalizedValue.startsWith(normalizedKeyword) &&
    isCompleteSearchTermPrefix(rawValue, rawKeyword)
  ) {
    return 700;
  }
  if (normalizedValue.startsWith(normalizedKeyword)) {
    return 620;
  }
  if (normalizedValue.includes(normalizedKeyword)) {
    return 460;
  }
  return 0;
}

function getWeightedSearchScore(entries, rawKeyword, normalizedKeyword) {
  const normalizedKeywords = (Array.isArray(normalizedKeyword)
    ? normalizedKeyword
    : [normalizedKeyword]
  ).filter(Boolean);
  let bestScore = 0;
  entries.forEach(({ value, boost = 0 }) => {
    const values = Array.isArray(value) ? value : [value];
    values.forEach((item) => {
      const score = Math.max(
        0,
        ...normalizedKeywords.map((keyword) => getSearchFieldScore(item, rawKeyword, keyword))
      );
      if (score > 0) {
        bestScore = Math.max(bestScore, score + boost);
      }
    });
  });
  return bestScore;
}

function getPinyinSearchWindowScore(unit, normalizedKeyword) {
  const syllables = Array.isArray(unit?.syllables)
    ? unit.syllables.map((item) => normalizeSearchText(item)).filter(Boolean)
    : [];
  if (!syllables.length || !normalizedKeyword) {
    return 0;
  }

  let bestScore = 0;
  for (let start = 0; start < syllables.length; start += 1) {
    let joined = "";
    for (let end = start; end < syllables.length; end += 1) {
      joined += syllables[end];
      if (joined !== normalizedKeyword) {
        continue;
      }
      if (start === 0 && end === syllables.length - 1) {
        bestScore = Math.max(bestScore, 780);
      } else if (start === 0) {
        bestScore = Math.max(bestScore, 620);
      } else {
        bestScore = Math.max(bestScore, 460);
      }
    }
  }
  return bestScore;
}

function getPinyinInitialsScore(unit, normalizedKeyword) {
  const initials = normalizeSearchText(unit?.initials);
  if (!initials || !normalizedKeyword) {
    return 0;
  }
  if (initials === normalizedKeyword) {
    return 780;
  }
  if (initials.startsWith(normalizedKeyword)) {
    return 620;
  }
  if (initials.includes(normalizedKeyword)) {
    return 460;
  }
  return 0;
}

function getPinyinSearchUnitScore(units, rawKeyword) {
  const normalizedKeyword = normalizeSearchText(rawKeyword);
  if (!normalizedKeyword) {
    return 0;
  }

  const keywordHasHan = /\p{Script=Han}/u.test(String(rawKeyword ?? ""));
  const queryUnits = keywordHasHan ? buildPinyinSearchUnits(rawKeyword) : [];
  const queryFull = queryUnits.length
    ? normalizeSearchText(queryUnits.flatMap((unit) => unit.syllables || []).join(""))
    : normalizedKeyword;
  const safeUnits = Array.isArray(units) ? units : [];

  return safeUnits.reduce((bestScore, unit) => {
    const fullScore = getPinyinSearchWindowScore(unit, queryFull);
    const initialsScore = keywordHasHan ? 0 : getPinyinInitialsScore(unit, normalizedKeyword);
    return Math.max(bestScore, fullScore, initialsScore);
  }, 0);
}

function getWeightedPinyinSearchScore(entries, rawKeyword) {
  let bestScore = 0;
  entries.forEach(({ value, boost = 0 }) => {
    const score = getPinyinSearchUnitScore(value, rawKeyword);
    if (score > 0) {
      bestScore = Math.max(bestScore, score + boost);
    }
  });
  return bestScore;
}

function buildSearchKeywordVariants(rawKeyword) {
  const pinyinTokens = /\p{Script=Han}/u.test(String(rawKeyword ?? ""))
    ? buildPinyinFullSearchTokens(rawKeyword)
    : buildPinyinSearchTokens(rawKeyword);
  return Array.from(
    new Set([normalizeSearchText(rawKeyword), ...pinyinTokens].filter(Boolean))
  );
}

const SEARCH_CATEGORY_TERMS = Object.freeze([
  { key: "audio_comic", terms: ["有声漫画", "有声漫"] },
  { key: "audio_drama", terms: ["有声剧"] },
  { key: "radio_drama", terms: ["广播剧"] },
]);

const MANBO_CATEGORY_ALIASES = Object.freeze({
  radio_drama: ["广播剧"],
  audio_drama: ["有声剧", "有声书"],
  audio_comic: ["有声漫", "有声漫画"],
});

const MISSEVAN_CATEGORY_CATALOGS = Object.freeze({
  radio_drama: [89, 90],
  audio_drama: 93,
  audio_comic: 96,
});

const CONTENT_TYPE_LABEL_BY_CATEGORY = Object.freeze({
  radio_drama: "广播剧",
  audio_drama: "有声剧",
  audio_comic: "有声漫",
});

function getExactSearchCategory(rawKeyword) {
  const normalizedKeyword = normalizeSearchText(rawKeyword);
  if (!normalizedKeyword) {
    return null;
  }

  return SEARCH_CATEGORY_TERMS.find((category) =>
    category.terms.some((term) => normalizeSearchText(term) === normalizedKeyword)
  )?.key || null;
}

const MISSEVAN_CONTENT_TYPE_BY_CATALOG = Object.freeze(
  Object.fromEntries(
    Object.entries(MISSEVAN_CATEGORY_CATALOGS).flatMap(([category, catalogs]) =>
      (Array.isArray(catalogs) ? catalogs : [catalogs]).map((catalog) => [
        catalog,
        CONTENT_TYPE_LABEL_BY_CATEGORY[category],
      ])
    )
  )
);

function getMissevanContentTypeLabel(record) {
  return MISSEVAN_CONTENT_TYPE_BY_CATALOG[Number(record?.catalog ?? 0)] || "";
}

function getManboContentTypeLabel(record) {
  const catalogName = normalizeTextValue(record?.catalogName);
  if (recordTextIncludesAny(catalogName, MANBO_CATEGORY_ALIASES.radio_drama)) {
    return CONTENT_TYPE_LABEL_BY_CATEGORY.radio_drama;
  }
  if (recordTextIncludesAny(catalogName, MANBO_CATEGORY_ALIASES.audio_drama)) {
    return CONTENT_TYPE_LABEL_BY_CATEGORY.audio_drama;
  }
  if (
    recordTextIncludesAny(catalogName, MANBO_CATEGORY_ALIASES.audio_comic) ||
    recordTextIncludesAny(
      [record?.genre, record?.name, record?.seriesTitle],
      MANBO_CATEGORY_ALIASES.audio_comic
    )
  ) {
    return CONTENT_TYPE_LABEL_BY_CATEGORY.audio_comic;
  }
  return "";
}

function getMissevanPaymentLabel(card) {
  if (card?.is_member) {
    return "会员";
  }
  return Number(card?.price ?? 0) > 0 || Number(card?.member_price ?? 0) > 0
    ? "付费"
    : "免费";
}

function getManboPaymentLabel(card) {
  if (card?.is_member) {
    return "会员";
  }
  if (card?.search_source === "manbo_api") {
    return Number(card?.price ?? 0) > 100 ? "付费" : "免费";
  }
  return ["season", "episode"].includes(String(card?.revenue_type ?? ""))
    ? "付费"
    : "免费";
}

function escapeRegExp(value) {
  return String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pushSearchBranch(branches, keyword, category = null) {
  const rawKeyword = normalizeTextValue(keyword);
  if (!rawKeyword) {
    return;
  }
  const normalizedKeyword = normalizeSearchText(rawKeyword);
  if (!normalizedKeyword) {
    return;
  }

  const hasBranch = (branchKeyword) => branches.some(
    (branch) =>
      branch.category === category &&
      normalizeSearchText(branch.keyword) === branchKeyword
  );
  if (!hasBranch(normalizedKeyword)) {
    branches.push({ keyword: rawKeyword, category });
  }

  const strippedKeyword = stripSearchSeasonSuffix(rawKeyword);
  const normalizedStrippedKeyword = normalizeSearchText(strippedKeyword);
  if (
    normalizedStrippedKeyword &&
    normalizedStrippedKeyword !== normalizedKeyword &&
    !hasBranch(normalizedStrippedKeyword)
  ) {
    branches.push({ keyword: strippedKeyword, category });
  }
}

function buildSearchBranches(keyword) {
  const rawKeyword = normalizeTextValue(keyword);
  const branches = [];
  pushSearchBranch(branches, rawKeyword);
  if (!rawKeyword) {
    return branches;
  }

  const normalizedKeyword = normalizeSearchText(rawKeyword);
  for (const category of SEARCH_CATEGORY_TERMS) {
    for (const term of category.terms) {
      const normalizedTerm = normalizeSearchText(term);
      if (!normalizedTerm || !normalizedKeyword.includes(normalizedTerm)) {
        continue;
      }

      const splitKeyword = normalizeTextValue(
        rawKeyword.replace(new RegExp(escapeRegExp(term), "g"), "")
      );
      if (!splitKeyword || normalizeSearchText(splitKeyword) === normalizedKeyword) {
        continue;
      }

      pushSearchBranch(branches, splitKeyword, category.key);
      return branches;
    }
  }

  return branches;
}

const QUERY_COMMA_SEPARATOR_PATTERN = /[,，]+/u;
const QUERY_SPACE_SEPARATOR_PATTERN = /\s+/u;
const QUERY_SEASON_PART_PATTERN = /^[上中下前后]$/u;
const CHINESE_NUMBER_PATTERN = "[0-9零〇一二两三四五六七八九十百千万]+";
const QUERY_SEASON_TERM_PATTERN = new RegExp(
  `^(?:第\\s*${CHINESE_NUMBER_PATTERN}\\s*[季部册卷期集话章节]?|${CHINESE_NUMBER_PATTERN}\\s*[季部]|[上下]季|全一季)` +
    `(?:\\s*[（(【\\[]?[上中下前后]\\s*[）)】\\]]?)?$`,
  "u"
);

function isPureSeasonQueryTerm(value) {
  const text = normalizeTextValue(value);
  return Boolean(text && (QUERY_SEASON_PART_PATTERN.test(text) || QUERY_SEASON_TERM_PATTERN.test(text)));
}

function tokenizeSearchAndTerms(value) {
  const chunks = normalizeTextValue(value)
    .split(QUERY_SPACE_SEPARATOR_PATTERN)
    .map((item) => item.trim())
    .filter(Boolean);
  const terms = [];

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    if (
      QUERY_SEASON_TERM_PATTERN.test(chunk) &&
      QUERY_SEASON_PART_PATTERN.test(chunks[index + 1] || "")
    ) {
      terms.push(`${chunk} ${chunks[index + 1]}`);
      index += 1;
      continue;
    }
    terms.push(chunk);
  }

  return terms;
}

function parseLibrarySearchExpression(keyword) {
  const rawKeyword = normalizeTextValue(keyword);
  if (!rawKeyword) {
    return {
      groups: [],
      isCompound: false,
    };
  }

  const hasOrSeparator = QUERY_COMMA_SEPARATOR_PATTERN.test(rawKeyword);
  const groups = rawKeyword
    .split(QUERY_COMMA_SEPARATOR_PATTERN)
    .map((group) => tokenizeSearchAndTerms(group))
    .filter((terms) => terms.length > 0)
    .filter((terms) => !(hasOrSeparator && terms.every(isPureSeasonQueryTerm)))
    .map((terms) => ({ terms }));

  return {
    groups,
    isCompound: hasOrSeparator || groups.some((group) => group.terms.length > 1),
  };
}

function pickBestScoredItems(items) {
  const map = new Map();
  items.forEach((item) => {
    const key = String(item?.record?.dramaId ?? "");
    if (!key) {
      return;
    }
    const current = map.get(key);
    if (!current || Number(item?.score ?? 0) > Number(current?.score ?? 0)) {
      map.set(key, item);
    }
  });
  return map;
}

function mergeBestScoredItem(map, item) {
  const key = String(item?.record?.dramaId ?? "");
  if (!key) {
    return;
  }
  const current = map.get(key);
  if (!current || Number(item?.score ?? 0) > Number(current?.score ?? 0)) {
    map.set(key, item);
  }
}

function buildAndScoredMatches(records, terms, keyword, buildTermMatches) {
  const termMaps = terms.map((term) => pickBestScoredItems(buildTermMatches(records, term)));
  if (!termMaps.length || termMaps.some((map) => map.size === 0)) {
    return [];
  }

  const [firstMap, ...remainingMaps] = termMaps;
  const matches = [];
  firstMap.forEach((firstItem, key) => {
    if (!remainingMaps.every((map) => map.has(key))) {
      return;
    }
    const items = [firstItem, ...remainingMaps.map((map) => map.get(key))];
    matches.push({
      record: firstItem.record,
      score: items.reduce((total, item) => total + Number(item?.score ?? 0), 0),
    });
  });

  return sortScoredDramaRecords(matches, keyword);
}

function buildCompoundScoredMatches(records, keyword, buildTermMatches) {
  const expression = parseLibrarySearchExpression(keyword);
  if (!expression.isCompound) {
    return null;
  }

  const globalCategoryGroups = expression.groups.filter(
    (group) => group.terms.length === 1 && getExactSearchCategory(group.terms[0])
  );
  const regularGroups = expression.groups.filter(
    (group) => group.terms.length !== 1 || !getExactSearchCategory(group.terms[0])
  );
  const mergeGroups = (groups) => {
    const merged = new Map();
    groups.forEach((group) => {
      buildAndScoredMatches(records, group.terms, group.terms.join(" "), buildTermMatches)
        .forEach((item) => mergeBestScoredItem(merged, item));
    });
    return merged;
  };

  const regularMatches = mergeGroups(regularGroups);
  if (!globalCategoryGroups.length) {
    return sortScoredDramaRecords(Array.from(regularMatches.values()), keyword);
  }

  const categoryMatches = mergeGroups(globalCategoryGroups);
  if (!regularGroups.length) {
    return sortScoredDramaRecords(Array.from(categoryMatches.values()), keyword);
  }

  return sortScoredDramaRecords(
    Array.from(regularMatches.entries())
      .filter(([key]) => categoryMatches.has(key))
      .map(([, item]) => item),
    keyword
  );
}

function recordTextIncludesAny(values, terms) {
  const normalizedTerms = (Array.isArray(terms) ? terms : [])
    .map((term) => normalizeSearchText(term))
    .filter(Boolean);
  if (!normalizedTerms.length) {
    return false;
  }

  return (Array.isArray(values) ? values : [values]).some((value) => {
    const normalizedValue = normalizeSearchText(value);
    return normalizedValue && normalizedTerms.some((term) => normalizedValue.includes(term));
  });
}

function matchesManboSearchCategory(record, category) {
  if (!category) {
    return true;
  }

  const aliases = MANBO_CATEGORY_ALIASES[category] || [];
  if (recordTextIncludesAny(record?.catalogName, aliases)) {
    return true;
  }

  if (category === "audio_comic") {
    return recordTextIncludesAny(
      [record?.genre, record?.name, record?.seriesTitle],
      aliases
    );
  }

  return false;
}

function matchesMissevanSearchCategory(record, category) {
  if (!category) {
    return true;
  }

  const expectedCatalog = MISSEVAN_CATEGORY_CATALOGS[category];
  const expectedCatalogs = Array.isArray(expectedCatalog) ? expectedCatalog : [expectedCatalog];
  return expectedCatalogs.includes(Number(record?.catalog ?? 0));
}

function getManboRecordPinyinUnits(record) {
  if (Array.isArray(record?.searchPinyinUnits) && record.searchPinyinUnits.length) {
    return record.searchPinyinUnits;
  }
  return buildCombinedPinyinSearchUnits([
    stripSearchSeasonSuffix(record?.name),
    record?.aliases,
    record?.mainCvNicknames,
    record?.mainCvNames,
    record?.mainCvRoleNames,
    stripSearchSeasonSuffix(record?.seriesTitle),
    record?.author,
  ]);
}

function getMissevanRecordPinyinUnits(record) {
  if (Array.isArray(record?.searchPinyinUnits) && record.searchPinyinUnits.length) {
    return record.searchPinyinUnits;
  }
  return buildCombinedPinyinSearchUnits([
    stripSearchSeasonSuffix(record?.title),
    record?.aliases,
    stripSearchSeasonSuffix(record?.seriesTitle),
    Object.values(record?.cvnames || {}),
    Object.values(record?.cvroles || {}),
    record?.author,
  ]);
}

function getExactSeasonTitleSearchScore(value, rawKeyword, boost = 0) {
  const normalizedKeyword = normalizeSearchText(rawKeyword);
  const normalizedStrippedKeyword = normalizeSearchText(stripSearchSeasonSuffix(rawKeyword));
  if (
    !normalizedKeyword ||
    !normalizedStrippedKeyword ||
    normalizedKeyword === normalizedStrippedKeyword
  ) {
    return 0;
  }
  return normalizeSearchText(value) === normalizedKeyword ? 1080 + boost : 0;
}

function scoreManboLibraryRecord(record, keyword, options = {}) {
  const allowSeasonTerm = Boolean(options?.allowSeasonTerm);
  const rawKeyword = normalizeTextValue(keyword);
  const normalizedKeywords = buildSearchKeywordVariants(rawKeyword);
  if (!rawKeyword) {
    return 0;
  }
  if (record.dramaId === rawKeyword) {
    return 1200;
  }
  const textScore = getWeightedSearchScore(
    [
      { value: stripSearchSeasonSuffix(record.name), boost: 220 },
      { value: record.aliases, boost: 180 },
      { value: record.mainCvNicknames, boost: 150 },
      { value: record.mainCvNames, boost: 140 },
      { value: record.mainCvRoleNames, boost: 120 },
      { value: stripSearchSeasonSuffix(record.seriesTitle), boost: 100 },
      { value: record.author, boost: 90 },
    ],
    rawKeyword,
    normalizedKeywords
  );
  const pinyinScore = getWeightedPinyinSearchScore(
    [{ value: getManboRecordPinyinUnits(record), boost: 210 }],
    rawKeyword
  );
  const exactSeasonTitleScore = Math.max(
    getExactSeasonTitleSearchScore(record.name, rawKeyword, 20),
    getExactSeasonTitleSearchScore(record.seriesTitle, rawKeyword)
  );
  const seasonTermScore = allowSeasonTerm && isPureSeasonQueryTerm(rawKeyword)
    ? getWeightedSearchScore(
        [
          { value: record.name, boost: 40 },
          { value: record.seriesTitle, boost: 20 },
        ],
        rawKeyword,
        normalizeSearchText(rawKeyword)
      )
    : 0;
  return Math.max(exactSeasonTitleScore, seasonTermScore, textScore, pinyinScore);
}

function scoreMissevanLibraryRecord(record, keyword, options = {}) {
  const allowSeasonTerm = Boolean(options?.allowSeasonTerm);
  const rawKeyword = normalizeTextValue(keyword);
  const normalizedKeywords = buildSearchKeywordVariants(rawKeyword);
  if (!rawKeyword) {
    return 0;
  }
  if (String(record.dramaId) === rawKeyword) {
    return 1200;
  }
  if ((Array.isArray(record.soundIds) ? record.soundIds : []).includes(rawKeyword)) {
    return 1120;
  }
  const textScore = getWeightedSearchScore(
    [
      { value: stripSearchSeasonSuffix(record.title), boost: 220 },
      { value: record.aliases, boost: 180 },
      { value: stripSearchSeasonSuffix(record.seriesTitle), boost: 170 },
      { value: Object.values(record.cvnames || {}), boost: 150 },
      { value: Object.values(record.cvroles || {}), boost: 130 },
      { value: record.author, boost: 90 },
    ],
    rawKeyword,
    normalizedKeywords
  );
  const pinyinScore = getWeightedPinyinSearchScore(
    [{ value: getMissevanRecordPinyinUnits(record), boost: 210 }],
    rawKeyword
  );
  const exactSeasonTitleScore = Math.max(
    getExactSeasonTitleSearchScore(record.title, rawKeyword, 20),
    getExactSeasonTitleSearchScore(record.seriesTitle, rawKeyword)
  );
  const seasonTermScore = allowSeasonTerm && isPureSeasonQueryTerm(rawKeyword)
    ? getWeightedSearchScore(
        [
          { value: record.title, boost: 40 },
          { value: record.seriesTitle, boost: 20 },
        ],
        rawKeyword,
        normalizeSearchText(rawKeyword)
      )
    : 0;
  return Math.max(exactSeasonTitleScore, seasonTermScore, textScore, pinyinScore);
}

function buildScoredManboLibraryMatches(records, keyword, category = null, options = {}) {
  return sortScoredDramaRecords(records
    .filter((record) => matchesManboSearchCategory(record, category))
    .map((record) => ({
      record,
      score: scoreManboLibraryRecord(record, keyword, options),
    }))
    .filter((item) => item.score > 0), keyword);
}

function buildScoredMissevanLibraryMatches(records, keyword, category = null, options = {}) {
  return sortScoredDramaRecords(records
    .filter((record) => matchesMissevanSearchCategory(record, category))
    .map((record) => ({
      record,
      score: scoreMissevanLibraryRecord(record, keyword, options),
    }))
    .filter((item) => item.score > 0), keyword);
}

function buildScoredManboLibraryTermMatches(records, keyword) {
  const category = getExactSearchCategory(keyword);
  if (category) {
    return records
      .filter((record) => matchesManboSearchCategory(record, category))
      .map((record) => ({ record, score: 0 }));
  }

  return buildSearchBranches(keyword)
    .flatMap((branch) => buildScoredManboLibraryMatches(
      records,
      branch.keyword,
      branch.category,
      { allowSeasonTerm: true }
    ));
}

function buildScoredMissevanLibraryTermMatches(records, keyword) {
  const category = getExactSearchCategory(keyword);
  if (category) {
    return records
      .filter((record) => matchesMissevanSearchCategory(record, category))
      .map((record) => ({ record, score: 0 }));
  }

  return buildSearchBranches(keyword)
    .flatMap((branch) => buildScoredMissevanLibraryMatches(
      records,
      branch.keyword,
      branch.category,
      { allowSeasonTerm: true }
    ));
}

function applyOptionalSearchLimit(records, limit) {
  const normalizedLimit = Number(limit);
  if (!Number.isFinite(normalizedLimit) || normalizedLimit <= 0) {
    return records;
  }
  return records.slice(0, Math.floor(normalizedLimit));
}

function compareDramaIdsDesc(left, right) {
  const leftId = Number(left?.dramaId ?? 0);
  const rightId = Number(right?.dramaId ?? 0);
  if (Number.isFinite(leftId) && Number.isFinite(rightId)) {
    return rightId - leftId;
  }
  return String(right?.dramaId ?? "").localeCompare(String(left?.dramaId ?? ""));
}

function getSearchSortTitle(record) {
  return normalizeTextValue(record?.title || record?.name || record?.seriesTitle || "");
}

function getSearchSortGroupKey(sortKey) {
  return sortKey?.baseKey ? normalizeSearchText(sortKey.baseKey) : "";
}

function getSearchSortKindRank(sortKey) {
  if (sortKey?.kind === 0) {
    return 0;
  }
  if (sortKey?.kind === 2) {
    return 1;
  }
  if (sortKey?.kind === 1) {
    return 2;
  }
  return 3;
}

function compareSearchSortKeys(left, right) {
  const kindDelta = getSearchSortKindRank(left) - getSearchSortKindRank(right);
  if (kindDelta !== 0) {
    return kindDelta;
  }

  if (left?.kind === 0 && right?.kind === 0) {
    const leftSeason = Number(left?.seasonNumber ?? Number.MAX_SAFE_INTEGER);
    const rightSeason = Number(right?.seasonNumber ?? Number.MAX_SAFE_INTEGER);
    const seasonDelta = leftSeason - rightSeason;
    if (seasonDelta !== 0) {
      return seasonDelta;
    }

    const partDelta = Number(left?.partRank ?? 0) - Number(right?.partRank ?? 0);
    if (partDelta !== 0) {
      return partDelta;
    }
  }

  return 0;
}

function decorateSearchSortItems(items, keyword) {
  const decoratedItems = [...(Array.isArray(items) ? items : [])].map((item) => {
    const sortKey = extractSearchSortKey(getSearchSortTitle(item?.record), keyword);
    return {
      ...item,
      searchSortKey: sortKey,
      searchSortGroupKey: getSearchSortGroupKey(sortKey),
      searchSortGroupRecord: null,
    };
  });
  const groupBestRecords = new Map();
  decoratedItems.forEach((item) => {
    if (!item.searchSortGroupKey) {
      return;
    }
    const key = `${Number(item?.score ?? 0)}::${item.searchSortGroupKey}`;
    const currentRecord = groupBestRecords.get(key);
    if (!currentRecord || compareDramaIdsDesc(item.record, currentRecord) < 0) {
      groupBestRecords.set(key, item.record);
    }
  });

  return decoratedItems.map((item) => {
    if (!item.searchSortGroupKey) {
      return item;
    }
    return {
      ...item,
      searchSortGroupRecord: groupBestRecords.get(
        `${Number(item?.score ?? 0)}::${item.searchSortGroupKey}`
      ) || null,
    };
  });
}

function compareSearchSortGroups(left, right) {
  if (!left?.searchSortGroupKey || !right?.searchSortGroupKey) {
    return 0;
  }
  if (left.searchSortGroupKey === right.searchSortGroupKey) {
    return compareSearchSortKeys(left.searchSortKey, right.searchSortKey);
  }

  const groupDelta = compareDramaIdsDesc(
    left.searchSortGroupRecord,
    right.searchSortGroupRecord
  );
  if (groupDelta !== 0) {
    return groupDelta;
  }
  return left.searchSortGroupKey.localeCompare(right.searchSortGroupKey, "zh-Hans-CN");
}

function sortScoredDramaRecords(items, keyword) {
  return decorateSearchSortItems(items, keyword).sort((left, right) => {
    const scoreDelta = Number(right?.score ?? 0) - Number(left?.score ?? 0);
    if (scoreDelta !== 0) {
      return scoreDelta;
    }
    const searchSortDelta = compareSearchSortGroups(left, right);
    if (searchSortDelta !== 0) {
      return searchSortDelta;
    }
    return compareDramaIdsDesc(left?.record, right?.record);
  });
}

function searchManboLibraryRecordsStrict(records, keyword, limit = null) {
  const compoundMatches = buildCompoundScoredMatches(
    records,
    keyword,
    buildScoredManboLibraryTermMatches
  );
  if (compoundMatches) {
    return applyOptionalSearchLimit(compoundMatches.map((item) => item.record), limit);
  }

  const branches = buildSearchBranches(keyword);
  const matchedRecords = Array.from(
    branches
      .flatMap((branch) => buildScoredManboLibraryMatches(
        records,
        branch.keyword,
        branch.category
      ))
      .reduce((map, item) => {
      const key = String(item.record?.dramaId ?? "");
      if (!key || map.has(key)) {
        return map;
      }
      map.set(key, item);
      return map;
      }, new Map())
      .values()
  ).map((item) => item.record);
  return applyOptionalSearchLimit(matchedRecords, limit);
}

function searchMissevanLibraryRecordsStrict(records, keyword, limit = null) {
  const compoundMatches = buildCompoundScoredMatches(
    records,
    keyword,
    buildScoredMissevanLibraryTermMatches
  );
  if (compoundMatches) {
    return applyOptionalSearchLimit(compoundMatches.map((item) => item.record), limit);
  }

  const branches = buildSearchBranches(keyword);
  const matchedRecords = Array.from(
    branches
      .flatMap((branch) => buildScoredMissevanLibraryMatches(
        records,
        branch.keyword,
        branch.category
      ))
      .reduce((map, item) => {
      const key = String(item.record?.dramaId ?? "");
      if (!key || map.has(key)) {
        return map;
      }
      map.set(key, item);
      return map;
      }, new Map())
      .values()
  ).map((item) => item.record);
  return applyOptionalSearchLimit(matchedRecords, limit);
}

function canonicalizeCompatibleStringArray(values) {
  return (Array.isArray(values) ? values : [])
    .map(canonicalizeCompatibleSearchText);
}

function canonicalizeCompatibleStringMap(values) {
  return Object.fromEntries(
    Object.entries(values && typeof values === "object" ? values : {})
      .map(([key, value]) => [key, canonicalizeCompatibleSearchText(value)])
  );
}

function buildCompatibleManboSearchRecord(record) {
  return {
    ...record,
    name: canonicalizeCompatibleSearchText(record?.name),
    aliases: canonicalizeCompatibleStringArray(record?.aliases),
    mainCvNicknames: canonicalizeCompatibleStringArray(record?.mainCvNicknames),
    mainCvNames: canonicalizeCompatibleStringArray(record?.mainCvNames),
    mainCvRoleNames: canonicalizeCompatibleStringArray(record?.mainCvRoleNames),
    seriesTitle: canonicalizeCompatibleSearchText(record?.seriesTitle),
    author: canonicalizeCompatibleSearchText(record?.author),
    catalogName: canonicalizeCompatibleSearchText(record?.catalogName),
    genre: canonicalizeCompatibleSearchText(record?.genre),
  };
}

function buildCompatibleMissevanSearchRecord(record) {
  return {
    ...record,
    title: canonicalizeCompatibleSearchText(record?.title),
    aliases: canonicalizeCompatibleStringArray(record?.aliases),
    seriesTitle: canonicalizeCompatibleSearchText(record?.seriesTitle),
    cvnames: canonicalizeCompatibleStringMap(record?.cvnames),
    cvroles: canonicalizeCompatibleStringMap(record?.cvroles),
    author: canonicalizeCompatibleSearchText(record?.author),
  };
}

function restoreOriginalSearchRecords(matchedRecords, records) {
  const recordsById = new Map(
    (Array.isArray(records) ? records : [])
      .map((record) => [String(record?.dramaId ?? ""), record])
      .filter(([dramaId]) => dramaId)
  );
  return matchedRecords
    .map((record) => recordsById.get(String(record?.dramaId ?? "")))
    .filter(Boolean);
}

function searchCompatibleLibraryRecords(
  records,
  keyword,
  limit,
  buildCompatibleRecord,
  searchStrict
) {
  const compatibleRecords = (Array.isArray(records) ? records : [])
    .map(buildCompatibleRecord);
  const matchedRecords = searchStrict(
    compatibleRecords,
    canonicalizeCompatibleSearchText(keyword),
    limit
  );
  return restoreOriginalSearchRecords(matchedRecords, records);
}

export function searchManboLibraryRecords(records, keyword, limit = null, matchMode = "fallback") {
  if (matchMode === "compatible") {
    return searchCompatibleLibraryRecords(
      records,
      keyword,
      limit,
      buildCompatibleManboSearchRecord,
      searchManboLibraryRecordsStrict
    );
  }

  const strictMatches = searchManboLibraryRecordsStrict(records, keyword, limit);
  if (strictMatches.length || matchMode === "strict") {
    return strictMatches;
  }
  return searchCompatibleLibraryRecords(
    records,
    keyword,
    limit,
    buildCompatibleManboSearchRecord,
    searchManboLibraryRecordsStrict
  );
}

export function searchMissevanLibraryRecords(records, keyword, limit = null, matchMode = "fallback") {
  if (matchMode === "compatible") {
    return searchCompatibleLibraryRecords(
      records,
      keyword,
      limit,
      buildCompatibleMissevanSearchRecord,
      searchMissevanLibraryRecordsStrict
    );
  }

  const strictMatches = searchMissevanLibraryRecordsStrict(records, keyword, limit);
  if (strictMatches.length || matchMode === "strict") {
    return strictMatches;
  }
  return searchCompatibleLibraryRecords(
    records,
    keyword,
    limit,
    buildCompatibleMissevanSearchRecord,
    searchMissevanLibraryRecordsStrict
  );
}

function buildMainCvText(mainCvs) {
  const names = normalizeStringArray(mainCvs, 20);
  return names.length ? `主要CV：${names.join("，")}` : "";
}

function getMissevanMainCvNames(record) {
  const byMainIds = record.maincvs
    .map((cvId) => record.cvnames[String(cvId)] || "")
    .filter(Boolean);
  const fallback = Object.values(record.cvnames);
  return normalizeStringArray(byMainIds.length ? byMainIds : fallback, 20);
}

function getManboMainCvNames(record) {
  const names = normalizeStringArray(record?.mainCvNames, 20);
  const nicknames = normalizeStringArray(record?.mainCvNicknames, 20);
  if (names.length > 0 && names.length === nicknames.length) {
    return names;
  }
  return nicknames;
}

async function buildFavoriteMetaFromInfoStore(platform, dramaId) {
  const normalizedPlatform = platform === "manbo" ? "manbo" : platform === "missevan" ? "missevan" : "";
  const normalizedDramaId = String(dramaId ?? "").trim();
  if (!normalizedPlatform || !isNumericId(normalizedDramaId)) {
    return null;
  }

  const store = getInfoStore(normalizedPlatform);
  await ensureInfoStoreLoaded(store);
  const record = store.byDramaId.get(normalizedDramaId);
  if (!record) {
    return null;
  }

  const mainCvs = normalizedPlatform === "manbo" ? getManboMainCvNames(record) : getMissevanMainCvNames(record);
  const mainCvText = buildMainCvText(mainCvs);
  return {
    platform: normalizedPlatform,
    dramaId: normalizedDramaId,
    mainCvText,
    main_cv_text: mainCvText,
  };
}

function buildManboSearchFallbackCard(record) {
  const mainCvs = getManboMainCvNames(record);
  const isMember = Boolean(record?.vipFree);
  const paymentLabel = isMember ? "会员" : record?.needpay ? "付费" : "免费";
  const card = {
    id: String(record?.dramaId ?? ""),
    name: record?.name || "",
    cover: record?.cover || "",
    view_count: null,
    playCountWan: "",
    price: null,
    sound_id: null,
    subscription_num: null,
    pay_count: null,
    diamond_value: null,
    is_member: isMember,
    checked: false,
    platform: "manbo",
    metrics_status: "pending",
    content_type_label: getManboContentTypeLabel(record),
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    author: normalizeTextValue(record?.author),
  };
  return { ...card, payment_label: paymentLabel };
}

function buildMissevanSearchFallbackCard(record) {
  const mainCvs = getMissevanMainCvNames(record);
  const primarySoundId = normalizeStringIdArray(record?.soundIds, 1)[0] || null;
  const isMember = Boolean(record?.is_member);
  const paymentLabel = isMember ? "会员" : record?.needpay ? "付费" : "免费";
  const card = {
    id: Number(record?.dramaId ?? 0),
    name: record?.title || "",
    cover: record?.cover || "",
    view_count: null,
    playCountWan: "",
    vip: null,
    price: null,
    member_price: null,
    is_member: isMember,
    sound_id: primarySoundId ? Number(primarySoundId) : null,
    subscription_num: null,
    reward_num: null,
    checked: false,
    platform: "missevan",
    metrics_status: "pending",
    search_source: "library",
    content_type_label: getMissevanContentTypeLabel(record),
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    author: normalizeTextValue(record?.author),
  };
  return { ...card, payment_label: paymentLabel };
}

function getMissevanPrimarySoundIdFromRecord(record) {
  const primarySoundId = normalizeStringIdArray(record?.soundIds, 1)[0] || "";
  return Number(primarySoundId) || null;
}

function normalizeManboApiCategoryLabel(value) {
  if (typeof value === "string") {
    return normalizeTextValue(value);
  }
  if (!value || typeof value !== "object") {
    return "";
  }
  return normalizeTextValue(value.name ?? value.label ?? value.title ?? value.categoryName);
}

function normalizeManboApiContentTypeLabel(drama) {
  const categoryName = normalizeTextValue(
    drama?.category ??
      drama?.categoryName ??
      drama?.category_name ??
      drama?.catalogName ??
      drama?.catalog_name
  );
  if (categoryName === "有声书") {
    return CONTENT_TYPE_LABEL_BY_CATEGORY.audio_drama;
  }
  if (recordTextIncludesAny(categoryName, MANBO_CATEGORY_ALIASES.radio_drama)) {
    return CONTENT_TYPE_LABEL_BY_CATEGORY.radio_drama;
  }
  if (recordTextIncludesAny(categoryName, MANBO_CATEGORY_ALIASES.audio_drama)) {
    return CONTENT_TYPE_LABEL_BY_CATEGORY.audio_drama;
  }
  return "";
}

function splitManboApiCvNames(value) {
  return normalizeStringArray(
    normalizeTextValue(value)
      .split(/[&、,，/／|]+/)
      .map((item) => item.trim())
      .filter(Boolean),
    20
  );
}

export function normalizeManboSearchApiCandidate(item) {
  const source = item && typeof item === "object" ? item : {};
  const drama = source?.radioDramaResp && typeof source.radioDramaResp === "object"
    ? source.radioDramaResp
    : source;
  const dramaId = String(
    drama?.radioDramaIdStr ??
      drama?.radioDramaId ??
      drama?.dramaId ??
      drama?.id ??
      ""
  ).trim();
  const title = normalizeTextValue(drama?.title ?? drama?.name);
  if (!/^\d+$/.test(dramaId) || !title) {
    return null;
  }

  const categoryLabels = normalizeStringArray(
    (Array.isArray(drama?.categoryLabels) ? drama.categoryLabels : [])
      .map(normalizeManboApiCategoryLabel)
      .filter(Boolean),
    10
  );

  return {
    dramaId,
    title,
    cover: normalizeTextValue(drama?.coverPic ?? drama?.cover ?? drama?.coverUrl),
    watchCount: normalizeOptionalFiniteNumber(drama?.watchCount) ?? 0,
    collectionFormatText: normalizeTextValue(drama?.collectionFormatText),
    cvNames: splitManboApiCvNames(drama?.cvNameStr),
    author: normalizeTextValue(
      drama?.author ??
        drama?.authorName ??
        drama?.originalAuthor ??
        drama?.originalAuthorName
    ),
    categoryLabels,
    contentTypeLabel: normalizeManboApiContentTypeLabel(drama),
    price: normalizeOptionalFiniteNumber(drama?.price) ?? 0,
    vipFree: Number(drama?.vipFree ?? 0) === 1,
  };
}

export function buildManboApiSearchFallbackCard(record) {
  const mainCvs = normalizeStringArray(record?.cvNames, 20);
  const viewCount = Number(record?.watchCount ?? 0) || 0;
  const card = {
    id: String(record?.dramaId ?? ""),
    name: record?.title || "",
    cover: record?.cover || "",
    view_count: viewCount,
    playCountWan: formatPlayCountWan(viewCount),
    price: Number(record?.price ?? 0) || 0,
    sound_id: null,
    subscription_num: null,
    pay_count: null,
    diamond_value: 0,
    is_member: Boolean(record?.vipFree),
    checked: false,
    platform: "manbo",
    search_source: "manbo_api",
    content_type_label: record?.contentTypeLabel || "",
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    author: normalizeTextValue(record?.author),
  };
  return {
    ...card,
    payment_label: getManboPaymentLabel(card),
  };
}

function collectManboSearchApiTimelineItems(payload) {
  const groups = Array.isArray(payload?.b?.searchStructureNewRespList)
    ? payload.b.searchStructureNewRespList
    : [];
  return groups.flatMap((group) =>
    Array.isArray(group?.timelineItemResp) ? group.timelineItemResp : []
  );
}

export function normalizeManboSearchApiPayloadRecords(payload) {
  const statusCode = payload?.h?.code == null ? 200 : Number(payload.h.code);
  if (statusCode !== 200) {
    const message = normalizeTextValue(payload?.h?.msg ?? payload?.h?.message);
    throw new Error(`Manbo search API error ${statusCode}${message ? `: ${message}` : ""}`);
  }

  return Array.from(
    collectManboSearchApiTimelineItems(payload)
      .map(normalizeManboSearchApiCandidate)
      .filter(Boolean)
      .reduce((map, item) => {
        const key = String(item.dramaId);
        if (!map.has(key)) {
          map.set(key, item);
        }
        return map;
      }, new Map())
      .values()
  ).slice(0, 20);
}

function generateManboVisitorId() {
  const randomSuffix = Math.floor(Math.random() * 1000000)
    .toString()
    .padStart(6, "0");
  return `${Date.now()}${randomSuffix}`;
}

async function fetchManboSearchApiRecords(keyword, options = {}) {
  const cacheKey = normalizeTextValue(keyword);
  const cached = getCachedValue(
    manboSearchApiCache,
    cacheKey,
    MISSEVAN_SEARCH_API_CACHE_TTL_MS
  );
  if (cached) {
    return cached;
  }

  const url = new URL(MANBO_SEARCH_API_BASE);
  url.searchParams.set("type", "5");
  url.searchParams.set("keyWord", cacheKey);
  url.searchParams.set("pageNo", "1");
  url.searchParams.set("pageSize", "20");

  try {
    const payload = await fetchJsonWithRetry(url.toString(), 2, 250, {
      headers: {
        visitor_id: generateManboVisitorId(),
      },
      timeoutMs: MANBO_FETCH_TIMEOUT_MS,
    });
    const normalized = normalizeManboSearchApiPayloadRecords(payload);

    setCachedValue(manboSearchApiCache, cacheKey, normalized);
    if (options?.logApiCall) {
      void writeUsageLog(buildManboSearchApiUsageLog(cacheKey, { matchedCount: normalized.length }));
    }
    return normalized;
  } catch (error) {
    if (options?.logApiCall) {
      void writeUsageLog(buildManboSearchApiUsageLog(cacheKey, { matchedCount: 0, error }));
    }
    throw error;
  }
}

export function selectManboSearchSourceRecords(libraryRecords, apiRecords) {
  const normalizedLibraryRecords = Array.isArray(libraryRecords) ? libraryRecords : [];
  if (normalizedLibraryRecords.length > 0) {
    return {
      source: "library",
      records: normalizedLibraryRecords,
    };
  }
  return {
    source: "manbo_api",
    records: Array.isArray(apiRecords) ? apiRecords : [],
  };
}

function normalizeMissevanApiSearchCandidate(item) {
  const source = item && typeof item === "object" ? item : {};
  const drama = source?.drama && typeof source.drama === "object" ? source.drama : {};
  const info = source?.info && typeof source.info === "object" ? source.info : {};
  const candidate = source?.drama_info && typeof source.drama_info === "object"
    ? source.drama_info
    : source;

  const dramaId = Number(
    candidate?.drama_id ??
      candidate?.dramaId ??
      candidate?.id ??
      drama?.drama_id ??
      drama?.dramaId ??
      drama?.id ??
      info?.drama_id ??
      info?.id ??
      0
  );
  if (!Number.isFinite(dramaId) || dramaId <= 0) {
    return null;
  }

  const title = normalizeTextValue(
    candidate?.title ??
      candidate?.name ??
      candidate?.drama_name ??
      drama?.title ??
      drama?.name ??
      info?.title ??
      info?.name
  );
  if (!title) {
    return null;
  }

  const soundId = Number(
    source?.sound_id ??
      source?.soundid ??
      source?.soundId ??
      candidate?.sound_id ??
      candidate?.soundid ??
      candidate?.soundId ??
      drama?.sound_id ??
      drama?.soundId ??
      0
  );

  return {
    dramaId,
    title,
    cover: normalizeTextValue(
      candidate?.cover ??
        candidate?.small_cover ??
        drama?.cover ??
        drama?.small_cover ??
        info?.cover ??
        ""
    ),
    soundId: Number.isFinite(soundId) && soundId > 0 ? soundId : null,
    author: normalizeTextValue(
      candidate?.author ??
        candidate?.author_name ??
        candidate?.authorName ??
        drama?.author ??
        drama?.author_name ??
        drama?.authorName ??
        info?.author ??
        ""
    ),
  };
}

function collectMissevanSearchCandidateArrays(payload) {
  const queue = [payload?.info, payload?.data, payload?.result, payload?.results];
  const arrays = [];
  const visited = new Set();

  while (queue.length) {
    const current = queue.shift();
    if (!current || visited.has(current)) {
      continue;
    }
    visited.add(current);

    if (Array.isArray(current)) {
      arrays.push(current);
      continue;
    }

    if (typeof current !== "object") {
      continue;
    }

    Object.values(current).forEach((value) => {
      if (!value || visited.has(value)) {
        return;
      }
      if (Array.isArray(value)) {
        arrays.push(value);
        visited.add(value);
        return;
      }
      if (typeof value === "object") {
        queue.push(value);
      }
    });
  }

  return arrays;
}

async function searchMissevanApiRecords(keyword, limit = 70, options = {}) {
  const cacheKey = normalizeTextValue(keyword);
  const cached = getCachedValue(
    missevanSearchApiCache,
    cacheKey,
    MISSEVAN_SEARCH_API_CACHE_TTL_MS
  );
  if (cached) {
    return cached;
  }

  try {
    const payload = await fetchJsonWithRetry(
      `https://www.missevan.com/dramaapi/search?s=${encodeURIComponent(cacheKey)}`,
      2,
      250,
      { missevan: true }
    );

    if (!payload?.success) {
      const infoMessage = normalizeTextValue(payload?.info);
      if (payload?.code === 100010007 || infoMessage.includes("木有找到")) {
        setCachedValue(missevanSearchApiCache, cacheKey, []);
        if (options?.logApiCall) {
          void writeUsageLog(buildMissevanSearchApiUsageLog(cacheKey, { matchedCount: 0 }));
        }
        return [];
      }
      if (DESKTOP_APP) throw new Error("Missevan search API rejected the request");
    }

    const normalized = Array.from(
      collectMissevanSearchCandidateArrays(payload)
        .flat()
        .map(normalizeMissevanApiSearchCandidate)
        .filter(Boolean)
        .reduce((map, item) => {
          const key = String(item.dramaId);
          if (!map.has(key)) {
            map.set(key, item);
          }
          return map;
        }, new Map())
        .values()
    ).slice(0, limit);

    setCachedValue(missevanSearchApiCache, cacheKey, normalized);
    if (options?.logApiCall) {
      void writeUsageLog(buildMissevanSearchApiUsageLog(cacheKey, { matchedCount: normalized.length }));
    }
    return normalized;
  } catch (error) {
    if (options?.logApiCall) {
      void writeUsageLog(buildMissevanSearchApiUsageLog(cacheKey, { matchedCount: 0, error }));
    }
    throw error;
  }
}

function getMissevanApiCvNames(info, limit = 2) {
  return normalizeStringArray(
    (Array.isArray(info?.cvs) ? info.cvs : [])
      .map((entry) => normalizeTextValue(entry?.displayName ?? entry?.name))
      .filter(Boolean),
    limit
  );
}

function buildMissevanApiSearchFallbackCard(record, mainCvs = []) {
  const card = {
    id: Number(record?.dramaId ?? 0),
    name: record?.title || "",
    cover: record?.cover || "",
    view_count: null,
    playCountWan: "",
    vip: null,
    price: null,
    member_price: null,
    is_member: null,
    sound_id: Number(record?.soundId ?? 0) || null,
    subscription_num: null,
    reward_num: null,
    checked: false,
    platform: "missevan",
    metrics_status: "pending",
    search_source: "missevan_api",
    content_type_label: "",
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    author: normalizeTextValue(record?.author),
  };
  return { ...card, payment_label: "" };
}

async function hydrateMissevanApiSearchBaseRecord(record) {
  const fallbackCard = buildMissevanApiSearchFallbackCard(record);
  try {
    const info = await fetchDramaInfo(record.dramaId, fallbackCard.sound_id);
    if (!info?.drama) {
      return fallbackCard;
    }
    const mainCvs = getMissevanApiCvNames(info, 2);
    const card = {
      ...fallbackCard,
      cover: info.drama.cover || fallbackCard.cover,
      vip: Number(info.drama.vip ?? 0),
      price: Number(info.drama.price ?? 0),
      member_price: Number(info.drama.member_price ?? 0),
      is_member: Boolean(info.drama.is_member),
      sound_id: Number(fallbackCard.sound_id ?? info?.episodes?.episode?.[0]?.sound_id ?? 0) || null,
      content_type_label: getMissevanContentTypeLabel(info.drama),
      main_cvs: mainCvs,
      main_cv_text: buildMainCvText(mainCvs),
      author: fallbackCard.author || normalizeTextValue(info.drama.author),
    };
    return { ...card, payment_label: getMissevanPaymentLabel(card) };
  } catch (error) {
    if (isMissevanAccessDenied(error)) {
      return {
        ...fallbackCard,
        metrics_status: "access_denied",
        metrics_error_code: "ACCESS_DENIED",
        search_access_denied: true,
      };
    }
    void logger.warn("missevan_search_base_card_resolve_failed", {
      platform: "missevan",
      dramaId: record.dramaId,
      errorMessage: formatImageProxyError(error),
    });
    return fallbackCard;
  }
}

function buildSearchPageMeta(keyword, totalMatched, offset, limit) {
  const safeTotalMatched = Math.max(0, Number(totalMatched ?? 0));
  const safeOffset = Math.max(0, Number(offset ?? 0));
  const safeLimit = Math.max(1, Number(limit ?? 5));
  const nextOffset = Math.min(safeTotalMatched, safeOffset + safeLimit);
  return {
    keyword,
    matchedCount: safeTotalMatched,
    totalMatched: safeTotalMatched,
    offset: safeOffset,
    limit: safeLimit,
    nextOffset,
    hasMore: nextOffset < safeTotalMatched,
  };
}

async function hydrateMissevanSearchRecord(record) {
  const fallbackCard = buildMissevanSearchFallbackCard(record);
  try {
    const soundId = Number(fallbackCard.sound_id ?? 0);
    const info = await fetchDramaInfo(
      record.dramaId,
      soundId > 0 ? soundId : null,
      { allowPlaybackFallback: true }
    );
    if (!info?.drama) {
      return fallbackCard;
    }
    if (info.playbackOnly) {
      return addMissevanSearchPlayback(fallbackCard, info);
    }

    let rewardNum = null;
    try {
      const rewardMeta = await fetchRewardDetailMeta(record.dramaId);
      rewardNum = normalizeOptionalFiniteNumber(rewardMeta?.reward_num);
    } catch (error) {
      if (!isMissevanAccessDenied(error)) {
        void logger.error("missevan_reward_detail_fetch_failed", error, {
          platform: "missevan",
          dramaId: record.dramaId,
        });
      }
    }

    const viewCount = Number(info.drama.view_count ?? 0);
    const card = {
      ...fallbackCard,
      cover: info.drama.cover || fallbackCard.cover,
      view_count: viewCount,
      playCountWan: formatPlayCountWan(viewCount),
      vip: Number(info.drama.vip ?? 0),
      price: Number(info.drama.price ?? 0),
      member_price: Number(info.drama.member_price ?? 0),
      is_member: Boolean(info.drama.is_member),
      sound_id:
        Number(
          fallbackCard.sound_id ??
            info?.episodes?.episode?.[0]?.sound_id ??
            0
        ) || null,
      subscription_num: normalizeOptionalFiniteNumber(
        info.drama.subscription_num
      ),
      reward_num: rewardNum,
      author: fallbackCard.author || normalizeTextValue(info.drama.author),
    };
    return {
      ...card,
      payment_label: getMissevanPaymentLabel(card),
      content_type_label: getMissevanContentTypeLabel(info.drama) || fallbackCard.content_type_label,
    };
  } catch (error) {
    if (isMissevanAccessDenied(error)) {
      throw error;
    }
    if (!isMissevanAccessDenied(error)) {
      void logger.error("missevan_search_result_hydrate_failed", error, {
        platform: "missevan",
        dramaId: record.dramaId,
      });
    }
    return fallbackCard;
  }
}

async function hydrateMissevanApiSearchRecord(record) {
  const fallbackCard = buildMissevanApiSearchFallbackCard(record);

  try {
    const info = await fetchDramaInfo(record.dramaId, null, {
      allowPlaybackFallback: true,
      includeSubscriptionMetric: true,
    });
    if (!info?.drama) {
      return fallbackCard;
    }
    if (info.playbackOnly) {
      return addMissevanSearchPlayback(fallbackCard, info);
    }

    let rewardNum = null;
    try {
      const rewardMeta = await fetchRewardDetailMeta(record.dramaId);
      rewardNum = normalizeOptionalFiniteNumber(rewardMeta?.reward_num);
    } catch (error) {
      if (!isMissevanAccessDenied(error)) {
        void logger.error("missevan_reward_detail_fetch_failed", error, {
          platform: "missevan",
          dramaId: record.dramaId,
        });
      }
    }

    const mainCvs = getMissevanApiCvNames(info, 2);
    const viewCount = info.drama.view_count;
    const card = {
      ...fallbackCard,
      cover: info.drama.cover || fallbackCard.cover,
      view_count: viewCount,
      playCountWan: viewCount == null ? "" : formatPlayCountWan(viewCount),
      vip: Number(info.drama.vip ?? 0),
      price: Number(info.drama.price ?? 0),
      member_price: Number(info.drama.member_price ?? 0),
      is_member: Boolean(info.drama.is_member),
      sound_id:
        Number(
          fallbackCard.sound_id ??
            info?.episodes?.episode?.[0]?.sound_id ??
            0
        ) || null,
      subscription_num: normalizeOptionalFiniteNumber(
        info.drama.subscription_num
      ),
      reward_num: rewardNum,
      main_cvs: mainCvs,
      main_cv_text: buildMainCvText(mainCvs),
      author: fallbackCard.author || normalizeTextValue(info.drama.author),
    };
    return {
      ...card,
      payment_label: getMissevanPaymentLabel(card),
      content_type_label: getMissevanContentTypeLabel(info.drama),
    };
  } catch (error) {
    if (isMissevanAccessDenied(error)) {
      throw error;
    }
    if (!isMissevanAccessDenied(error)) {
      void logger.error("missevan_api_search_result_hydrate_failed", error, {
        platform: "missevan",
        dramaId: record.dramaId,
      });
    }
    return fallbackCard;
  }
}

function addMissevanSearchPlayback(card, info) {
  const { view_count: viewCount, subscription_num: subscriptionNum } = info.drama;
  return { ...card, view_count: viewCount, subscription_num: subscriptionNum,
    playCountWan: viewCount == null ? "" : formatPlayCountWan(viewCount),
    ...(info.detailsUnavailable ? { details_unavailable: true } : {}) };
}

function buildEmptyUnifiedPlatformSearchResult(keyword, offset, limit, source = "library_only", extraMeta = {}) {
  return {
    success: false,
    results: [],
    meta: {
      ...buildSearchPageMeta(keyword, 0, offset, limit),
      source,
      ...extraMeta,
    },
  };
}

export function normalizeSettledUnifiedSearchResult(platform, settled, fallbackResult, stage) {
  if (settled.status === "fulfilled") {
    return settled.value;
  }
  const error = settled.reason;
  const message = error instanceof Error ? error.message : String(error);
  const accessDenied = platform === "missevan" && isMissevanAccessDenied(error);
  void logger.error("unified_search_stage_failed", error, { platform, stage });
  return {
    ...fallbackResult,
    success: false,
    unavailable: true,
    ...(accessDenied ? { accessDenied: true } : {}),
    error: message,
    meta: {
      ...(fallbackResult.meta || {}),
      source: `${stage}_error`,
      error: message,
    },
  };
}

function hasUnifiedSearchMatches(result) {
  const results = Array.isArray(result?.results) ? result.results : [];
  const matchedCount = Number(result?.meta?.matchedCount ?? result?.meta?.totalMatched ?? results.length) || 0;
  return matchedCount > 0 || results.length > 0;
}

export function buildUnifiedSearchFallbackPlan(missevanResult, manboResult) {
  const missevanHasMatches = hasUnifiedSearchMatches(missevanResult);
  const manboHasMatches = hasUnifiedSearchMatches(manboResult);
  const missevan = !missevanHasMatches && !missevanResult?.unavailable && !manboHasMatches;
  const manbo = !manboHasMatches && !manboResult?.unavailable && !missevanHasMatches;

  return {
    missevan,
    manbo,
    usedApiFallback: missevan || manbo,
  };
}

async function runMissevanLibraryUnifiedSearch(keyword, offset, limit, matchMode = "fallback") {
  let source = "library_only";
  let totalMatched = 0;
  let results = [];

  if (missevanInfoStore.remoteAvailable) {
    const matchedRecords = searchMissevanLibraryRecords(
      missevanInfoStore.records,
      keyword,
      SEARCH_RESULT_LIMIT,
      matchMode
    );
    source = "library";
    totalMatched = matchedRecords.length;

    if (matchedRecords.length > 0) {
      const pagedRecords = matchedRecords.slice(offset, offset + limit);
      results = pagedRecords.map(buildMissevanSearchFallbackCard);
    }
  }

  return {
    success: totalMatched > 0,
    results,
    meta: {
      ...buildSearchPageMeta(keyword, totalMatched, offset, limit),
      source,
    },
  };
}

async function runManboLibraryUnifiedSearch(keyword, offset, limit, matchMode = "fallback") {
  const matchedRecords = searchManboLibraryRecords(
    manboInfoStore.records,
    keyword,
    SEARCH_RESULT_LIMIT,
    matchMode
  );

  if (!matchedRecords.length) {
    return buildEmptyUnifiedPlatformSearchResult(keyword, offset, limit, "library_only", {
      hydratedCount: 0,
    });
  }

  const pagedRecords = matchedRecords.slice(offset, offset + limit);
  const hydratedResults = pagedRecords.map(buildManboSearchFallbackCard);

  return {
    success: true,
    results: hydratedResults,
    meta: {
      ...buildSearchPageMeta(keyword, matchedRecords.length, offset, limit),
      source: "library",
      hydratedCount: hydratedResults.length,
    },
  };
}

async function runMissevanApiUnifiedSearch(keyword, offset, limit) {
  try {
    const apiRecords = await searchMissevanApiRecords(
      keyword,
      SEARCH_RESULT_LIMIT,
      { logApiCall: true }
    );
    const pagedRecords = apiRecords.slice(offset, offset + limit);
    const resolvedResults = await mapWithConcurrency(
      pagedRecords,
      4,
      hydrateMissevanApiSearchBaseRecord
    );
    const accessDenied = resolvedResults.some((item) => item?.search_access_denied === true);
    const results = resolvedResults.map(({ search_access_denied: _ignored, ...item }) => item);

    return {
      success: apiRecords.length > 0,
      results,
      ...(accessDenied ? { accessDenied: true } : {}),
      meta: {
        ...buildSearchPageMeta(keyword, apiRecords.length, offset, limit),
        source: "missevan_api",
      },
    };
  } catch (error) {
    void logger.error("unified_missevan_api_search_failed", error, {
      platform: "missevan",
      keyword,
    });
    return {
      ...buildMissevanAccessDeniedResponse(error),
      results: [],
      meta: {
        ...buildSearchPageMeta(keyword, 0, offset, limit),
        source: "missevan_api",
      },
    };
  }
}

async function runManboApiUnifiedSearch(keyword, offset, limit) {
  try {
    const apiRecords = await fetchManboSearchApiRecords(keyword, { logApiCall: true });
    const sourceSelection = selectManboSearchSourceRecords([], apiRecords);
    const apiResults = sourceSelection.records.map(buildManboApiSearchFallbackCard);
    const pagedResults = apiResults.slice(offset, offset + limit);

    return {
      success: apiResults.length > 0,
      results: pagedResults,
      meta: {
        ...buildSearchPageMeta(keyword, apiResults.length, offset, limit),
        source: sourceSelection.source,
        hydratedCount: pagedResults.length,
      },
    };
  } catch (error) {
    void logger.error("unified_manbo_api_search_failed", error, {
      platform: "manbo",
      keyword,
    });
    return {
      success: false,
      results: [],
      meta: {
        ...buildSearchPageMeta(keyword, 0, offset, limit),
        source: "manbo_api",
        hydratedCount: 0,
      },
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function buildMissevanDramaCardFromInput(item) {
  if (!item || item.type === "invalid") {
    return null;
  }

  const requestedDramaId = item.type === "drama" ? Number(item.id) : null;
  const requestedSoundId = item.type === "sound" ? Number(item.id) : null;
  const libraryRecord = !DESKTOP_APP && requestedDramaId
    ? missevanInfoStore.byDramaId.get(String(requestedDramaId))
    : null;
  const preferredSoundId =
    requestedSoundId || getMissevanPrimarySoundIdFromRecord(libraryRecord);
  const info = await fetchDramaInfo(requestedDramaId, preferredSoundId || null);

  if (!info?.drama) {
    return null;
  }

  const resolvedDramaId = Number(info.drama.id ?? requestedDramaId ?? 0);
  const resolvedLibraryRecord =
    libraryRecord || (!DESKTOP_APP ? missevanInfoStore.byDramaId.get(String(resolvedDramaId)) : null);
  const primarySoundId =
    preferredSoundId ||
    Number(info?.episodes?.episode?.[0]?.sound_id ?? 0) ||
    null;
  const mainCvs = resolvedLibraryRecord
    ? getMissevanMainCvNames(resolvedLibraryRecord)
    : [];
  let rewardNum = null;

  try {
    const rewardMeta = await fetchRewardDetailMeta(resolvedDramaId);
    rewardNum = normalizeOptionalFiniteNumber(rewardMeta?.reward_num);
  } catch (error) {
    if (isMissevanAccessDenied(error)) {
      throw error;
    }
    void logger.error("missevan_reward_detail_fetch_failed", error, {
      platform: "missevan",
      dramaId: resolvedDramaId,
    });
  }

  const card = {
    id: resolvedDramaId,
    name: info.drama.name,
    cover: info.drama.cover || "",
    view_count: info.drama.view_count,
    playCountWan: info.drama.view_count == null ? "" : formatPlayCountWan(info.drama.view_count),
    vip: Number(info.drama.vip ?? 0),
    price: Number(info.drama.price ?? 0),
    member_price: Number(info.drama.member_price ?? 0),
    is_member: Boolean(info.drama.is_member),
    sound_id: primarySoundId,
    subscription_num: normalizeOptionalFiniteNumber(info.drama.subscription_num),
    reward_num: rewardNum,
    checked: true,
    platform: "missevan",
    content_type_label:
      getMissevanContentTypeLabel(info.drama) ||
      (resolvedLibraryRecord ? getMissevanContentTypeLabel(resolvedLibraryRecord) : ""),
    author: normalizeTextValue(resolvedLibraryRecord?.author ?? info.drama.author),
  };

  if (mainCvs.length > 0) {
    card.main_cvs = mainCvs;
    card.main_cv_text = buildMainCvText(mainCvs);
  }

  return {
    card: {
      ...card,
      payment_label: getMissevanPaymentLabel(card),
    },
    isNewDrama: !DESKTOP_APP && !resolvedLibraryRecord,
    dramaId: String(resolvedDramaId),
  };
}

async function hydrateManboSearchRecord(record) {
  const fallbackCard = buildManboSearchFallbackCard(record);
  try {
    const info = await fetchManboDramaDetail(record.dramaId);
    const card = normalizeManboCardFromDramaInfo(info);
    if (!card) {
      return fallbackCard;
    }
    return {
      ...card,
      checked: false,
      payment_label: getManboPaymentLabel(card),
      content_type_label: card.content_type_label || fallbackCard.content_type_label,
      main_cvs: fallbackCard.main_cvs,
      main_cv_text: fallbackCard.main_cv_text,
      author: card.author || fallbackCard.author,
    };
  } catch (error) {
    void logger.error("manbo_search_result_hydrate_failed", error, {
      platform: "manbo",
      dramaId: record.dramaId,
    });
    return fallbackCard;
  }
}

function extractMissevanCvEntries(info) {
  const entries = [];
  const seen = new Set();
  const cvs = Array.isArray(info?.cvs) ? info.cvs : [];
  cvs.forEach((item, index) => {
    const cvId = Number(item?.cv_info?.id ?? 0);
    const displayName = normalizeTextValue(item?.cv_info?.name);
    if (!cvId || !displayName || seen.has(cvId)) {
      return;
    }
    seen.add(cvId);
    entries.push({
      index,
      cvId,
      displayName,
      roleName: normalizeTextValue(item?.character),
    });
  });
  return entries;
}

const OPERATION_USAGE_ACTIONS = new Set([
  "cache_refresh",
  "compatibility_search",
  "danmaku_summary",
  "manbo_search_api",
  "missevan_request",
  "missevan_search_api",
  "watch_count",
]);

function getActiveOperationTrace() {
  return operationTraceStorage.getStore() || null;
}

function recordOperationAttempt(fields = {}) {
  const trace = getActiveOperationTrace();
  if (!trace) {
    return false;
  }
  trace.attempts.push({ ...fields });
  return true;
}

function runWithOperationTrace(event, fields, callback) {
  const operationId = randomUUID();
  const trace = {
    event,
    fields: { ...fields },
    operationId,
    startedAt: Date.now(),
    attempts: [],
    finalized: false,
  };
  return runWithLogContext({ operationId }, () => operationTraceStorage.run(trace, callback));
}

function selectFailureSamples(samples = [], limit = 3) {
  const normalizedSamples = Array.isArray(samples)
    ? samples.filter((sample) => sample && typeof sample === "object")
    : [];
  const selected = [];
  const selectedIndexes = new Set();
  const seenHosts = new Set();
  normalizedSamples.forEach((sample, index) => {
    const host = String(sample.upstreamHost || "").trim();
    if (!host || seenHosts.has(host) || selected.length >= limit) {
      return;
    }
    seenHosts.add(host);
    selectedIndexes.add(index);
    selected.push(sample);
  });
  normalizedSamples.forEach((sample, index) => {
    if (selected.length >= limit || selectedIndexes.has(index)) {
      return;
    }
    selected.push(sample);
  });
  return selected;
}

function buildManboAttemptFailureSummary(attempts = [], extraSamples = []) {
  const failureAttempts = attempts.filter((attempt) =>
    attempt?.platform === "manbo" &&
    attempt?.success === false &&
    attempt?.failureKind
  );
  return collectManboFailureSummary([...failureAttempts, ...(extraSamples || [])]);
}

export function buildOperationTraceLog(trace = {}, entry = {}, now = Date.now()) {
  const attempts = Array.isArray(trace.attempts) ? trace.attempts : [];
  const lastAttempt = attempts.at(-1) || {};
  const anomalousAttempts = attempts.filter((attempt) =>
    attempt.success === false ||
    attempt.fallbackUsed ||
    attempt.cooldownBlocked ||
    Number(attempt.attempt) > 1
  );
  const requestDurationMs = attempts.reduce(
    (total, attempt) => total + Math.max(0, Number(attempt.durationMs) || 0),
    0
  );
  const fallbackAttempt = [...attempts].reverse().find((attempt) => attempt.fallbackUsed);
  const fallbackSkipAttempt = [...attempts].reverse().find((attempt) => attempt.fallbackSkipReason);
  const manboFailureSummary = buildManboAttemptFailureSummary(attempts, entry?.failureSamples);
  const finalFields = {
    ...trace.fields,
    ...normalizeUsageLogFields(entry, normalizeTextValue(entry?.action)),
    endpoint: lastAttempt.endpoint || trace.fields.endpoint || null,
    attemptCount: attempts.length,
    requestDurationMs,
    httpStatus: typeof lastAttempt.status === "number" ? lastAttempt.status : null,
    fallbackUsed: attempts.some((attempt) => attempt.fallbackUsed),
    fallbackRoute: fallbackAttempt?.fallbackRoute || "",
    fallbackReason: fallbackAttempt?.fallbackReason || "",
    fallbackSkipReason: fallbackSkipAttempt?.fallbackSkipReason || "",
    durationMs: Math.max(0, now - (Number(trace.startedAt) || now)),
    ...manboFailureSummary,
    ...(anomalousAttempts.length > 0 ? { attempts: anomalousAttempts } : {}),
  };
  const level = finalFields.cancelled || finalFields.outcome === "cancelled"
    ? "info"
    : finalFields.success === false
      ? "error"
      : finalFields.fallbackUsed || anomalousAttempts.length > 0
        ? "warn"
        : "info";
  return { anomalousAttempts, fields: finalFields, level };
}

export function normalizeOperationAttemptLogFields(attempt = {}) {
  const { status, ...fields } = attempt;
  if (typeof status === "number") {
    return { ...fields, httpStatus: status };
  }
  if (status) {
    return { ...fields, outcome: String(status) };
  }
  return fields;
}

export function getOperationAttemptLogLevel(attempt = {}) {
  return attempt.status === "cancelled" || attempt.outcome === "cancelled" || attempt.failureKind === "cancelled"
    ? "info"
    : attempt.success === false
      ? "warn"
      : "info";
}

async function finalizeActiveOperation(entry) {
  const trace = getActiveOperationTrace();
  if (!trace || trace.finalized) {
    return false;
  }
  trace.finalized = true;
  const { anomalousAttempts, fields, level } = buildOperationTraceLog(trace, entry);
  for (const attempt of anomalousAttempts) {
    const attemptLevel = getOperationAttemptLogLevel(attempt);
    await logger.operation("external_request_attempt", {
      operation: trace.event,
      ...normalizeOperationAttemptLogFields(attempt),
    }, attemptLevel);
  }
  await logger.operation(trace.event, fields, level);
  return true;
}

export function getStatsTaskSummaryLogLevel(fields = {}) {
  const outcome = normalizeTextValue(fields.outcome) || "completed";
  if (outcome === "failed") {
    return "error";
  }
  if (
    outcome === "completed" &&
    (fields.success === false || Number(fields.failedCount) > 0)
  ) {
    return "warn";
  }
  return "info";
}

function normalizeUsageLogEvent(action) {
  if (action === "calculate" || action === "stats_task_completed") {
    return "stats_task_finished";
  }
  if (action === "ranks") {
    return "ranks_view";
  }
  if (action === "ongoing") {
    return "ongoing_view";
  }
  if (action === "trend") {
    return "trend_open";
  }
  if (action === "compare") {
    return "compare_open";
  }
  if (action.endsWith("_open_search_result")) {
    return "search_result_open";
  }
  return action || "usage_event";
}

export function normalizeUsageLogFields(entry, action) {
  const {
    action: _action,
    timestamp: _timestamp,
    keywordText: _keywordText,
    keyResultText: _keyResultText,
    status,
    ...fields
  } = entry || {};
  if (action === "ranks_open_search_result" && !fields.source) {
    fields.source = "ranks";
  } else if (action === "ongoing_open_search_result" && !fields.source) {
    fields.source = "ongoing";
  } else if (action === "cv_profile_open_search_result" && !fields.source) {
    fields.source = "cv_profile";
  }
  if (typeof status === "number") {
    fields.httpStatus = status;
  } else if (status) {
    fields.outcome = status;
  }
  const keywordText = action === "calculate" || action === "stats_task_completed"
    ? buildStatsTaskKeywordText(fields.taskType, fields.result)
    : buildUserActionKeywordText(action, fields);
  if (keywordText) {
    fields.keywordText = keywordText;
  }
  if (
    (action === "calculate" || action === "stats_task_completed") &&
    fields.success === true
  ) {
    const keyResultText = buildStatsTaskKeyResultText(fields.taskType, fields.result);
    if (keyResultText) {
      fields.keyResultText = keyResultText;
    }
  }
  return fields;
}

export function getOperationUsageLogLevel(action, fields = {}) {
  if (fields.cancelled || fields.outcome === "cancelled") {
    return "info";
  }
  const terminalFailure = fields.success === false && [
    "cache_refresh",
    "danmaku_summary",
    "missevan_request",
    "watch_count",
  ].includes(action);
  if (fields.error || fields.accessDenied || terminalFailure) {
    return "error";
  }
  return fields.fallbackUsed ? "warn" : "info";
}

async function writeUsageLog(entry) {
  if (DESKTOP_APP) return;
  const action = normalizeTextValue(entry?.action);
  if (action === "danmaku_summary" && await finalizeActiveOperation(entry)) {
    return;
  }
  const event = normalizeUsageLogEvent(action);
  const fields = normalizeUsageLogFields(entry, action);
  if (event === "stats_task_finished") {
    const outcome = fields.outcome || "completed";
    const level = getStatsTaskSummaryLogLevel({ ...fields, outcome });
    return logger.taskSummary(event, { ...fields, outcome }, level);
  }
  if (OPERATION_USAGE_ACTIONS.has(action)) {
    if (!fields.operationId) {
      fields.operationId = randomUUID();
    }
    const level = getOperationUsageLogLevel(action, fields);
    return logger.operation(event, fields, level);
  }
  const level = fields.success === false ? "warn" : "info";
  return logger.userAction(event, fields, level);
}

export function createTimeoutSignal(timeoutMs, externalSignal) {
  const normalizedTimeout = Number(timeoutMs);
  const hasTimeout = Number.isFinite(normalizedTimeout) && normalizedTimeout > 0;
  if (!hasTimeout && !externalSignal) {
    return { signal: undefined, cleanup: () => {} };
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => {
    controller.abort(externalSignal.reason);
  };
  if (externalSignal?.aborted) {
    onExternalAbort();
  } else {
    externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = hasTimeout
    ? setTimeout(() => {
        timedOut = true;
        controller.abort(new Error(`Request timeout after ${normalizedTimeout}ms`));
      }, normalizedTimeout)
    : null;

  return {
    signal: controller.signal,
    get timedOut() {
      return timedOut;
    },
    cleanup: () => {
      if (timer) {
        clearTimeout(timer);
      }
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

export function classifyRequestFailureOutcome({
  error,
  externalSignal,
  responseStatus = "",
  timeoutState,
  failureKind = "",
} = {}) {
  if (REQUEST_FAILURE_KINDS.has(failureKind)) {
    return failureKind;
  }
  if (REQUEST_FAILURE_KINDS.has(error?.failureKind)) {
    return error.failureKind;
  }
  if (error?.manboFailureKind === "invalid_payload") {
    return "invalid_payload";
  }
  const externalAbortReason = externalSignal?.reason;
  const externalAbortIsCancellation = externalAbortReason?.name === "AbortError";
  if (
    timeoutState?.timedOut ||
    error?.requestTimedOut === true ||
    error?.name === "TimeoutError" ||
    externalAbortReason?.name === "TimeoutError" ||
    (externalSignal?.aborted && !externalAbortIsCancellation)
  ) {
    return "timeout";
  }
  if (externalSignal?.aborted || error?.name === "AbortError") {
    return "cancelled";
  }
  if (error?.name === "SyntaxError" || error instanceof SyntaxError) {
    return "invalid_payload";
  }
  const numericStatus = Number(
    responseStatus !== "" && responseStatus != null ? responseStatus : error?.status
  );
  return Number.isFinite(numericStatus) && numericStatus > 0 &&
    (numericStatus < 200 || numericStatus >= 300)
    ? numericStatus
    : "error";
}

const REQUEST_FAILURE_KINDS = new Set([
  "timeout",
  "cancelled",
  "http_status",
  "network",
  "invalid_payload",
]);

function normalizeRequestErrorMessage(error) {
  const rawMessage = String(error?.message || error || "Request failed")
    .replace(/https?:\/\/[^\s]+/gi, "[upstream-url]")
    .trim();
  return rawMessage.slice(0, 200);
}

function classifyRequestFailureKind({
  error,
  externalSignal,
  responseStatus = "",
  timeoutState,
  failureKind = "",
} = {}) {
  const explicitFailureKind = REQUEST_FAILURE_KINDS.has(failureKind)
    ? failureKind
    : REQUEST_FAILURE_KINDS.has(error?.failureKind)
      ? error.failureKind
      : "";
  if (explicitFailureKind) return explicitFailureKind;
  if (error?.manboFailureKind === "invalid_payload") {
    return "invalid_payload";
  }
  if (error?.status === "timeout" || error?.failureKind === "timeout") {
    return "timeout";
  }
  if (error?.status === "cancelled" || error?.failureKind === "cancelled") {
    return "cancelled";
  }
  const externalAbortReason = externalSignal?.reason;
  const externalAbortIsCancellation = externalAbortReason?.name === "AbortError";
  if (
    timeoutState?.timedOut ||
    error?.requestTimedOut === true ||
    error?.name === "TimeoutError" ||
    externalAbortReason?.name === "TimeoutError" ||
    (externalSignal?.aborted && !externalAbortIsCancellation)
  ) {
    return "timeout";
  }
  if (externalSignal?.aborted || error?.name === "AbortError") {
    return "cancelled";
  }
  if (error?.name === "SyntaxError" || error instanceof SyntaxError) {
    return "invalid_payload";
  }
  const numericStatus = Number(
    responseStatus !== "" && responseStatus != null ? responseStatus : error?.status
  );
  if (
    Number.isFinite(numericStatus) &&
    numericStatus > 0 &&
    (numericStatus < 200 || numericStatus >= 300)
  ) {
    return "http_status";
  }
  return "network";
}

function buildRequestFailureLogFields({
  error,
  externalSignal,
  responseStatus = "",
  timeoutState,
  failureKind = "",
  errorName = "",
  errorCode = "",
  errorMessage = "",
  upstreamCode = "",
} = {}) {
  const kind = classifyRequestFailureKind({
    error,
    externalSignal,
    responseStatus,
    timeoutState,
    failureKind,
  });
  const normalizedErrorName = String(errorName || error?.name || "Error").slice(0, 80);
  const rawErrorCode = errorCode || error?.code || error?.errorCode || "";
  const normalizedErrorCode = typeof rawErrorCode === "string"
    ? rawErrorCode.slice(0, 80)
    : "";
  const normalizedErrorMessage = errorMessage
    ? String(errorMessage).replace(/https?:\/\/[^\s]+/gi, "[upstream-url]").slice(0, 200)
    : normalizeRequestErrorMessage(error);
  const numericStatus = Number(
    responseStatus !== "" && responseStatus != null ? responseStatus : error?.status
  );
  const normalizedUpstreamCode = String(
    upstreamCode ?? error?.upstreamCode ?? error?.manboCode ?? ""
  ).slice(0, 80);
  return {
    failureKind: kind,
    errorName: normalizedErrorName,
    ...(normalizedErrorCode ? { errorCode: normalizedErrorCode } : {}),
    errorMessage: normalizedErrorMessage,
    ...(kind === "http_status" &&
    Number.isFinite(numericStatus) &&
    numericStatus > 0 &&
    (numericStatus < 200 || numericStatus >= 300)
      ? { httpStatus: numericStatus }
      : {}),
    ...(normalizedUpstreamCode ? { upstreamCode: normalizedUpstreamCode } : {}),
  };
}

function attachRequestFailureKind(error, failureKind) {
  if (error && typeof error === "object" && REQUEST_FAILURE_KINDS.has(failureKind)) {
    try {
      error.failureKind = failureKind;
    } catch (_) {
      // Preserve the original error when it cannot be annotated.
    }
  }
  return error;
}

function buildMissevanFetchHeaders(headers = {}) {
  const mergedHeaders = {
    ...MISSEVAN_BROWSER_HEADERS,
    ...(headers || {}),
  };
  delete mergedHeaders.Cookie;
  delete mergedHeaders.cookie;
  return mergedHeaders;
}

function normalizeMissevanFallbackBaseUrl(
  value = MISSEVAN_FALLBACK_DEFAULT_BASE_URL,
  defaultBaseUrl = MISSEVAN_FALLBACK_DEFAULT_BASE_URL
) {
  const rawValue = String(value || defaultBaseUrl).trim();

  try {
    const parsed = new URL(rawValue);
    parsed.hash = "";
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    return parsed.toString().replace(/\/+$/, "");
  } catch (_error) {
    return defaultBaseUrl;
  }
}

export function isMissevanFallbackEnabled({
  baseUrl = MISSEVAN_FALLBACK_BASE_URL,
  proxyToken = MISSEVAN_FALLBACK_PROXY_TOKEN,
} = {}) {
  return runtimePolicy.cloudProxy && Boolean(String(baseUrl || "").trim() && String(proxyToken || "").trim());
}

function shouldForceMissevanFallback() {
  return Boolean(getForcedMissevanFallbackRoute());
}

function isMissevanFallbackRouteEnabled(route) {
  return isMissevanFallbackEnabled({
    baseUrl: route?.baseUrl,
    proxyToken: route?.proxyToken,
  });
}

function getEnabledMissevanFallbackRoutes(routes = MISSEVAN_FALLBACK_ROUTES) {
  return routes.filter((route) => isMissevanFallbackRouteEnabled(route));
}

function hasEnabledMissevanFallbackRoutes() {
  return getEnabledMissevanFallbackRoutes().length > 0;
}

function getMissevanAccessDeniedCooldownUntil() {
  if (!isInAccessDeniedCooldown()) {
    return 0;
  }

  const routes = getEnabledMissevanFallbackRoutes();
  const fallbackRoutes = [];
  for (const route of routes) {
    const routeInCooldown = isMissevanFallbackRouteInCooldown(route);
    fallbackRoutes.push({
      key: route.key,
      enabled: true,
      state: getFallbackCooldownState(route.key),
    });
    if (!routeInCooldown) {
      break;
    }
  }
  const selection = selectMissevanRequestRoute({
    directState: getDirectCooldownState(),
    fallbackRoutes,
  });
  return selection.type === "blocked" ? selection.cooldownUntil : 0;
}

function shouldBlockMissevanAccessForCooldown() {
  return getMissevanAccessDeniedCooldownUntil() > Date.now();
}

function getForcedMissevanFallbackRoute() {
  const forceMode = MISSEVAN_FORCE_FALLBACK;
  const route = forceMode === "1"
    ? MISSEVAN_FALLBACK_ROUTES.find((candidate) => candidate.key === "primary")
    : forceMode === "2"
      ? MISSEVAN_FALLBACK_ROUTES.find((candidate) => candidate.key === "secondary")
      : null;

  return route && isMissevanFallbackRouteEnabled(route) ? route : null;
}

export function buildMissevanFallbackUrl(url, fallbackBaseUrl = MISSEVAN_FALLBACK_BASE_URL) {
  const targetUrl = typeof url === "string" ? new URL(url) : url;
  const normalizedBaseUrl = normalizeMissevanFallbackBaseUrl(fallbackBaseUrl);
  const fallbackUrl = new URL(normalizedBaseUrl);
  const basePath = fallbackUrl.pathname.replace(/\/+$/, "");
  const targetPath = String(targetUrl.pathname || "").replace(/^\/+/, "");

  fallbackUrl.pathname = `${basePath}/${targetPath}`.replace(/\/{2,}/g, "/");
  fallbackUrl.search = targetUrl.search;
  return fallbackUrl.toString();
}

function buildMissevanFallbackFetchOptions(route, options = {}, signal = undefined) {
  return {
    headers: {
      ...buildMissevanFetchHeaders(options.headers),
      "x-proxy-token": route.proxyToken,
    },
    signal,
  };
}

function createMissevanFallbackError(message, status = "", { cause, failureKind = "" } = {}) {
  const error = new Error(message);
  error.missevanFallback = true;
  error.status = status;
  if (cause !== undefined) {
    Object.defineProperty(error, "cause", {
      value: cause,
      configurable: true,
      writable: true,
    });
  }
  if (REQUEST_FAILURE_KINDS.has(failureKind)) {
    error.failureKind = failureKind;
  }
  return error;
}

function isMissevanFallbackError(error) {
  return error?.missevanFallback === true;
}

function getMissevanFallbackTimeoutMs(route, options = {}) {
  const routeTimeout = options.fallbackTimeoutMsByRoute?.[route?.key];
  const timeoutMs = routeTimeout ?? options.fallbackTimeoutMs ?? route?.timeoutMs;
  return Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
    ? Number(timeoutMs)
    : undefined;
}

function getAbortReason(signal) {
  return signal?.reason || new DOMException("Aborted", "AbortError");
}

function getMissevanFallbackSkipReason(signal) {
  if (!signal?.aborted) {
    return "";
  }
  return signal.reason?.name === "AbortError" ? "cancelled" : "budget_exhausted";
}

function recordSkippedMissevanFallbackRoute(url, route, options = {}, details = {}) {
  const fallbackSkipReason = getMissevanFallbackSkipReason(options.signal);
  if (!fallbackSkipReason) {
    return;
  }
  writeMissevanRequestUsageLog(url, {
    attempt: details.attempt,
    status: "skipped",
    success: false,
    accessDenied: false,
    fallbackUsed: true,
    fallbackRoute: route?.fallbackRoute,
    fallbackReason: details.reason,
    fallbackSkipReason,
    failureKind: fallbackSkipReason === "cancelled" ? "cancelled" : "timeout",
    cancelled: fallbackSkipReason === "cancelled",
    errorName: fallbackSkipReason === "cancelled" ? "AbortError" : "TimeoutError",
    errorMessage:
      fallbackSkipReason === "cancelled"
        ? "Missevan fallback skipped after client cancellation"
        : "Missevan fallback skipped after parent budget was exhausted",
  });
}

async function fetchMissevanViaFallbackRoute(url, route, options = {}, details = {}) {
  if (!isMissevanFallbackRouteEnabled(route)) {
    throw createMissevanFallbackError("Missevan fallback is not configured");
  }

  if (isMissevanFallbackRouteInCooldown(route)) {
    writeMissevanRequestUsageLog(url, {
      attempt: details.attempt,
      status: "cooldown",
      success: false,
      accessDenied: true,
      cooldownBlocked: true,
      fallbackUsed: true,
      fallbackRoute: route.fallbackRoute,
      fallbackReason: details.reason,
    });
    throw createCooldownError(getNearestMissevanCooldownUntil() - Date.now());
  }

  const timeout = createTimeoutSignal(
    getMissevanFallbackTimeoutMs(route, options),
    options.signal
  );
  const requestStartedAt = Date.now();
  let responseStatus = "";

  try {
    const response = await fetch(
      buildMissevanFallbackUrl(url, route.baseUrl),
      buildMissevanFallbackFetchOptions(route, options, timeout.signal)
    );
    responseStatus = response.status;

    if (!response.ok) {
      if (response.status === 418) {
        markMissevanFallbackRouteCooldown(route);
      }
      const responseError = createMissevanFallbackError(`HTTP ${response.status}`, response.status);
      responseError.name = "MissevanFallbackHttpError";
      responseError.code = `HTTP_${response.status}`;
      writeMissevanRequestUsageLog(url, {
        attempt: details.attempt,
        status: response.status,
        durationMs: Date.now() - requestStartedAt,
        success: false,
        accessDenied: response.status === 418,
        fallbackUsed: true,
        fallbackRoute: route.fallbackRoute,
        fallbackReason: details.reason,
        failureKind: "http_status",
        error: responseError,
        httpStatus: response.status,
      });
      throw responseError;
    }

    const payload = details.responseType === "text"
      ? await response.text()
      : await response.json();

    writeMissevanRequestUsageLog(url, {
      attempt: details.attempt,
      status: response.status,
      durationMs: Date.now() - requestStartedAt,
      success: true,
      accessDenied: false,
      fallbackUsed: true,
      fallbackRoute: route.fallbackRoute,
      fallbackReason: details.reason,
    });

    return payload;
  } catch (error) {
    const failureKind = classifyRequestFailureKind({
      error,
      externalSignal: options.signal,
      responseStatus,
      timeoutState: timeout,
    });
    const failureStatus = classifyRequestFailureOutcome({
      error,
      externalSignal: options.signal,
      responseStatus,
      timeoutState: timeout,
      failureKind,
    });
    if (!isMissevanFallbackError(error)) {
      writeMissevanRequestUsageLog(url, {
        attempt: details.attempt,
        status: failureStatus,
        durationMs: Date.now() - requestStartedAt,
        success: false,
        accessDenied: false,
        fallbackUsed: true,
        fallbackRoute: route.fallbackRoute,
        fallbackReason: details.reason,
        error,
        timeoutState: timeout,
        externalSignal: options.signal,
        failureKind,
      });
    }
    if (options.signal?.aborted) {
      throw getAbortReason(options.signal);
    }
    throw isMissevanFallbackError(error)
      ? error
      : createMissevanFallbackError(
          normalizeRequestErrorMessage(error) || "Missevan fallback failed",
          responseStatus !== "" && responseStatus != null ? responseStatus : failureStatus,
          { cause: error, failureKind }
        );
  } finally {
    timeout.cleanup();
  }
}

function fetchMissevanJsonViaFallbackRoute(url, route, options = {}, details = {}) {
  return fetchMissevanViaFallbackRoute(url, route, options, {
    ...details,
    responseType: "json",
  });
}

function fetchMissevanTextViaFallbackRoute(url, route, options = {}, details = {}) {
  return fetchMissevanViaFallbackRoute(url, route, options, {
    ...details,
    responseType: "text",
  });
}

async function fetchMissevanWithFallbackChain(url, options = {}, details = {}) {
  const routes = getEnabledMissevanFallbackRoutes(
    options.fallbackRoutes ?? MISSEVAN_FALLBACK_ROUTES
  );
  if (!routes.length) {
    throw createMissevanFallbackError("Missevan fallback is not configured");
  }

  let lastError;
  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index];
    if (options.signal?.aborted) {
      recordSkippedMissevanFallbackRoute(url, route, options, {
        ...details,
        reason: index === 0 ? details.reason : "primary_failed",
      });
      break;
    }
    try {
      return await fetchMissevanViaFallbackRoute(url, route, options, {
        ...details,
        reason: index === 0 ? details.reason : "primary_failed",
      });
    } catch (error) {
      lastError = error;
      if (options.signal?.aborted) {
        const nextRoute = routes[index + 1];
        if (nextRoute) {
          recordSkippedMissevanFallbackRoute(url, nextRoute, options, {
            ...details,
            reason: "primary_failed",
          });
        }
        break;
      }
      if (options.stopOnForbidden && error?.status === 403) {
        throw error;
      }
    }
  }

  if (options.signal?.aborted) {
    throw getAbortReason(options.signal);
  }
  const accessDeniedCooldownUntil = getMissevanAccessDeniedCooldownUntil();
  if (accessDeniedCooldownUntil > Date.now()) {
    throw createCooldownError(accessDeniedCooldownUntil - Date.now());
  }

  throw lastError || getAbortReason(options.signal);
}

export function fetchMissevanJsonWithFallbackChain(url, options = {}, details = {}) {
  return fetchMissevanWithFallbackChain(url, options, {
    ...details,
    responseType: "json",
  });
}

function fetchMissevanTextWithFallbackChain(url, options = {}, details = {}) {
  return fetchMissevanWithFallbackChain(url, options, {
    ...details,
    responseType: "text",
  });
}

export function buildFetchOptions(url, options = {}) {
  const targetUrl = typeof url === "string" ? new URL(url) : url;
  const fetchOptions = {
    headers: options.missevan
      ? buildMissevanFetchHeaders(options.headers)
      : options.headers,
    signal: options.signal,
    dispatcher: options.dispatcher,
    redirect: options.redirect,
  };

  if (!fetchOptions.dispatcher && targetUrl.hostname === MANBO_API_FALLBACK_HOST) {
    fetchOptions.dispatcher = manboFetchDispatcher;
  }

  return fetchOptions;
}

function getMissevanRequestLogEndpoint(url) {
  try {
    const targetUrl = typeof url === "string" ? new URL(url) : url;
    return String(targetUrl.pathname || "")
      .replace(/^\/+/, "")
      .replace(/\/+$/, "") || "root";
  } catch (_error) {
    return "unknown";
  }
}

function getRequestLogPlatform(url) {
  try {
    const hostname = (typeof url === "string" ? new URL(url) : url).hostname;
    if (hostname.includes("missevan.com")) {
      return "missevan";
    }
    if (hostname.includes("kilamanbo.com") || hostname.includes("kilaaudio.com")) {
      return "manbo";
    }
    return hostname || "external";
  } catch (_) {
    return "external";
  }
}

function getRequestLogHost(url) {
  try {
    return String((typeof url === "string" ? new URL(url) : url).hostname || "")
      .slice(0, 120);
  } catch (_) {
    return "";
  }
}

function getManboUpstreamRoute(url) {
  const hostname = getRequestLogHost(url);
  if (hostname === MANBO_API_PRIMARY_HOST) {
    return "primary";
  }
  if (hostname === MANBO_API_FALLBACK_HOST) {
    return "legacy_fallback";
  }
  return "";
}

function recordGenericRequestAttempt(url, details = {}) {
  const pageNo = getRequestLogPageNo(url);
  recordOperationAttempt({
    platform: getRequestLogPlatform(url),
    upstreamHost: getRequestLogHost(url),
    ...(getManboUpstreamRoute(url)
      ? { upstreamRoute: getManboUpstreamRoute(url) }
      : {}),
    endpoint: getMissevanRequestLogEndpoint(url),
    attempt: Math.max(0, Number(details.attempt ?? 0) || 0),
    status: details.status ?? "",
    durationMs: Math.max(0, Math.round(Number(details.durationMs ?? 0) || 0)),
    success: Boolean(details.success),
    accessDenied: Boolean(details.accessDenied),
    cooldownBlocked: Boolean(details.cooldownBlocked),
    fallbackUsed: Boolean(details.fallbackUsed),
    fallbackRoute: String(details.fallbackRoute || ""),
    fallbackReason: String(details.fallbackReason || ""),
    fallbackSkipReason: String(details.fallbackSkipReason || ""),
    cancelled: Boolean(details.cancelled),
    ...(details.success || details.cooldownBlocked
      ? {}
      : buildRequestFailureLogFields({
          error: details.error,
          externalSignal: details.externalSignal,
          responseStatus: details.httpStatus ?? details.status,
          timeoutState: details.timeoutState,
          failureKind: details.failureKind,
          errorName: details.errorName,
          errorCode: details.errorCode,
          errorMessage: details.errorMessage,
          upstreamCode: details.upstreamCode,
        })),
    ...(pageNo ? { pageNo } : {}),
  });
}

function writeMissevanRequestUsageLog(url, details = {}) {
  const entry = {
    platform: "missevan",
    endpoint: getMissevanRequestLogEndpoint(url),
    attempt: Math.max(0, Number(details.attempt ?? 0) || 0),
    status: details.status ?? "",
    durationMs: Math.max(0, Math.round(Number(details.durationMs ?? 0) || 0)),
    success: Boolean(details.success),
    accessDenied: Boolean(details.accessDenied),
    cooldownBlocked: Boolean(details.cooldownBlocked),
    fallbackUsed: Boolean(details.fallbackUsed),
    fallbackRoute: String(details.fallbackRoute || ""),
    fallbackReason: String(details.fallbackReason || ""),
    fallbackSkipReason: String(details.fallbackSkipReason || ""),
    cancelled: Boolean(details.cancelled),
    ...(details.success || details.cooldownBlocked
      ? {}
      : buildRequestFailureLogFields({
          error: details.error,
          externalSignal: details.externalSignal,
          responseStatus: details.httpStatus ?? details.status,
          timeoutState: details.timeoutState,
          failureKind: details.failureKind,
          errorName: details.errorName,
          errorCode: details.errorCode,
          errorMessage: details.errorMessage,
          upstreamCode: details.upstreamCode,
        })),
  };
  if (recordOperationAttempt(entry)) {
    return;
  }
  void writeUsageLog({ action: "missevan_request", ...entry });
}

function ensureMissevanFetchOptions(options = {}) {
  if (!options.missevan || options.beforeAttempt) {
    return options;
  }
  return {
    ...options,
    beforeAttempt: () => waitForMissevanRequestSlot(options.signal),
  };
}

function buildMissevanRequestOptions(options = {}) {
  return {
    missevan: true,
    signal: options.signal,
    ...(options.fallbackTimeoutMsByRoute
      ? { fallbackTimeoutMsByRoute: options.fallbackTimeoutMsByRoute }
      : {}),
  };
}

async function fetchJsonWithRetry(url, retries = 2, delayMs = 250, options = {}) {
  options = ensureMissevanFetchOptions(options);
  const forcedFallbackRoute = options.missevan ? getForcedMissevanFallbackRoute() : null;
  if (forcedFallbackRoute) {
    return fetchMissevanJsonViaFallbackRoute(url, forcedFallbackRoute, options, {
      attempt: 0,
      reason: "forced",
    });
  }

  if (options.missevan && isInAccessDeniedCooldown()) {
    if (hasEnabledMissevanFallbackRoutes()) {
      return fetchMissevanJsonWithFallbackChain(url, options, {
        attempt: 0,
        reason: "cooldown",
      });
    }

    writeMissevanRequestUsageLog(url, {
      attempt: 0,
      status: "cooldown",
      success: false,
      accessDenied: true,
      cooldownBlocked: true,
    });
    throw createCooldownError();
  }

  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    let cleanup = () => {};
    let timeoutState = null;
    let requestStartedAt = 0;
    let responseStatus = "";
    let requestLogged = false;

    try {
      await options.beforeAttempt?.();
      if (options.missevan && isInAccessDeniedCooldown()) {
        if (hasEnabledMissevanFallbackRoutes()) {
          return fetchMissevanJsonWithFallbackChain(url, options, {
            attempt: attempt + 1,
            reason: "cooldown",
          });
        }

        writeMissevanRequestUsageLog(url, {
          attempt: attempt + 1,
          status: "cooldown",
          success: false,
          accessDenied: true,
          cooldownBlocked: true,
        });
        throw createCooldownError();
      }

      timeoutState = createTimeoutSignal(options.timeoutMs, options.signal);
      const signal = timeoutState.signal;
      cleanup = timeoutState.cleanup;
      requestStartedAt = Date.now();
      const response = await fetch(
        url,
        buildFetchOptions(url, {
          ...options,
          signal,
        })
      );
      responseStatus = response.status;

      if (!response.ok) {
        if (options.missevan) {
          writeMissevanRequestUsageLog(url, {
            attempt: attempt + 1,
            status: response.status,
            durationMs: Date.now() - requestStartedAt,
            success: false,
            accessDenied: response.status === 418,
          });
          requestLogged = true;
        } else if (getActiveOperationTrace()) {
          recordGenericRequestAttempt(url, {
            attempt: attempt + 1,
            status: response.status,
            durationMs: Date.now() - requestStartedAt,
            success: false,
            failureKind: "http_status",
            error: Object.assign(new Error(`HTTP ${response.status}`), {
              name: "HttpStatusError",
              status: response.status,
              code: `HTTP_${response.status}`,
            }),
            httpStatus: response.status,
          });
          requestLogged = true;
        }
        if (options.missevan && response.status === 418 && hasEnabledMissevanFallbackRoutes()) {
          markAccessDeniedCooldown();
          return fetchMissevanJsonWithFallbackChain(url, options, {
            attempt: attempt + 1,
            reason: "direct_418",
          });
        }
        throw Object.assign(new Error(`HTTP ${response.status}`), {
          name: "HttpStatusError",
          status: response.status,
          code: `HTTP_${response.status}`,
        });
      }

      const data = await response.json();
      if (options.missevan) {
        writeMissevanRequestUsageLog(url, {
          attempt: attempt + 1,
          status: response.status,
          durationMs: Date.now() - requestStartedAt,
          success: true,
          accessDenied: false,
        });
        requestLogged = true;
        markSuccessfulMissevanRequest();
      } else if (getActiveOperationTrace()) {
        recordGenericRequestAttempt(url, {
          attempt: attempt + 1,
          status: response.status,
          durationMs: Date.now() - requestStartedAt,
          success: true,
        });
        requestLogged = true;
      }
      return data;
    } catch (error) {
      if (timeoutState?.timedOut) {
        error.requestTimedOut = true;
      }
      if (isCooldownError(error)) {
        throw error;
      }

      const failureKind = classifyRequestFailureKind({
        error,
        externalSignal: options.signal,
        responseStatus,
        timeoutState,
      });
      attachRequestFailureKind(error, failureKind);

      if (isMissevanFallbackError(error)) {
        throw error;
      }

      if (options.missevan && isAccessDeniedError(error)) {
        markAccessDeniedCooldown();
        if (!requestLogged) {
          writeMissevanRequestUsageLog(url, {
            attempt: attempt + 1,
            status: responseStatus || "error",
            durationMs: requestStartedAt ? Date.now() - requestStartedAt : 0,
            success: false,
            accessDenied: true,
          });
        }
        throw error;
      }

      if (options.missevan && !requestLogged) {
        const failureStatus = classifyRequestFailureOutcome({
          error,
          externalSignal: options.signal,
          responseStatus,
          timeoutState,
        });
        writeMissevanRequestUsageLog(url, {
          attempt: attempt + 1,
          status: failureStatus,
          durationMs: requestStartedAt ? Date.now() - requestStartedAt : 0,
          success: false,
          accessDenied: false,
          error,
          externalSignal: options.signal,
          responseStatus,
          timeoutState,
          failureKind,
        });
      } else if (!options.missevan && !requestLogged && getActiveOperationTrace()) {
        recordGenericRequestAttempt(url, {
          attempt: attempt + 1,
          status: classifyRequestFailureOutcome({
            error,
            externalSignal: options.signal,
            responseStatus,
            timeoutState,
          }),
          durationMs: requestStartedAt ? Date.now() - requestStartedAt : 0,
          success: false,
          error,
          externalSignal: options.signal,
          responseStatus,
          timeoutState,
          failureKind,
        });
      }

      lastError = error;
      if (options.signal?.aborted || (options.stopOnForbidden && error?.status === 403)) {
        throw error;
      }
      if (attempt < retries) {
        await sleep(delayMs * (attempt + 1), options.signal);
      }
    } finally {
      cleanup();
    }
  }

  throw lastError;
}

async function fetchTextWithRetry(url, retries = 2, delayMs = 250, options = {}) {
  options = ensureMissevanFetchOptions(options);
  const forcedFallbackRoute = options.missevan ? getForcedMissevanFallbackRoute() : null;
  if (forcedFallbackRoute) {
    return fetchMissevanTextViaFallbackRoute(url, forcedFallbackRoute, options, {
      attempt: 0,
      reason: "forced",
    });
  }

  if (options.missevan && isInAccessDeniedCooldown()) {
    if (hasEnabledMissevanFallbackRoutes()) {
      return fetchMissevanTextWithFallbackChain(url, options, {
        attempt: 0,
        reason: "cooldown",
      });
    }

    writeMissevanRequestUsageLog(url, {
      attempt: 0,
      status: "cooldown",
      success: false,
      accessDenied: true,
      cooldownBlocked: true,
    });
    throw createCooldownError();
  }

  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    let cleanup = () => {};
    let timeoutState = null;
    let requestStartedAt = 0;
    let responseStatus = "";
    let requestLogged = false;

    try {
      await options.beforeAttempt?.();
      if (options.missevan && isInAccessDeniedCooldown()) {
        if (hasEnabledMissevanFallbackRoutes()) {
          return fetchMissevanTextWithFallbackChain(url, options, {
            attempt: attempt + 1,
            reason: "cooldown",
          });
        }

        writeMissevanRequestUsageLog(url, {
          attempt: attempt + 1,
          status: "cooldown",
          success: false,
          accessDenied: true,
          cooldownBlocked: true,
        });
        throw createCooldownError();
      }

      timeoutState = createTimeoutSignal(options.timeoutMs, options.signal);
      const signal = timeoutState.signal;
      cleanup = timeoutState.cleanup;

      requestStartedAt = Date.now();
      const response = await fetch(
        url,
        buildFetchOptions(url, {
          ...options,
          signal,
        })
      );
      responseStatus = response.status;

      if (!response.ok) {
        if (options.missevan) {
          writeMissevanRequestUsageLog(url, {
            attempt: attempt + 1,
            status: response.status,
            durationMs: Date.now() - requestStartedAt,
            success: false,
            accessDenied: response.status === 418,
          });
          requestLogged = true;
        }
        if (options.missevan && response.status === 418 && hasEnabledMissevanFallbackRoutes()) {
          markAccessDeniedCooldown();
          return fetchMissevanTextWithFallbackChain(url, options, {
            attempt: attempt + 1,
            reason: "direct_418",
          });
        }
        throw Object.assign(new Error(`HTTP ${response.status}`), {
          name: "HttpStatusError",
          status: response.status,
          code: `HTTP_${response.status}`,
        });
      }

      const text = await response.text();
      if (options.missevan) {
        writeMissevanRequestUsageLog(url, {
          attempt: attempt + 1,
          status: response.status,
          durationMs: Date.now() - requestStartedAt,
          success: true,
          accessDenied: false,
        });
        requestLogged = true;
        markSuccessfulMissevanRequest();
      }
      return text;
    } catch (error) {
      if (timeoutState?.timedOut) {
        error.requestTimedOut = true;
      }
      if (isCooldownError(error)) {
        throw error;
      }

      if (isMissevanFallbackError(error)) {
        throw error;
      }

      if (options.missevan && isAccessDeniedError(error)) {
        markAccessDeniedCooldown();
        if (!requestLogged) {
          writeMissevanRequestUsageLog(url, {
            attempt: attempt + 1,
            status: responseStatus || "error",
            durationMs: requestStartedAt ? Date.now() - requestStartedAt : 0,
            success: false,
            accessDenied: true,
          });
        }
        throw error;
      }

      if (options.missevan && !requestLogged) {
        const failureKind = classifyRequestFailureKind({
          error,
          externalSignal: options.signal,
          responseStatus,
          timeoutState,
        });
        writeMissevanRequestUsageLog(url, {
          attempt: attempt + 1,
          status: classifyRequestFailureOutcome({
            error,
            externalSignal: options.signal,
            responseStatus,
            timeoutState,
          }),
          durationMs: requestStartedAt ? Date.now() - requestStartedAt : 0,
          success: false,
          accessDenied: false,
          error,
          externalSignal: options.signal,
          responseStatus,
          timeoutState,
          failureKind,
        });
      }

      lastError = error;
      if (options.signal?.aborted) {
        throw error;
      }
      if (attempt < retries) {
        await sleep(delayMs * (attempt + 1), options.signal);
      }
    } finally {
      cleanup();
    }
  }

  throw lastError;
}

function getRequestLogPageNo(url) {
  try {
    const pageNo = Number((typeof url === "string" ? new URL(url) : url).searchParams.get("pageNo"));
    return Number.isInteger(pageNo) && pageNo > 0 ? pageNo : null;
  } catch (_) {
    return null;
  }
}

function formatImageProxyError(error) {
  return [
    error?.name ? `name=${error.name}` : "",
    error?.type ? `type=${error.type}` : "",
    error?.code ? `code=${error.code}` : "",
    error?.status ? `status=${error.status}` : "",
    error?.message ? `message=${error.message}` : "",
  ].filter(Boolean).join(" ");
}

async function fetchImageBufferWithRetry(targetUrl) {
  let lastError;
  let attempts = 0;

  for (let attempt = 0; attempt <= IMAGE_PROXY_RETRIES; attempt += 1) {
    attempts = attempt + 1;
    const { signal, cleanup } = createTimeoutSignal(IMAGE_PROXY_TIMEOUT_MS);
    let response;

    try {
      let currentUrl = validateImageProxyUrl(targetUrl, isAllowedImageHost);
      for (let redirectCount = 0; redirectCount <= IMAGE_PROXY_MAX_REDIRECTS; redirectCount += 1) {
        response = await fetch(
          currentUrl.toString(),
          buildFetchOptions(currentUrl, {
            signal,
            redirect: "manual",
          })
        );
        if (![301, 302, 303, 307, 308].includes(response.status)) {
          break;
        }
        await cancelResponseBody(response.body);
        if (redirectCount >= IMAGE_PROXY_MAX_REDIRECTS) {
          throw new ImageProxyPolicyError("Image proxy redirect limit exceeded", {
            status: 400,
            code: "INVALID_IMAGE_REDIRECT",
          });
        }
        const location = response.headers.get("location");
        if (!location) {
          throw new ImageProxyPolicyError("Image proxy redirect is missing a location", {
            status: 502,
            code: "INVALID_IMAGE_REDIRECT",
          });
        }
        currentUrl = validateImageProxyUrl(new URL(location, currentUrl), isAllowedImageHost);
      }

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
      }

      try {
        assertImageContentLength(
          response.headers.get("content-length"),
          IMAGE_PROXY_MAX_BYTES
        );
      } catch (error) {
        await cancelResponseBody(response.body);
        throw error;
      }
      const buffer = await readImageBodyWithLimit(
        response.body,
        IMAGE_PROXY_MAX_BYTES
      );
      const contentType = detectImageContentType(buffer);
      if (!contentType) {
        throw new ImageProxyPolicyError("Image response type is not supported", {
          status: 415,
          code: "IMAGE_TYPE_UNSUPPORTED",
        });
      }
      return {
        attempts,
        buffer,
        contentType,
      };
    } catch (error) {
      lastError = error;
      if (
        error?.retryable === false ||
        (response && response.status >= 400 && response.status < 500)
      ) {
        break;
      }
      if (attempt < IMAGE_PROXY_RETRIES) {
        await sleep(IMAGE_PROXY_RETRY_DELAY_MS * (attempt + 1));
      }
    } finally {
      cleanup();
    }
  }

  const error = lastError || new Error("Image proxy request failed");
  error.attempts = attempts;
  throw error;
}

function normalizeMissevanNonnegativeNumber(value) {
  return typeof value === "number" || typeof value === "string" ? normalizePlayCountTotal(value) : null;
}

export function normalizeMissevanDramaInfo(info, { fromSound = false } = {}) {
  if (!info?.drama) {
    return null;
  }

  const drama = info.drama;
  const episodes = Array.isArray(info?.episodes?.episode) ? info.episodes.episode : [];
  const price = Number(drama.price ?? 0);

  return {
    drama: {
      ...drama,
      id: Number(drama.id),
      name: drama.name || "",
      cover: drama.cover || "",
      vip: Number(drama.vip ?? 0),
      price,
      member_price: resolveMissevanMemberPrice(price, drama?.vip_discount?.price),
      is_member: Number(drama.vip ?? 0) === 1,
      view_count: normalizeMissevanNonnegativeNumber(drama.view_count),
      subscription_num: Number(drama.subscription_num ?? 0),
      updated_at: normalizeTextValue(
        drama.updated_at ?? drama.updatedAt ?? drama.lastupdate_time ?? drama.lastUpdateTime
      ),
      platform: "missevan",
      pay_type: normalizeMissevanPayType(drama.pay_type ?? drama.payType),
    },
    episodes: {
      episode: episodes.map((episode) => {
        const needPay = fromSound && ![0, 1, "0", "1", false, true].includes(episode.need_pay)
          ? null : Number(episode.need_pay ?? 0);
        const episodePrice = fromSound
          ? normalizeMissevanNonnegativeNumber(episode.price) : Number(episode.price ?? 0);
        const paymentUnknown = fromSound && needPay == null &&
          !(episodePrice > 0) && !isMemberEpisode("missevan", episode);
        return {
          ...episode,
          sound_id: Number(episode.sound_id),
          name: episode.name || "",
          duration: Number(episode.duration ?? 0),
          need_pay: needPay,
          price: episodePrice,
          ...(paymentUnknown ? { payment_status_unknown: true } : {}),
        };
      }),
    },
    cvs: extractMissevanCvEntries(info).map((entry) => ({
      cvId: entry.cvId,
      displayName: entry.displayName,
      roleName: entry.roleName,
    })),
    platform: "missevan",
  };
}

async function fetchSoundSummary(soundId, options = {}) {
  const data = await fetchJsonWithRetry(
    `https://www.missevan.com/sound/getsound?soundid=${soundId}`,
    2,
    250,
    buildMissevanRequestOptions(options)
  );
  if (data?.success === false) {
    throw new Error(normalizeTextValue(data.info?.message) || "音频详情暂不可用");
  }
  const sound = data?.info?.sound || data?.info || {};
  const viewCount = options.requirePlayCount === true
    ? normalizeMissevanNonnegativeNumber(sound.view_count)
    : Number(sound.view_count ?? 0);
  const duration = Number(sound.duration ?? 0);
  const rawCommentCount = sound.comment_count;
  const commentCount =
    rawCommentCount == null || rawCommentCount === ""
      ? null
      : Number(rawCommentCount);

  const summary = {
    sound_id: Number(soundId),
    success: true,
    view_count: viewCount,
    viewCountWan: viewCount == null ? "" : sound.view_count_formatted || formatPlayCountWan(viewCount),
    duration,
    comment_count:
      Number.isFinite(commentCount) && commentCount >= 0 ? commentCount : null,
    playCountFailed: options.requirePlayCount === true && viewCount == null,
    accessDenied: false,
    error: "",
    cached: false,
  };

  return summary;
}

function writeWatchCountUsageLog({
  episode = {},
  summary = null,
  calculationMode = "selected_sum",
  success = false,
  error = null,
} = {}) {
  const soundid = String(episode?.sound_id ?? summary?.sound_id ?? "").trim();
  const title = String(episode?.episode_title ?? episode?.name ?? "").trim();
  void writeUsageLog({
    platform: "missevan",
    action: "watch_count",
    soundid: soundid,
    title: title,
    dramaId: String(episode?.drama_id ?? "").trim(),
    dramaTitle: String(episode?.drama_title ?? "").trim(),
    episodeTitle: title,
    viewCount: Number(summary?.view_count ?? 0),
    calculationMode,
    success: Boolean(success),
    accessDenied: Boolean(summary?.accessDenied || isMissevanAccessDenied(error)),
    cached: Boolean(summary?.cached),
    errorMessage: success ? "" : String(error?.message ?? summary?.error ?? "").slice(0, 200),
  });
}

async function loadMissevanHistoricalEpisodeTitles(signal) {
  signal?.throwIfAborted();
  if (!runtimePolicy.cloudData || !upstashClient.enabled) return {};
  try {
    const raw = await upstashClient.command(["GET", "missevan:patchinfo:v2"], {
      signal,
      timeoutMs: 5_000,
    });
    return (typeof raw === "string" ? JSON.parse(raw) : raw) ?? {};
  } catch (error) {
    signal?.throwIfAborted();
    void logger.warn("missevan_historical_episode_titles_unavailable", {
      platform: "missevan",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return {};
  }
}

async function fetchMissevanHistoricalDramaInfo(dramaId, options) {
  const store = await waitForMissevanInfoStore(options.signal);
  const record = store.byDramaId.get(String(Number(dramaId)));
  const paidIds = record?.paidSoundIds ? new Set(record.paidSoundIds) : null;
  const libraryCard = record ? buildMissevanSearchFallbackCard(record) : null;
  const primarySoundId = libraryCard?.sound_id;
  const historicalCard = libraryCard ? {
    ...libraryCard,
    sound_id: Number.isSafeInteger(primarySoundId) && primarySoundId > 0
      ? primarySoundId
      : paidIds?.values().next().value ?? null,
    details_unavailable: true,
    metrics_by_sound: true,
  } : null;

  const drama = { id: Number(dramaId), name: record?.title };
  const historicalRevenue = options.allowHistoricalRevenue || options.useHistoricalRevenue;
  const isMember = Boolean(record?.is_member || record?.vipPrice > 0);
  const episodePrice = record?.episodePrice ?? 0;
  const seasonPrice = record?.price ?? 0;
  const price = episodePrice || seasonPrice;
  const rewardOnlyFallback = historicalRevenue && !isMember && !(price > 0 && paidIds?.size);
  if (historicalRevenue) {
    Object.assign(drama, {
      pay_type: isMember ? 0 : episodePrice > 0 ? 1 : seasonPrice > 0 ? 2 : null,
      price: isMember ? 0 : price,
      member_price: record?.vipPrice ?? 0,
      is_member: isMember,
    });
  }
  const soundIds = historicalRevenue && (isMember || rewardOnlyFallback)
    ? []
    : options.allowHistoricalEpisodes
      ? Array.from(new Set((record?.soundIds ?? []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)))
      : Array.from(paidIds ?? []);
  const titleSnapshot = soundIds.length && !options.skipHistoricalEpisodeTitles
    ? await (options.getHistoricalEpisodeTitles ?? loadMissevanHistoricalEpisodeTitles)(options.signal)
    : {};
  options.signal?.throwIfAborted();
  const titles = titleSnapshot[drama.id] ?? {};
  return {
    historical_episodes: soundIds.length > 0,
    ...(options.allowPaidIdFallback ? { paid_id_fallback: true } : {}),
    ...(historicalRevenue ? { historical_revenue: true, reward_only_fallback: rewardOnlyFallback } : {}),
    historical_card: historicalCard,
    drama,
    episodes: {
      episode: soundIds.map((id) => ({
        sound_id: id,
        name: normalizeTextValue(titles[id]) || "分集标题暂不可用",
        need_pay: paidIds ? Number(paidIds.has(id)) : null,
        ...(!paidIds ? { payment_status_unknown: true } : {}),
      })),
    },
  };
}

function didSearchCardMetricsTimeOut({ signal, metricsRequestSignal }) {
  return signal?.aborted === true && metricsRequestSignal?.aborted === false;
}

async function fetchDramaInfo(dramaId, soundId = null, options = {}) {
  if (!dramaId) return fetchMissevanDramaInfo(dramaId, soundId, options);
  if (options.useHistoricalRevenue) return fetchMissevanHistoricalDramaInfo(dramaId, options);
  const allowForbiddenFallback = options.allowPaidIdFallback || options.allowHistoricalEpisodes || options.allowHistoricalRevenue;
  if (!options.allowPlaybackFallback && !allowForbiddenFallback && !soundId) {
    return fetchMissevanDramaInfo(dramaId, null, options);
  }

  let firstError;
  let partialMetrics = null;
  try {
    const info = options.soundMetricsOnly
      ? null
      : await fetchMissevanDramaInfo(dramaId, null, { ...options, stopOnForbidden: allowForbiddenFallback });
    if (info && (options.allowPlaybackFallback || !soundId || info.episodes.episode.length)) {
      if (!options.includeSubscriptionMetric || info.drama.view_count != null) return info;
      partialMetrics = info;
    }
  } catch (error) {
    if (options.signal?.aborted || isMissevanAccessDenied(error)) throw error;
    if (allowForbiddenFallback && Number(error?.status) === 403) {
      const historical = await fetchMissevanHistoricalDramaInfo(dramaId, options);
      if (historical.historical_revenue || historical.historical_episodes) return historical;
      error.catalogForbidden = true;
      error.historicalCard = historical.historical_card;
      throw error;
    }
    firstError = error;
  }

  let fallbackSoundIds = normalizeStringIdArray([soundId], 1);
  if (options.allowPlaybackFallback) {
    let store;
    try {
      store = await waitForMissevanInfoStore(options.signal);
    } catch (error) {
      if (partialMetrics?.drama.subscription_num != null && didSearchCardMetricsTimeOut(options)) {
        return { ...partialMetrics, metricLookupInterrupted: true };
      }
      throw error;
    }
    const record = store.byDramaId.get(String(Number(dramaId)));
    const librarySoundIds = normalizeStringIdArray(record?.soundIds, 3);
    if (options.soundMetricsOnly) {
      const primarySoundId = Number(librarySoundIds[0]);
      const preferredSoundId = Number.isSafeInteger(primarySoundId) && primarySoundId > 0
        ? primarySoundId
        : record?.paidSoundIds?.[0];
      fallbackSoundIds = [...new Set([
        ...fallbackSoundIds, preferredSoundId, record?.paidSoundIds?.[0], ...librarySoundIds, ...(record?.paidSoundIds ?? []),
      ].map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 3);
    } else if (librarySoundIds.length) {
      fallbackSoundIds = librarySoundIds;
    }
  }
  for (const fallbackSoundId of fallbackSoundIds) {
    try {
      options.signal?.throwIfAborted();
      const info = await fetchMissevanDramaInfo(dramaId, fallbackSoundId, options);
      if (!info) continue;
      if (!options.includeSubscriptionMetric) return info;
      const preferred = !partialMetrics || (partialMetrics.drama.view_count == null && info.drama.view_count != null)
        ? info : partialMetrics;
      const subscriptionNum = preferred.drama.subscription_num
        ?? partialMetrics?.drama.subscription_num
        ?? info.drama.subscription_num;
      partialMetrics = {
        ...preferred,
        drama: { ...preferred.drama, subscription_num: subscriptionNum },
      };
      if (partialMetrics.drama.view_count != null && partialMetrics.drama.subscription_num != null) {
        return partialMetrics;
      }
    } catch (error) {
      const accessDenied = isMissevanAccessDenied(error);
      if (options.signal?.aborted || accessDenied) {
        if (partialMetrics?.drama.subscription_num != null &&
            (didSearchCardMetricsTimeOut(options) || (accessDenied && !options.signal?.aborted))) {
          return { ...partialMetrics, metricLookupInterrupted: true };
        }
        throw error;
      }
      firstError ??= error;
    }
  }

  if (partialMetrics?.drama.subscription_num != null && didSearchCardMetricsTimeOut(options)) {
    return { ...partialMetrics, metricLookupInterrupted: true };
  }
  options.signal?.throwIfAborted();
  if (partialMetrics) return partialMetrics;
  if (firstError) throw firstError;
  return null;
}

function getMissevanMainEpisodeIds(info) {
  const episodes = info.episodes?.episode;
  if (!Array.isArray(episodes) || !episodes.length) return null;
  const ids = episodes.map((episode) => String(episode?.sound_id ?? "").trim());
  const uniqueIds = new Set(ids);
  return uniqueIds.size === ids.length && ids.every((id) => isNumericId(id) && Number(id) > 0)
    ? uniqueIds : null;
}

function hasMissevanCompleteMainEpisodes(info, dramaId) {
  const episodeIds = getMissevanMainEpisodeIds(info);
  const record = missevanInfoStore.byDramaId.get(String(Number(dramaId)));
  return Boolean(episodeIds && !record?.soundIds?.some((savedId) => !episodeIds.has(savedId)));
}

async function fetchMissevanDramaInfo(dramaId, soundId, options) {
  const data = await fetchJsonWithRetry(
    soundId
      ? `https://www.missevan.com/dramaapi/getdramabysound?sound_id=${soundId}`
      : `https://www.missevan.com/dramaapi/getdrama?drama_id=${dramaId}`,
    2,
    250,
    {
      ...buildMissevanRequestOptions(options),
      stopOnForbidden: options.stopOnForbidden,
    }
  );

  if (data?.success && data.info?.drama) {
    const { id, view_count: rawViewCount } = data.info.drama;
    const viewCount = normalizeMissevanNonnegativeNumber(rawViewCount);
    if (dramaId && Number(id) !== Number(dramaId)) return null;
    if (dramaId && options.allowPlaybackFallback) {
      const subscriptionNum = normalizeMissevanNonnegativeNumber(data.info.drama.subscription_num);
      if (viewCount == null && (!options.includeSubscriptionMetric || subscriptionNum == null)) return null;
      if (soundId) return {
        playbackOnly: true,
        detailsUnavailable: options.soundMetricsOnly || !hasMissevanCompleteMainEpisodes(data.info, dramaId),
        drama: {
          view_count: viewCount,
          subscription_num: subscriptionNum,
        },
      };
    } else if (dramaId && (soundId || viewCount == null)) {
      if (soundId) {
        await ensureInfoStoreReadyForSearch(missevanInfoStore);
        options.signal?.throwIfAborted();
        if (!hasMissevanCompleteMainEpisodes(data.info, dramaId)) return null;
      } else if (!getMissevanMainEpisodeIds(data.info)) {
        return null;
      }
    }
    let normalized = normalizeMissevanDramaInfo(data.info, { fromSound: Boolean(soundId) });
    if (options.includeSubscriptionMetric) {
      normalized.drama.subscription_num = normalizeMissevanNonnegativeNumber(data.info.drama.subscription_num);
    }
    const resolvedSoundId = Number(
      soundId ?? normalized?.episodes?.episode?.[0]?.sound_id
    );

    const needsSubscriptionBackfill = Number(normalized?.drama?.subscription_num ?? 0) <= 0;
    const needsUpdatedAtBackfill = !normalizeTextValue(normalized?.drama?.updated_at);

    if (!soundId && normalized && resolvedSoundId > 0 && (needsSubscriptionBackfill || needsUpdatedAtBackfill)) {
      try {
        const bySoundData = await fetchJsonWithRetry(
          `https://www.missevan.com/dramaapi/getdramabysound?sound_id=${resolvedSoundId}`,
          2,
          250,
          buildMissevanRequestOptions(options)
        );
        if (bySoundData?.success && bySoundData?.info) {
          const bySoundNormalized = normalizeMissevanDramaInfo(bySoundData.info);
          const bySoundSubscriptionNum = Number(bySoundNormalized?.drama?.subscription_num ?? 0);
          const bySoundUpdatedAt = normalizeTextValue(bySoundNormalized?.drama?.updated_at);
          if (bySoundSubscriptionNum > 0 || bySoundUpdatedAt) {
            normalized = {
              ...normalized,
              drama: {
                ...normalized.drama,
                ...(bySoundSubscriptionNum > 0 ? { subscription_num: bySoundSubscriptionNum } : {}),
                ...(bySoundUpdatedAt ? { updated_at: bySoundUpdatedAt } : {}),
              },
            };
          }
        }
      } catch (error) {
        if (options.signal?.aborted &&
            !(normalized.drama.subscription_num != null && didSearchCardMetricsTimeOut(options))) {
          throw error;
        }
        void logger.error("missevan_subscription_backfill_failed", error, {
          platform: "missevan",
          dramaId,
          soundId: resolvedSoundId,
        });
      }
    }

    return normalized;
  }

  return null;
}

async function fetchRewardSummary(dramaId, options = {}) {
  const data = await fetchJsonWithRetry(
    `https://www.missevan.com/reward/user-reward-rank?period=3&drama_id=${dramaId}`,
    2,
    250,
    buildMissevanRequestOptions(options)
  );
  const rankList = data?.info?.list ?? data?.info?.data ?? data?.list;
  if (data?.success === false || !Array.isArray(rankList)) {
    throw new Error("Missevan reward ranking is unavailable");
  }
  const rewardCoinTotal = rankList.reduce((sum, item) => {
    return sum + Number(item?.coin ?? 0);
  }, 0);

  const summary = {
    success: true,
    drama_id: Number(dramaId),
    rewardCoinTotal,
    accessDenied: false,
    error: "",
  };

  return summary;
}

async function fetchRewardDetailMeta(dramaId, options = {}) {
  const data = await fetchJsonWithRetry(
    `https://www.missevan.com/reward/drama-reward-detail?drama_id=${dramaId}`,
    2,
    250,
    buildMissevanRequestOptions(options)
  );
  const rewardNum = normalizeMissevanNonnegativeNumber(data?.info?.reward_num ?? data?.info?.data?.reward_num);
  const summary = {
    success: true,
    drama_id: Number(dramaId),
    reward_num: rewardNum,
    accessDenied: false,
    error: "",
  };

  return summary;
}

function normalizeOptionalFiniteNumber(value) {
  if (value == null || value === "") {
    return null;
  }

  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : null;
}

function pickFirstDefined(...values) {
  for (const value of values) {
    if (value != null && value !== "") {
      return value;
    }
  }
  return null;
}

function hasManboVipFreeMarker(payload) {
  if (!payload || typeof payload !== "object") {
    return false;
  }

  if (Number(pickFirstDefined(payload.vipFree, payload.vip_free) ?? 0) === 1) {
    return true;
  }

  const drama = payload.drama;
  if (
    drama &&
    typeof drama === "object" &&
    Number(pickFirstDefined(drama.vipFree, drama.vip_free) ?? 0) === 1
  ) {
    return true;
  }

  const episodes = Array.isArray(payload.setRespList)
    ? payload.setRespList
    : Array.isArray(payload?.episodes?.episode)
      ? payload.episodes.episode
      : [];
  return episodes.some((episode) => {
    return Number(pickFirstDefined(episode?.vipFree, episode?.vip_free) ?? 0) === 1;
  });
}

function shouldFetchManboMemberSupplement(legacyPayload) {
  if (!legacyPayload || typeof legacyPayload !== "object") {
    return false;
  }

  const payType = Number(
    pickFirstDefined(legacyPayload.payType, legacyPayload.setPayType) ?? 0
  );
  const price = Number(legacyPayload.price ?? 0);
  const memberPrice = Number(
    pickFirstDefined(legacyPayload.memberPrice, legacyPayload.member_price) ?? 0
  );

  return (
    payType === 0
    && price === 0
    && memberPrice === 0
    && hasManboVipFreeMarker(legacyPayload)
  );
}

function mergeManboDramaMemberSupplement(legacyPayload, v530Payload) {
  if (!legacyPayload) {
    return v530Payload ?? null;
  }
  if (!v530Payload) {
    return legacyPayload;
  }

  return {
    ...legacyPayload,
    vipFree: pickFirstDefined(
      v530Payload.vipFree,
      v530Payload.vip_free,
      legacyPayload.vipFree,
      legacyPayload.vip_free
    ),
    memberListenCount: pickFirstDefined(
      v530Payload.memberListenCount,
      v530Payload.member_listen_count,
      legacyPayload.memberListenCount,
      legacyPayload.member_listen_count
    ),
    setRespList:
      Array.isArray(legacyPayload.setRespList) && legacyPayload.setRespList.length > 0
        ? legacyPayload.setRespList
        : v530Payload.setRespList,
  };
}

async function fetchManboLegacyDramaPayload(dramaId, options = {}) {
  const normalizedDramaId = String(dramaId ?? "").trim();
  if (!isNumericId(normalizedDramaId)) {
    return null;
  }

  const data = await fetchManboWebJsonWithFallback(
    `/dramaDetail?dramaId=${normalizedDramaId}`,
    (url) => fetchJsonWithRetry(url, 2, 250, { signal: options.signal }),
    { signal: options.signal }
  );

  if (Number(data?.code) !== 200 || !data?.data) {
    return null;
  }

  return data.data;
}

async function fetchManboV530DramaPayload(dramaId, options = {}) {
  const normalizedDramaId = String(dramaId ?? "").trim();
  if (!isNumericId(normalizedDramaId)) {
    return null;
  }

  try {
    const v530Data = await fetchJsonWithRetry(
      `${MANBO_API_V530_BASE}/detail?radioDramaId=${normalizedDramaId}`,
      2,
      250,
      { signal: options.signal }
    );
    if (Number(v530Data?.h?.code) === 200 && v530Data?.b) {
      return v530Data.b;
    }
  } catch (_v530Err) {
    return null;
  }

  return null;
}

async function fetchDanmakuSummary(
  soundId,
  dramaTitle,
  episodeTitle = "",
  rawSource = "",
  options = {}
) {
  const source = normalizeStatsTaskSource(rawSource);
  if (!options.operationTraceActive) {
    return runWithOperationTrace("danmaku_summary", {
      platform: "missevan",
      soundId: Number(soundId),
      dramaTitle,
      episodeTitle,
      ...(source ? { source } : {}),
    }, () => fetchDanmakuSummary(
      soundId,
      dramaTitle,
      episodeTitle,
      rawSource,
      { ...options, operationTraceActive: true }
    ));
  }
  if (!options.episodeCacheActive) {
    return missevanEpisodeCache.get(soundId, {
      signal: options.signal,
      load: (sharedSignal, onSummaryLog) => fetchDanmakuSummary(
        soundId, dramaTitle, episodeTitle, rawSource,
        { ...options, signal: sharedSignal, episodeCacheActive: true, onSummaryLog }
      ),
      log: (fields) => writeUsageLog({
        ...fields,
        platform: "missevan",
        action: "danmaku_summary",
        soundId: Number(soundId),
        dramaTitle,
        episodeTitle,
        ...(source ? { source } : {}),
      }),
    }).then((result) => ({
      ...result,
      drama_title: dramaTitle,
      episode_title: episodeTitle,
    }));
  }

  try {
    const text = await fetchTextWithRetry(
      `https://www.missevan.com/sound/getdm?soundid=${soundId}`,
      2,
      250,
      {
        missevan: true,
        beforeAttempt: () => waitForMissevanRequestSlot(options.signal),
        signal: options.signal,
      }
    );
    const lines = text.split("\n").filter((line) => line.includes('<d p='));
    const users = new Set();

    lines.forEach((line) => {
      const match = line.match(/<d p="([^"]+)"/);
      if (match) {
        const uid = match[1].split(",")[6];
        if (uid) {
          users.add(uid);
        }
      }
    });

    const cachedResult = {
      success: true,
      sound_id: Number(soundId),
      danmaku: lines.length,
      users: [...users],
      accessDenied: false,
      error: "",
    };

    options.onSummaryLog?.({
      platform: "missevan",
      action: "danmaku_summary",
      soundId: Number(soundId),
      dramaTitle,
      episodeTitle,
      success: true,
      danmaku: lines.length,
      userCount: users.size,
      accessDenied: false,
      cached: false,
      ...(source ? { source } : {}),
    });

    return {
      ...cachedResult,
      drama_title: dramaTitle,
      episode_title: episodeTitle,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const failureOutcome = classifyRequestFailureOutcome({
      error,
      externalSignal: options.signal,
    });
    if (options.signal?.aborted && failureOutcome === "cancelled") {
      options.onSummaryLog?.({
        platform: "missevan",
        action: "danmaku_summary",
        status: "cancelled",
        soundId: Number(soundId),
        dramaTitle,
        episodeTitle,
        success: false,
        cancelled: true,
        cached: false,
        ...(source ? { source } : {}),
      });
      return {
        success: false,
        cancelled: true,
        sound_id: Number(soundId),
        drama_title: dramaTitle,
        episode_title: episodeTitle,
        danmaku: 0,
        users: [],
        accessDenied: false,
        error: message,
      };
    }
    const accessDenied =
      isAccessDeniedError(error) ||
      String(message).startsWith("ACCESS_DENIED_COOLDOWN:");
    options.onSummaryLog?.({
      platform: "missevan",
      action: "danmaku_summary",
      status: failureOutcome,
      soundId: Number(soundId),
      dramaTitle,
      episodeTitle,
      success: false,
      danmaku: 0,
      userCount: 0,
      accessDenied,
      cached: false,
      ...(source ? { source } : {}),
      error: message,
    });

    return {
      success: false,
      sound_id: Number(soundId),
      drama_title: dramaTitle,
      episode_title: episodeTitle,
      danmaku: 0,
      users: [],
      accessDenied,
      error: message,
    };
  }
}

export function normalizeManboDramaInfo(raw) {
  if (!raw) {
    return null;
  }

  const dramaId = String(raw.radioDramaIdStr ?? raw.radioDramaId ?? "").trim();
  const sets = Array.isArray(raw.setRespList) ? raw.setRespList : [];
  const viewCount = Number(pickFirstDefined(raw.watchCount, raw.watch_count) ?? 0);
  const price = Number(raw.price ?? 0);
  const memberPrice = Number(
    pickFirstDefined(raw.memberPrice, raw.member_price) ?? 0
  );
  const subscriptionCount = Number(
    pickFirstDefined(raw.favoriteCount, raw.favorite_count) ?? 0
  );
  const diamondValue = Number(
    pickFirstDefined(raw.diamondValue, raw.diamond_value) ?? 0
  );
  const vipFree = Number(pickFirstDefined(raw.vipFree, raw.vip_free) ?? 0);
  const dramaMeta = {
    isPaidDrama:
      Number(raw.payType ?? raw.setPayType ?? 0) === 1 ||
      price > 0 ||
      memberPrice > 0,
    freeMainCount: extractManboFreeMainCount(raw.desc) ?? 0,
  };
  const normalizedEpisodes = sets
    .map((set) => ({
      sound_id: String(set.setIdStr ?? set.setId ?? "").trim(),
      name: set.setTitle || set.setName || `Episode ${set.setNo ?? ""}`,
      need_pay: inferManboEpisodeNeedPay(set, dramaMeta),
      pay_type: Number(set.payType ?? set.setPayType ?? 0),
      vip_free: Number(set.vipFree ?? 0),
      price: Number(set.price ?? 0),
      member_price: Number(set.memberPrice ?? 0),
      set_no: Number(set.setNo ?? 0),
      play_count: Number(pickFirstDefined(set.watchCount, set.watch_count) ?? 0),
      comment_count: Number(
        pickFirstDefined(set.commentCount, set.comment_count) ?? 0
      ),
      type: Number(set.type ?? 0),
      is_buy: Number(set.isBuy ?? raw.isBuy ?? 0),
      platform: "manbo",
    }))
    .filter((episode) => isNumericId(episode.sound_id))
    .sort((a, b) => a.set_no - b.set_no);
  const isMember = isManboMemberDramaInfo({
    drama: {
      pay_type: Number(raw.payType ?? raw.setPayType ?? 0),
      price,
      member_price: memberPrice,
      vip_free: vipFree,
    },
    episodes: {
      episode: normalizedEpisodes,
    },
  });

  return {
    drama: {
      id: dramaId,
      name: raw.title || "",
      cover: raw.coverPic || raw.largePic || raw.sharePicUrl || "",
      price,
      view_count: viewCount,
      subscription_num: subscriptionCount,
      pay_count: normalizeOptionalFiniteNumber(raw.payCount),
      diamond_value: diamondValue,
      updated_at: normalizeTextValue(
        pickFirstDefined(raw.updated_at, raw.updatedAt, raw.updateTime, raw.update_time)
      ),
      pay_type: Number(raw.payType ?? raw.setPayType ?? 0),
      member_price: memberPrice,
      vip_free: vipFree,
      is_member: isMember,
      author: normalizeTextValue(
        raw.author ??
          raw.authorName ??
          raw.originalAuthor ??
          raw.originalAuthorName
      ),
      main_cvs: splitManboApiCvNames(raw.cvNameStr),
      catalogName: normalizeTextValue(
        raw.catalogName ?? raw.radioDramaCategoryResp?.name
      ),
      genre: normalizeTextValue(raw.genre),
      seriesTitle: normalizeTextValue(raw.seriesTitle),
      member_listen_count: normalizeOptionalFiniteNumber(
        pickFirstDefined(raw.memberListenCount, raw.member_listen_count)
      ),
      free_main_count: dramaMeta.freeMainCount,
      platform: "manbo",
      source_type: "drama",
    },
    episodes: {
      episode: normalizedEpisodes,
    },
    platform: "manbo",
    dm_count: Number(raw.dmCount ?? 0),
  };
}

function normalizeManboCardFromDramaInfo(info) {
  const drama = info?.drama;
  if (!isNumericId(drama?.id)) {
    return null;
  }
  const revenueType = getManboRevenueType(info, isManboMemberDramaInfo);

  const card = {
    id: drama.id,
    name: drama.name,
    cover: drama.cover,
    view_count: Number(drama.view_count ?? 0),
    playCountWan: formatPlayCountWan(drama.view_count),
    price: Number(drama.price ?? 0),
    sound_id: info?.episodes?.episode?.[0]?.sound_id || null,
    subscription_num: Number(drama.subscription_num ?? 0),
    pay_count: normalizeOptionalFiniteNumber(drama.pay_count),
    diamond_value: Number(drama.diamond_value ?? 0),
    is_member: Boolean(drama.is_member),
    member_listen_count: normalizeOptionalFiniteNumber(drama.member_listen_count),
    revenue_type: revenueType,
    checked: true,
    platform: "manbo",
    metrics_status: "pending",
    author: normalizeTextValue(drama.author),
  };
  return {
    ...card,
    payment_label: getManboPaymentLabel(card),
    content_type_label: getManboContentTypeLabel(drama),
  };
}

function resolveMissevanMemberPrice(priceValue, vipDiscountPriceValue) {
  const price = Number(priceValue ?? 0);
  const vipDiscountPrice = Number(vipDiscountPriceValue);
  if (Number.isFinite(vipDiscountPrice) && vipDiscountPrice > 0) {
    return vipDiscountPrice;
  }
  if (Number.isFinite(price) && price > 0) {
    return price;
  }
  return 0;
}

function isManboMemberDramaInfo(info) {
  const drama = info?.drama || {};
  return (
    Number(drama.pay_type ?? 0) === 0 &&
    Number(drama.price ?? 0) === 0 &&
    Number(drama.member_price ?? 0) === 0 &&
    hasManboVipFreeMarker(info)
  );
}

export function buildManboWebApiUrls(path) {
  const normalizedPath = `/${String(path ?? "").replace(/^\/+/, "")}`;
  return [MANBO_API_BASE, MANBO_API_FALLBACK_BASE].map(
    (baseUrl) => `${baseUrl}${normalizedPath}`
  );
}

function isAvailableManboWebPayload(data) {
  return Number(data?.code) === 200 && Boolean(data?.data);
}

function buildManboFailureSample({
  error,
  upstreamHost,
  upstreamRoute,
  responseStatus = "",
  upstreamCode = "",
  failureKind = "",
} = {}) {
  const failureFields = buildRequestFailureLogFields({
    error,
    responseStatus: responseStatus || error?.status || "",
    failureKind,
    upstreamCode,
  });
  return {
    upstreamHost: String(upstreamHost || "").slice(0, 120),
    ...(upstreamRoute ? { upstreamRoute } : {}),
    ...failureFields,
  };
}

function collectManboFailureSummary(errors = []) {
  const samples = [];
  for (const error of Array.isArray(errors) ? errors : [errors]) {
    if (Array.isArray(error?.failureSamples)) {
      samples.push(...error.failureSamples);
    } else if (error?.failureKind) {
      samples.push(error);
    } else if (error) {
      samples.push({
        upstreamHost: String(error?.upstreamHost || "").slice(0, 120),
        ...(error?.upstreamRoute ? { upstreamRoute: error.upstreamRoute } : {}),
        ...buildRequestFailureLogFields({
          error,
          responseStatus: error?.status || "",
          failureKind: error?.manboFailureKind || error?.failureKind || "",
          upstreamCode: error?.upstreamCode || error?.manboCode || "",
        }),
      });
    }
  }
  const normalizedSamples = samples
    .filter((sample) => sample && typeof sample === "object")
    .map((sample) => ({
      ...(sample.upstreamHost ? { upstreamHost: String(sample.upstreamHost).slice(0, 120) } : {}),
      ...(sample.upstreamRoute ? { upstreamRoute: String(sample.upstreamRoute).slice(0, 40) } : {}),
      ...(sample.failureKind ? { failureKind: String(sample.failureKind).slice(0, 40) } : {}),
      ...(sample.errorName ? { errorName: String(sample.errorName).slice(0, 80) } : {}),
      ...(sample.errorCode ? { errorCode: String(sample.errorCode).slice(0, 80) } : {}),
      ...(sample.errorMessage
        ? {
            errorMessage: String(sample.errorMessage)
              .replace(/https?:\/\/[^\s]+/gi, "[upstream-url]")
              .slice(0, 200),
          }
        : {}),
      ...(Number.isFinite(Number(sample.httpStatus))
        ? { httpStatus: Number(sample.httpStatus) }
        : {}),
      ...(sample.upstreamCode ? { upstreamCode: String(sample.upstreamCode).slice(0, 80) } : {}),
    }));
  return {
    failureKinds: [...new Set(normalizedSamples.map((sample) => sample.failureKind).filter(Boolean))],
    failedHosts: [...new Set(normalizedSamples.map((sample) => sample.upstreamHost).filter(Boolean))],
    failureSamples: selectFailureSamples(normalizedSamples, 3),
  };
}

class ManboApiUnavailableError extends Error {
  constructor(hostFailures = [], { failureKind = "", failureSamples = [] } = {}) {
    super(`Manbo API unavailable after ${hostFailures.length} upstream attempt(s)`);
    this.name = "ManboApiUnavailableError";
    this.code = "MANBO_API_UNAVAILABLE";
    this.hostFailures = hostFailures.slice(0, 2);
    const summary = collectManboFailureSummary([...hostFailures, ...failureSamples]);
    this.failureKinds = summary.failureKinds;
    this.failedHosts = summary.failedHosts;
    this.failureSamples = summary.failureSamples;
    this.manboFailureKind = summary.failureKinds[0] || failureKind || "network";
  }
}

export async function fetchManboWebJsonWithFallback(path, requestJson, options = {}) {
  const hostFailures = [];
  const parentSignal = options?.signal;

  if (parentSignal?.aborted) {
    const failureKind = parentSignal.reason?.name === "AbortError" ? "cancelled" : "timeout";
    const abortError = parentSignal.reason || new Error("Manbo request was aborted before it started");
    throw new ManboApiUnavailableError([], {
      failureKind,
      failureSamples: [buildManboFailureSample({
        error: abortError,
        failureKind,
      })],
    });
  }

  for (const url of buildManboWebApiUrls(path)) {
    if (parentSignal?.aborted) {
      break;
    }
    const upstreamHost = getRequestLogHost(url);
    const upstreamRoute = getManboUpstreamRoute(url);
    const startedAt = Date.now();
    try {
      const data = await requestJson(url, { signal: parentSignal });
      if (isAvailableManboWebPayload(data)) {
        return data;
      }
      const payloadError = new Error("Manbo API returned an invalid payload");
      payloadError.name = "ManboInvalidPayloadError";
      payloadError.code = "MANBO_INVALID_PAYLOAD";
      payloadError.manboFailureKind = "invalid_payload";
      payloadError.manboCode = data?.code ?? "";
      payloadError.upstreamHost = upstreamHost;
      payloadError.upstreamRoute = upstreamRoute;
      const sample = buildManboFailureSample({
        error: payloadError,
        upstreamHost,
        upstreamRoute,
        upstreamCode: data?.code ?? "",
        failureKind: "invalid_payload",
      });
      recordGenericRequestAttempt(url, {
        attempt: 0,
        status: "invalid_payload",
        durationMs: Date.now() - startedAt,
        success: false,
        failureKind: "invalid_payload",
        error: payloadError,
        upstreamCode: data?.code ?? "",
      });
      hostFailures.push({
        upstreamHost,
        upstreamRoute,
        ...sample,
      });
      if (parentSignal?.aborted) {
        break;
      }
    } catch (error) {
      const parentAbortFailureKind = parentSignal?.aborted
        ? (parentSignal.reason?.name === "AbortError" ? "cancelled" : "timeout")
        : "";
      const failureKind = parentAbortFailureKind || classifyRequestFailureKind({
        error,
        responseStatus: error?.status || "",
        failureKind: error?.manboFailureKind || error?.failureKind || "",
      });
      const sample = buildManboFailureSample({
        error,
        upstreamHost,
        upstreamRoute,
        responseStatus: error?.status || "",
        upstreamCode: error?.upstreamCode || error?.manboCode || "",
        failureKind,
      });
      hostFailures.push({
        upstreamHost,
        upstreamRoute,
        ...sample,
      });
      if (parentSignal?.aborted) {
        break;
      }
    }
  }

  throw new ManboApiUnavailableError(hostFailures);
}

async function fetchManboDramaDetail(dramaId, options = {}) {
  const normalizedDramaId = String(dramaId ?? "").trim();
  const payload = await fetchManboDramaPayload(normalizedDramaId, options);
  if (!payload) {
    return null;
  }

  const normalized = normalizeManboDramaInfo(payload);

  return normalized;
}

async function fetchManboDramaPayload(dramaId, options = {}) {
  const normalizedDramaId = String(dramaId ?? "").trim();
  if (!isNumericId(normalizedDramaId)) {
    return null;
  }

  let legacyPayload = null;
  try {
    legacyPayload = await fetchManboLegacyDramaPayload(normalizedDramaId, options);
  } catch (legacyErr) {
    const v530Fallback = await fetchManboV530DramaPayload(normalizedDramaId, options);
    if (v530Fallback) {
      return v530Fallback;
    }
    throw legacyErr;
  }

  if (!legacyPayload) {
    return await fetchManboV530DramaPayload(normalizedDramaId, options);
  }

  if (!shouldFetchManboMemberSupplement(legacyPayload)) {
    return legacyPayload;
  }

  const v530Payload = await fetchManboV530DramaPayload(normalizedDramaId, options);
  return mergeManboDramaMemberSupplement(legacyPayload, v530Payload);
}

async function fetchManboSetDetail(setId, options = {}) {
  const normalizedSetId = String(setId ?? "").trim();
  if (!isNumericId(normalizedSetId)) {
    return null;
  }

  const data = await fetchManboWebJsonWithFallback(
    `/dramaSetDetail?dramaSetId=${normalizedSetId}`,
    (url) => fetchJsonWithRetry(url, 2, 250, { signal: options.signal }),
    { signal: options.signal }
  );
  if (Number(data?.code) !== 200 || !data?.data) {
    return null;
  }

  return data.data;
}

async function fetchManboV530SetDetail(setId, options = {}) {
  const normalizedSetId = String(setId ?? "").trim();
  if (!isNumericId(normalizedSetId)) {
    return null;
  }

  try {
    const v530Data = await fetchJsonWithRetry(
      `${MANBO_API_V530_BASE}/set/detail/new?radioDramaSetId=${normalizedSetId}`,
      2,
      250,
      { signal: options.signal }
    );
    if (Number(v530Data?.h?.code) === 200 && v530Data?.b) {
      return v530Data.b;
    }
  } catch (_v530Err) {
    return null;
  }

  return null;
}

async function fetchManboStatsSetDetail(setId, options = {}) {
  const v530Detail = await fetchManboV530SetDetail(setId, options);
  if (v530Detail) {
    return v530Detail;
  }
  return fetchManboSetDetail(setId, options);
}

async function resolveManboDramaIdFromSetId(setId) {
  const setDetail = await fetchManboSetDetail(setId);
  const dramaId = String(
    setDetail?.radioDramaResp?.radioDramaIdStr ??
      setDetail?.radioDramaResp?.radioDramaId ??
      setDetail?.radioDramaId ??
      ""
  ).trim();

  if (!isNumericId(dramaId)) {
    return null;
  }

  const dramaInfo = await fetchManboDramaDetail(dramaId);
  return {
    dramaId,
    setId: String(setId),
    setDetail,
    dramaInfo,
  };
}

function isLikelyManboUrl(raw) {
  try {
    const url = new URL(raw);
    return (
      /(^|\.)kilamanbo\.(com|world)$/i.test(url.hostname) ||
      /(^|\.)kilaaudio\.com$/i.test(url.hostname)
    );
  } catch (error) {
    return false;
  }
}

function isLikelyManboShareUrl(raw) {
  try {
    const url = new URL(raw);
    return (
      (
        /(^|\.)hongdoulive\.com$/i.test(url.hostname) ||
        /(^|\.)kilamanbo\.(com|world)$/i.test(url.hostname) ||
        /(^|\.)kilaaudio\.com$/i.test(url.hostname)
      ) &&
      url.searchParams.has("_specific_parameter")
    );
  } catch (error) {
    return false;
  }
}

function parseManboUrl(raw) {
  try {
    const url = new URL(raw);

    if (
      !/(^|\.)kilamanbo\.(com|world)$/i.test(url.hostname) &&
      !/(^|\.)kilaaudio\.com$/i.test(url.hostname)
    ) {
      return null;
    }

    if (url.pathname.includes("/dramaDetail")) {
      const dramaId = String(url.searchParams.get("dramaId") ?? "").trim();
      if (isNumericId(dramaId)) {
        return {
          inputType: "drama_url",
          resolvedType: "drama",
          dramaId,
          sourceUrl: raw,
        };
      }
    }

    if (url.pathname.includes("/dramaSetDetail")) {
      const setId = String(url.searchParams.get("dramaSetId") ?? "").trim();
      if (isNumericId(setId)) {
        return {
          inputType: "set_url",
          resolvedType: "set",
          setId,
          sourceUrl: raw,
        };
      }
    }

    if (url.pathname.includes("/manbo/pc/detail")) {
      const dramaId = String(url.searchParams.get("id") ?? "").trim();
      if (isNumericId(dramaId)) {
        return {
          inputType: "drama_url",
          resolvedType: "drama",
          dramaId,
          sourceUrl: raw,
        };
      }
    }
  } catch (error) {
    return null;
  }

  return null;
}

function parseResolvedSharePayload(payload, raw) {
  const data = payload && typeof payload === "object" ? payload : null;
  if (!data) {
    return null;
  }

  let pathname = "";
  try {
    pathname = new URL(String(raw || "").trim()).pathname;
  } catch (error) {
    pathname = "";
  }

  const radioDramaId = String(data.radioDramaId ?? "").trim();
  if (isNumericId(radioDramaId)) {
    const setId = String(
      data.id ?? data.radioDramaSetId ?? data.dramaSetId ?? data.setId ?? ""
    ).trim();

    return {
      inputType: "share_url",
      resolvedType: "set",
      dramaId: radioDramaId,
      setId: isNumericId(setId) ? setId : "",
      sourceUrl: raw,
      payload: data,
    };
  }

  const collectId = String(data.collectId ?? "").trim();
  const directDramaId = String(data.id ?? "").trim();
  if (isNumericId(directDramaId) && isNumericId(collectId)) {
    return {
      inputType: "share_url",
      resolvedType: "drama",
      dramaId: directDramaId,
      setId: collectId,
      sourceUrl: raw,
      payload: data,
    };
  }

  const explicitDramaId = String(
    data.radioDramaIdStr ?? data.radioDramaId ?? data.dramaId ?? ""
  ).trim();
  if (isNumericId(explicitDramaId)) {
    return {
      inputType: "share_url",
      resolvedType: "drama",
      dramaId: explicitDramaId,
      setId: isNumericId(collectId) ? collectId : "",
      sourceUrl: raw,
      payload: data,
    };
  }

  const explicitSetId = String(
    data.radioDramaSetId ??
      data.dramaSetId ??
      data.setId ??
      data.dramaSetIdStr ??
      ""
  ).trim();
  if (isNumericId(explicitSetId)) {
    return {
      inputType: "share_url",
      resolvedType: "set",
      setId: explicitSetId,
      sourceUrl: raw,
      payload: data,
    };
  }

  const genericId = String(data.id ?? "").trim();
  const bizType = Number(data.bizType ?? 0);
  if (isNumericId(genericId) && /\/Activecard\/radioplay$/i.test(pathname)) {
    return {
      inputType: "share_url",
      resolvedType: "drama",
      dramaId: genericId,
      setId: isNumericId(collectId) ? collectId : "",
      sourceUrl: raw,
      payload: data,
    };
  }

  if (isNumericId(genericId)) {
    if (bizType === 105) {
      return {
        inputType: "share_url",
        resolvedType: "drama",
        dramaId: genericId,
        sourceUrl: raw,
        payload: data,
      };
    }

    if (bizType === 108 || bizType === 109) {
      return {
        inputType: "share_url",
        resolvedType: "set",
        setId: genericId,
        sourceUrl: raw,
        payload: data,
      };
    }

    return {
      inputType: "share_url",
      resolvedType: "unknown",
      id: genericId,
      sourceUrl: raw,
      payload: data,
    };
  }

  return null;
}

async function resolveManboItem(item) {
  const raw = String(item?.raw ?? "").trim();
  if (!raw) {
    return null;
  }

  const fromUrl = parseManboUrl(raw);
  if (fromUrl) {
    if (fromUrl.resolvedType === "drama") {
      return fromUrl;
    }

    const setResolution = await resolveManboDramaIdFromSetId(fromUrl.setId);
    if (setResolution?.dramaId) {
      return {
        ...fromUrl,
        dramaId: setResolution.dramaId,
      };
    }
  }

  if (isLikelyManboShareUrl(raw)) {
    const directShareData =
      item.resolvedShareData && typeof item.resolvedShareData === "object"
        ? item.resolvedShareData
        : null;
    const directShareDramaId = String(
      directShareData?.radioDramaId ??
        directShareData?.radioDramaIdStr ??
        directShareData?.dramaId ??
        ""
    ).trim();
    const directShareSetId = String(
      directShareData?.id ??
        directShareData?.radioDramaSetId ??
        directShareData?.dramaSetId ??
        directShareData?.setId ??
        ""
    ).trim();

    if (isNumericId(directShareDramaId)) {
      return {
        inputType: "share_url",
        resolvedType: "drama",
        dramaId: directShareDramaId,
        setId: isNumericId(directShareSetId) ? directShareSetId : "",
        sourceUrl: raw,
        payload: directShareData,
      };
    }

    const shareResult = parseResolvedSharePayload(item.resolvedShareData, raw);
    if (shareResult) {
      if (shareResult.resolvedType === "drama") {
        return shareResult;
      }

      if (shareResult.resolvedType === "set") {
        if (shareResult.dramaId && isNumericId(shareResult.dramaId)) {
          return {
            ...shareResult,
            resolvedType: "drama",
            dramaId: String(shareResult.dramaId),
          };
        }

        const setResolution = await resolveManboDramaIdFromSetId(shareResult.setId);
        if (setResolution?.dramaId) {
          return {
            ...shareResult,
            dramaId: setResolution.dramaId,
          };
        }
      }

      if (shareResult.resolvedType === "unknown") {
        const setResolution = await resolveManboDramaIdFromSetId(shareResult.id);
        if (setResolution?.dramaId) {
          return {
            ...shareResult,
            resolvedType: "set",
            setId: Number(shareResult.id),
            dramaId: setResolution.dramaId,
          };
        }

        const dramaInfo = await fetchManboDramaDetail(shareResult.id);
        if (dramaInfo?.drama?.id) {
          return {
            ...shareResult,
            resolvedType: "drama",
            dramaId: dramaInfo.drama.id,
          };
        }
      }
    }

    return null;
  }

  if (isNumericId(raw)) {
    const numericId = raw;
    const dramaInfo = await fetchManboDramaDetail(numericId);
    if (dramaInfo?.drama?.id) {
      return {
        inputType: "drama_id",
        resolvedType: "drama",
        dramaId: dramaInfo.drama.id,
        sourceUrl: raw,
      };
    }

    const setResolution = await resolveManboDramaIdFromSetId(numericId);
    if (setResolution?.dramaId) {
      return {
        inputType: "set_id",
        resolvedType: "set",
        setId: numericId,
        dramaId: setResolution.dramaId,
        sourceUrl: raw,
      };
    }
  }

  if (isLikelyManboUrl(raw)) {
    return null;
  }

  return null;
}

async function fetchManboSetSummary(setId) {
  const detail = await fetchManboStatsSetDetail(setId);
  const watchCount = Number(detail?.watchCount ?? 0);

  return {
    sound_id: String(setId),
    success: Boolean(detail),
    view_count: watchCount,
    viewCountWan: formatPlayCountWan(watchCount),
    playCountFailed: !detail,
    accessDenied: false,
    error: detail ? "" : "Set not found",
  };
}

async function fetchManboDanmakuSummary(
  setId,
  dramaTitle,
  episodeTitle = "",
  rawSource = "",
  options = {}
) {
  const source = normalizeStatsTaskSource(rawSource);
  const resolvedEpisodeTitle = String(episodeTitle ?? "").trim();
  if (!options.operationTraceActive) {
    return runWithOperationTrace("danmaku_summary", {
      platform: "manbo",
      soundId: String(setId),
      dramaTitle,
      episodeTitle: resolvedEpisodeTitle,
      ...(source ? { source } : {}),
    }, () => fetchManboDanmakuSummary(
      setId,
      dramaTitle,
      episodeTitle,
      rawSource,
      { ...options, operationTraceActive: true }
    ));
  }
  if (!options.episodeCacheActive) {
    return manboEpisodeCache.get(setId, {
      signal: options.signal,
      load: (sharedSignal, onSummaryLog) => fetchManboDanmakuSummary(
        setId, dramaTitle, episodeTitle, rawSource,
        { ...options, signal: sharedSignal, episodeCacheActive: true, onSummaryLog }
      ),
      log: (fields) => writeUsageLog({
        ...fields,
        platform: "manbo",
        action: "danmaku_summary",
        soundId: String(setId),
        dramaTitle,
        episodeTitle: resolvedEpisodeTitle,
        ...(source ? { source } : {}),
      }),
    }).then((result) => ({
      ...result,
      drama_title: dramaTitle,
      episode_title: resolvedEpisodeTitle,
    }));
  }

  const sharedSignal = options.signal;

  const startedAt = Date.now();
  let rescueAttempted = false;
  let rescuedPageCount = 0;
  let totalPages = 0;

  try {
    const pageSize = 200;
    const users = new Set();
    const fetchPage = (pageNo, phase) => {
      const rescue = phase === "rescue";
      return manboDanmakuPageGate.run(
        sharedSignal,
        () => fetchManboWebJsonWithFallback(
          `/getDanmaKuPgList?pageSize=${pageSize}&dramaSetId=${setId}&pageNo=${pageNo}`,
          (url) => fetchJsonWithRetry(
            url,
            rescue ? MANBO_DANMAKU_RESCUE_RETRIES : 2,
            rescue ? MANBO_DANMAKU_RESCUE_DELAY_MS : 250,
            {
              timeoutMs: rescue ? MANBO_DANMAKU_RESCUE_TIMEOUT_MS : MANBO_FETCH_TIMEOUT_MS,
              signal: sharedSignal,
            }
          ),
          { signal: sharedSignal }
        )
      );
    };
    let firstPageData = null;
    const firstPageFetch = await fetchRequiredManboDanmakuPages({
      fetchPage,
      onPage(_pageNo, data) {
        firstPageData = data;
      },
      pageNumbers: [1],
      primaryConcurrency: 1,
      rescueConcurrency: 1,
      signal: sharedSignal,
    });
    rescueAttempted ||= firstPageFetch.rescueAttempted;
    rescuedPageCount += firstPageFetch.rescuedPageCount;
    const firstPayload = firstPageData?.data || {};
    const firstList = Array.isArray(firstPayload.list) ? firstPayload.list : [];
    const totalDanmaku = Math.max(
      0,
      Number(firstPayload.count ?? firstList.length ?? 0)
    );
    totalPages =
      totalDanmaku > 0 ? Math.ceil(totalDanmaku / pageSize) : 1;

    firstList.forEach((item) => {
      if (item?.eid) {
        users.add(String(item.eid));
      }
    });

    const remainingPages = Array.from(
      { length: Math.max(0, totalPages - 1) },
      (_, index) => index + 2
    );

    const remainingPageFetch = await fetchRequiredManboDanmakuPages({
      fetchPage,
      pageNumbers: remainingPages,
      primaryConcurrency: MANBO_DANMAKU_PAGE_CONCURRENCY,
      rescueConcurrency: MANBO_DANMAKU_RESCUE_CONCURRENCY,
      signal: sharedSignal,
      onPage(_pageNo, data) {
        const payload = data?.data || {};
        const list = Array.isArray(payload.list) ? payload.list : [];
        list.forEach((item) => {
          if (item?.eid) {
            users.add(String(item.eid));
          }
        });
      },
    });
    rescueAttempted ||= remainingPageFetch.rescueAttempted;
    rescuedPageCount += remainingPageFetch.rescuedPageCount;

    const summary = {
      success: true,
      sound_id: String(setId),
      danmaku: totalDanmaku,
      users: [...users],
      accessDenied: false,
      error: "",
    };

    options.onSummaryLog?.({
      platform: "manbo",
      action: "danmaku_summary",
      soundId: String(setId),
      dramaTitle,
      episodeTitle: resolvedEpisodeTitle,
      success: true,
      danmaku: totalDanmaku,
      userCount: users.size,
      accessDenied: false,
      cached: false,
      ...(source ? { source } : {}),
      pageConcurrency: MANBO_DANMAKU_PAGE_CONCURRENCY,
      globalPageConcurrency: MANBO_DANMAKU_GLOBAL_CONCURRENCY,
      rescueAttempted,
      rescuedPageCount,
      failedPageCount: 0,
      totalPages,
      durationMs: Date.now() - startedAt,
    });

    return {
      ...summary,
      drama_title: dramaTitle,
      episode_title: resolvedEpisodeTitle,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const failureOutcome = error?.outcome || classifyRequestFailureOutcome({
      error,
      externalSignal: sharedSignal,
    });
    const failedPages = Array.isArray(error?.failedPages)
      ? error.failedPages.slice(0, MANBO_DANMAKU_FAILED_PAGE_LOG_LIMIT)
      : [];
    rescueAttempted ||= Boolean(error?.rescueAttempted);
    rescuedPageCount += Math.max(0, Number(error?.rescuedPageCount) || 0);
    const failedPageCount = Math.max(
      failedPages.length,
      Number(error?.failedPageCount) || 0
    );
    const failureKinds = Array.isArray(error?.failureKinds)
      ? error.failureKinds.slice(0, 10)
      : [];
    const failedHosts = Array.isArray(error?.failedHosts)
      ? error.failedHosts.slice(0, 10)
      : [];
    const failureSamples = Array.isArray(error?.failureSamples)
      ? error.failureSamples.slice(0, 3)
      : [];
    if (sharedSignal.aborted && failureOutcome === "cancelled") {
      options.onSummaryLog?.({
        platform: "manbo",
        action: "danmaku_summary",
        status: "cancelled",
        soundId: String(setId),
        dramaTitle,
        episodeTitle: resolvedEpisodeTitle,
        success: false,
        cancelled: true,
        cached: false,
        ...(source ? { source } : {}),
        pageConcurrency: MANBO_DANMAKU_PAGE_CONCURRENCY,
        globalPageConcurrency: MANBO_DANMAKU_GLOBAL_CONCURRENCY,
        rescueAttempted,
        rescuedPageCount,
        failedPageCount,
        ...(failedPages.length > 0 ? { failedPages } : {}),
        ...(totalPages > 0 ? { totalPages } : {}),
        ...(failureKinds.length > 0 ? { failureKinds } : {}),
        ...(failedHosts.length > 0 ? { failedHosts } : {}),
        ...(failureSamples.length > 0 ? { failureSamples } : {}),
        durationMs: Date.now() - startedAt,
      });
      return {
        success: false,
        cancelled: true,
        sound_id: String(setId),
        drama_title: dramaTitle,
        episode_title: resolvedEpisodeTitle,
        danmaku: 0,
        users: [],
        accessDenied: false,
        error: message,
      };
    }
    const accessDenied =
      isAccessDeniedError(error) ||
      String(message).startsWith("ACCESS_DENIED_COOLDOWN:");
    options.onSummaryLog?.({
      platform: "manbo",
      action: "danmaku_summary",
      status: failureOutcome,
      soundId: String(setId),
      dramaTitle,
      episodeTitle: resolvedEpisodeTitle,
      success: false,
      danmaku: 0,
      userCount: 0,
      accessDenied,
      cached: false,
      ...(source ? { source } : {}),
      error: message,
      pageConcurrency: MANBO_DANMAKU_PAGE_CONCURRENCY,
      globalPageConcurrency: MANBO_DANMAKU_GLOBAL_CONCURRENCY,
      rescueAttempted,
      rescuedPageCount,
      failedPageCount,
      ...(failedPages.length > 0 ? { failedPages } : {}),
      ...(totalPages > 0 ? { totalPages } : {}),
      ...(failureKinds.length > 0 ? { failureKinds } : {}),
      ...(failedHosts.length > 0 ? { failedHosts } : {}),
      ...(failureSamples.length > 0 ? { failureSamples } : {}),
      durationMs: Date.now() - startedAt,
    });

    return {
      success: false,
      sound_id: String(setId),
      drama_title: dramaTitle,
      episode_title: resolvedEpisodeTitle,
      danmaku: 0,
      users: [],
      accessDenied,
      error: message,
    };
  }
}

async function runWithConcurrency(items, limit, worker) {
  const queue = Array.isArray(items) ? items : [];
  const concurrency = Math.max(1, Number(limit) || 1);
  let nextIndex = 0;

  const runners = Array.from(
    { length: Math.min(concurrency, queue.length) },
    async () => {
      while (nextIndex < queue.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        await worker(queue[currentIndex], currentIndex);
      }
    }
  );

  await Promise.all(runners);
}

function buildIdDramaMap(episodes) {
  const dramaMap = new Map();
  episodes.forEach((episode) => {
    const dramaId = String(episode?.drama_id ?? "").trim();
    const title = String(episode?.drama_title ?? "").trim() || "Unknown";
    const key = dramaId || title;
    if (!dramaMap.has(key)) {
      dramaMap.set(key, {
        dramaId,
        title,
        selectedEpisodeCount: 0,
        danmaku: 0,
        userSet: new Set(),
      });
    }
    dramaMap.get(key).selectedEpisodeCount += 1;
  });
  return dramaMap;
}

async function isLikelyManboDanmakuOverflow(setId, danmakuCount) {
  const normalizedSetId = String(setId ?? "").trim();
  if (!normalizedSetId) {
    return {
      overflow: false,
      totalDanmaku: null,
    };
  }

  try {
    const setDetail = await fetchManboStatsSetDetail(normalizedSetId);
    const apiCommentCount = Number(setDetail?.commentCount ?? 0);
    const totalDanmaku =
      Number.isFinite(apiCommentCount) && apiCommentCount > 0
        ? apiCommentCount
        : null;
    return {
      overflow:
        totalDanmaku != null
        && Number(danmakuCount ?? 0) <= totalDanmaku * 0.9,
      totalDanmaku,
    };
  } catch (_detailErr) {
    return {
      overflow: false,
      totalDanmaku: null,
    };
  }
}

function buildPlayCountDramaMap(episodes) {
  const dramaMap = new Map();
  episodes.forEach((episode) => {
    const title = String(episode?.drama_title ?? "").trim() || "Unknown";
    if (!dramaMap.has(title)) {
      dramaMap.set(title, {
        title,
        selectedEpisodeCount: 0,
        playCountTotal: 0,
        playCountFailed: false,
      });
    }
    dramaMap.get(title).selectedEpisodeCount += 1;
  });
  return dramaMap;
}

function normalizePlayCountEpisode(episode = {}, fallback = {}) {
  const dramaId = String(episode?.drama_id ?? fallback.drama_id ?? "").trim();
  const soundId = String(episode?.sound_id ?? "").trim();
  const dramaTitle = String(episode?.drama_title ?? fallback.drama_title ?? "").trim();
  const episodeTitle = String(episode?.episode_title ?? episode?.name ?? "").trim();
  return {
    drama_id: dramaId,
    sound_id: soundId,
    drama_title: dramaTitle,
    episode_title: episodeTitle,
    duration: Number(episode?.duration ?? 0),
    selected: Boolean(episode?.selected),
  };
}

function getPlayCountEpisodeDramaKey(episode = {}) {
  const dramaId = String(episode?.drama_id ?? "").trim();
  if (dramaId) {
    return `id:${dramaId}`;
  }
  return `title:${String(episode?.drama_title ?? "Unknown").trim() || "Unknown"}`;
}

function normalizePlayCountTotal(value) {
  if (value == null || String(value).trim() === "") {
    return null;
  }
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized >= 0 ? normalized : null;
}

export function normalizePlayCountDramas(rawDramas = []) {
  return (Array.isArray(rawDramas) ? rawDramas : [])
    .map((drama) => {
      const dramaId = String(drama?.drama_id ?? drama?.dramaId ?? "").trim();
      const dramaTitle = String(drama?.drama_title ?? drama?.title ?? "").trim() || "Unknown";
      const episodes = (Array.isArray(drama?.episodes) ? drama.episodes : [])
        .map((episode) => normalizePlayCountEpisode(episode, {
          drama_id: dramaId,
          drama_title: dramaTitle,
        }))
        .filter((episode) => episode.sound_id);

      if (!episodes.length) {
        return null;
      }

      const rawTotalEpisodeCount = Number(drama?.total_episode_count ?? drama?.totalEpisodeCount);
      const totalEpisodeCount = Number.isFinite(rawTotalEpisodeCount) && rawTotalEpisodeCount > 0
        ? Math.max(episodes.length, Math.trunc(rawTotalEpisodeCount))
        : episodes.length;

      return {
        drama_id: dramaId,
        drama_title: dramaTitle,
        total_view_count: normalizePlayCountTotal(drama?.total_view_count ?? drama?.totalViewCount),
        total_episode_count: totalEpisodeCount,
        episodes,
      };
    })
    .filter(Boolean);
}

function buildFallbackPlayCountWorkPlan(selectedEpisodes = []) {
  const dramaMap = new Map();
  selectedEpisodes.forEach((episode) => {
    const normalizedEpisode = normalizePlayCountEpisode(episode);
    if (!normalizedEpisode.sound_id) {
      return;
    }
    const key = getPlayCountEpisodeDramaKey(normalizedEpisode);
    if (!dramaMap.has(key)) {
      dramaMap.set(key, {
        dramaId: normalizedEpisode.drama_id,
        title: normalizedEpisode.drama_title || "Unknown",
        totalEpisodeCount: 0,
        selectedEpisodeCount: 0,
        requestEpisodeCount: 0,
        calculationMode: "selected_sum",
        totalViewCount: null,
        requestEpisodes: [],
        playCountTotal: 0,
        playCountFailed: false,
      });
    }
    const drama = dramaMap.get(key);
    drama.selectedEpisodeCount += 1;
    drama.totalEpisodeCount = Math.max(drama.totalEpisodeCount, drama.selectedEpisodeCount);
    drama.requestEpisodes.push(normalizedEpisode);
    drama.requestEpisodeCount = drama.requestEpisodes.length;
  });

  const dramas = Array.from(dramaMap.values());
  return {
    dramas,
    totalRequestCount: dramas.reduce((sum, drama) => sum + drama.requestEpisodeCount, 0),
  };
}

async function loadMissevanHistoricalPlayCountRecords(signal) {
  const store = await waitForMissevanInfoStore(signal);
  return store.byDramaId;
}

export function buildMissevanPlayCountWorkPlan({
  selectedEpisodes = [],
  playCountDramas = [],
  historicalRecords = new Map(),
} = {}) {
  const normalizedSelectedEpisodes = normalizeTaskEpisodes(selectedEpisodes);
  const historicalDramaIds = new Set(normalizedSelectedEpisodes
    .filter((episode) => episode.historical_episodes && episode.drama_id)
    .map((episode) => episode.drama_id));
  const historicalPlan = buildFallbackPlayCountWorkPlan(normalizedSelectedEpisodes
    .filter((episode) => historicalDramaIds.has(episode.drama_id)));
  for (const drama of historicalPlan.dramas) {
    const record = historicalRecords.get(drama.dramaId);
    const catalogIds = new Set((record?.soundIds ?? [])
      .map(Number).filter((id) => Number.isSafeInteger(id) && id > 0));
    const selectedIds = new Set(drama.requestEpisodes.map((episode) => Number(episode.sound_id)));
    if (catalogIds.size) drama.totalEpisodeCount = Math.max(catalogIds.size, drama.selectedEpisodeCount);
    if (catalogIds.size && catalogIds.size === selectedIds.size && [...selectedIds].every((id) => catalogIds.has(id))) {
      drama.calculationMode = "historical_drama_total";
      drama.requestEpisodes = drama.requestEpisodes.slice(0, 1);
      drama.requestEpisodeCount = 1;
    }
  }

  const liveSelectedEpisodes = normalizedSelectedEpisodes.filter((episode) => !historicalDramaIds.has(episode.drama_id));
  const normalizedPlayCountDramas = normalizePlayCountDramas(playCountDramas)
    .filter((drama) => !historicalDramaIds.has(drama.drama_id));
  const selectedSoundIds = new Set(liveSelectedEpisodes.map((episode) => episode.sound_id));
  const coveredSoundIds = new Set();
  const dramas = [];

  normalizedPlayCountDramas.forEach((drama) => {
    const selected = drama.episodes.filter((episode) => selectedSoundIds.has(episode.sound_id));
    if (!selected.length) {
      return;
    }
    const unselected = drama.episodes.filter((episode) => !selectedSoundIds.has(episode.sound_id));
    selected.forEach((episode) => coveredSoundIds.add(episode.sound_id));

    const canSubtractUnselected = drama.total_view_count != null && unselected.length < selected.length;
    const requestEpisodes = canSubtractUnselected ? unselected : selected;
    dramas.push({
      dramaId: drama.drama_id,
      title: drama.drama_title || "Unknown",
      totalEpisodeCount: drama.total_episode_count,
      selectedEpisodeCount: selected.length,
      requestEpisodeCount: requestEpisodes.length,
      calculationMode: canSubtractUnselected ? "total_minus_unselected" : "selected_sum",
      totalViewCount: drama.total_view_count,
      requestEpisodes,
      playCountTotal: 0,
      playCountFailed: false,
    });
  });

  const uncoveredSelectedEpisodes = liveSelectedEpisodes
    .filter((episode) => !coveredSoundIds.has(episode.sound_id));
  const fallbackPlan = buildFallbackPlayCountWorkPlan(uncoveredSelectedEpisodes);
  const allDramas = [...dramas, ...fallbackPlan.dramas, ...historicalPlan.dramas];

  return {
    dramas: allDramas,
    totalRequestCount: allDramas.reduce((sum, drama) => sum + drama.requestEpisodeCount, 0),
  };
}

export function resolveMissevanPlayCountDramaTotal(drama = {}, requestedPlayCountTotal = 0, failed = false) {
  if (failed || drama?.playCountFailed) {
    return {
      ...drama,
      playCountFailed: true,
      playCountTotal: Number(drama?.playCountTotal ?? 0) || 0,
    };
  }

  const requestedTotal = Number(requestedPlayCountTotal ?? 0) || 0;
  const playCountTotal = drama?.calculationMode === "total_minus_unselected"
    ? Math.max(0, Number(drama?.totalViewCount ?? 0) - requestedTotal)
    : requestedTotal;

  return {
    ...drama,
    playCountFailed: false,
    playCountTotal,
  };
}


registerStatsRoutes(app, {
  desktopApp: DESKTOP_APP,
  adminCacheRefreshToken: ADMIN_CACHE_REFRESH_TOKEN,
  buildRanksResponseMeta,
  buildRankTrendAvailabilityResponse,
  buildStatsTaskSnapshot,
  createStatsTaskFromRequest,
  executeAdminCacheRefresh,
  getCachedCvRankTrendResponse,
  getCachedOngoingResponse,
  getCachedRankTrendAggregateSnapshot,
  getCachedRankTrendResponse,
  getCachedWeeklyPlaybackSnapshot,
  getCachedRanksResponse,
  getRanksResponseCacheValidator,
  getStatsTaskSnapshotOr404,
  isNumericId,
  isRankTrendAggregateSnapshot,
  logger,
  ongoingResponseSchemaVersion: ONGOING_RESPONSE_SCHEMA_VERSION,
  rankTrendsResponseSchemaVersion: RANK_TRENDS_RESPONSE_SCHEMA_VERSION,
  refreshMissevanCooldownState,
  statsTaskCreationLimiter,
  statsTaskEngine,
});

registerImageProxyRoutes(app, {
  fetchImageBufferWithRetry,
  formatImageProxyError,
  imageProxyLimiter,
  isAllowedImageHost,
  logger,
});

function createRequestAbortContext(req, res) {
  const controller = new AbortController();
  const abort = () => {
    if (!controller.signal.aborted && !res.writableEnded) {
      controller.abort(new DOMException("Client disconnected", "AbortError"));
    }
  };
  req.once("aborted", abort);
  res.once("close", abort);
  if (req.aborted || res.destroyed) abort();
  return {
    signal: controller.signal,
    cleanup() {
      req.removeListener("aborted", abort);
      res.removeListener("close", abort);
    },
  };
}

const SEARCH_CARD_PATCH_FIELDS = [
  "cover",
  "name",
  "author",
  "main_cvs",
  "main_cv_text",
  "content_type_label",
  "payment_label",
  "sound_id",
  "vip",
  "price",
  "member_price",
  "is_member",
];

function pickSearchCardPatchFields(card = {}) {
  return Object.fromEntries(
    SEARCH_CARD_PATCH_FIELDS
      .filter((field) => Object.prototype.hasOwnProperty.call(card, field))
      .map((field) => [field, card[field]])
  );
}

export function buildMissevanSearchCardPatch(info) {
  const drama = info?.drama;
  if (!drama) {
    return {};
  }
  const mainCvs = getMissevanApiCvNames(info, 20);
  const soundId = Number(info?.episodes?.episode?.[0]?.sound_id ?? 0) || null;
  const card = {
    cover: normalizeTextValue(drama.cover),
    name: normalizeTextValue(drama.name),
    author: normalizeTextValue(drama.author),
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
    content_type_label: getMissevanContentTypeLabel(drama),
    sound_id: soundId,
    vip: Number(drama.vip ?? 0),
    price: Number(drama.price ?? 0),
    member_price: Number(drama.member_price ?? 0),
    is_member: Boolean(drama.is_member),
  };
  card.payment_label = getMissevanPaymentLabel(card);
  return pickSearchCardPatchFields(card);
}

export function buildManboSearchCardPatch(info) {
  const card = normalizeManboCardFromDramaInfo(info);
  if (!card) {
    return {};
  }
  const mainCvs = normalizeStringArray(info?.drama?.main_cvs, 20);
  return pickSearchCardPatchFields({
    ...card,
    main_cvs: mainCvs,
    main_cv_text: buildMainCvText(mainCvs),
  });
}

export async function fetchSearchCardMetrics(
  platform,
  id,
  soundId,
  signal,
  requestOptions = {}
) {
  if (platform === "missevan") {
    await refreshMissevanCooldownState();
    if (shouldBlockMissevanAccessForCooldown()) {
      throw createCooldownError();
    }
    const info = await fetchDramaInfo(id, soundId, {
      ...requestOptions,
      signal,
      allowPlaybackFallback: true,
      includeSubscriptionMetric: true,
    });
    if (!info?.drama) {
      throw new Error("Missevan drama metrics are unavailable");
    }
    if (info.playbackOnly) {
      return {
        cached: false,
        detailsUnavailable: info.detailsUnavailable,
        metrics: {
          view_count: info.drama.view_count,
          subscription_num: info.drama.subscription_num,
          reward_num: null,
        },
        cardPatch: {},
      };
    }
    let rewardNum = null;
    if (!info.metricLookupInterrupted) {
      try {
        const reward = await fetchRewardDetailMeta(id, {
          ...requestOptions,
          signal,
        });
        rewardNum = normalizeOptionalFiniteNumber(reward?.reward_num);
      } catch (error) {
        const failureFields = buildRequestFailureLogFields({
          error,
          externalSignal: signal,
        });
        if (failureFields.failureKind === "cancelled" || isMissevanAccessDenied(error)) {
          const canKeepSubscription = info.drama.view_count == null && info.drama.subscription_num != null &&
            (didSearchCardMetricsTimeOut({ ...requestOptions, signal }) || !signal?.aborted);
          if (!canKeepSubscription) throw error;
        }
        void logger.warn("missevan_search_reward_metric_failed", {
          platform: "missevan",
          dramaId: id,
          ...failureFields,
        });
      }
    }
    return {
      cached: false,
      metrics: {
        view_count: info.drama.view_count,
        subscription_num: normalizeOptionalFiniteNumber(info.drama.subscription_num),
        reward_num: rewardNum,
      },
      cardPatch: buildMissevanSearchCardPatch(info),
    };
  }

  const info = await fetchManboDramaDetail(id, { ...requestOptions, signal });
  const card = normalizeManboCardFromDramaInfo(info);
  if (!card) {
    throw new Error("Manbo drama metrics are unavailable");
  }
  return {
    cached: false,
    metrics: {
      view_count: normalizeOptionalFiniteNumber(card.view_count),
      subscription_num: normalizeOptionalFiniteNumber(card.subscription_num),
      diamond_value: normalizeOptionalFiniteNumber(card.diamond_value),
      pay_count: normalizeOptionalFiniteNumber(card.pay_count),
      member_listen_count: normalizeOptionalFiniteNumber(card.member_listen_count),
    },
    cardPatch: buildManboSearchCardPatch(info),
  };
}

const emptySuggestionRecords = Object.freeze([]);
if (!DESKTOP_APP) registerSearchSuggestionRoutes(app, {
  limiter: rateLimit({
    windowMs: 60 * 1000,
    limit: 240,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: createJsonRateLimitHandler("SUGGESTIONS_RATE_LIMITED", "联想请求过于频繁。", 60),
  }),
  service: createSearchSuggestionService(),
  async loadSources() {
    // Isolate source failures and reuse the stores' cached/background refresh policy.
    const loaded = await Promise.allSettled([
      ensureInfoStoreReadyForSearch(missevanInfoStore),
      ensureInfoStoreReadyForSearch(manboInfoStore),
      ensureInfoStoreReadyForSearch(cvInfoStore),
    ]);
    const missevanRecords = loaded[0].status === "fulfilled" ? missevanInfoStore.records : emptySuggestionRecords;
    const manboRecords = loaded[1].status === "fulfilled" ? manboInfoStore.records : emptySuggestionRecords;
    const cvInfoRecords = loaded[2].status === "fulfilled" ? cvInfoStore.records : emptySuggestionRecords;
    return {
      missevanRecords,
      manboRecords,
      cvCatalog: getCvCatalog({ missevanRecords, manboRecords, cvInfoRecords }),
      getMissevanContentTypeLabel,
      getManboContentTypeLabel,
    };
  },
});

app.get("/unified-search", expensiveDataLimiter, async (req, res) => {
  if (["keyword", "offset", "limit", "platform"].some((key) => (
    req.query[key] !== undefined && typeof req.query[key] !== "string"
  ))) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_QUERY",
      message: "Search query parameters must be strings",
      requestId: req.requestId,
    });
  }
  const normalizedKeyword = normalizeKeyword(req.query.keyword);
  const offset = normalizeSearchOffset(req.query.offset);
  const limit = normalizeSearchLimit(req.query.limit, 5, 5);

  function buildUnifiedResponse(
    missevanResult,
    manboResult,
    cvResult = buildEmptyCvSearchResult(normalizedKeyword),
    usedApiFallback = false
  ) {
    return {
      success: Boolean(missevanResult?.success || manboResult?.success || cvResult?.success),
      results: {
        missevan: missevanResult,
        manbo: manboResult,
        cv: cvResult,
      },
      meta: {
        keyword: normalizedKeyword,
        usedApiFallback,
      },
    };
  }

  if (!normalizedKeyword) {
    return res.json({
      success: false,
      message: "Missing keyword",
      results: {
        missevan: buildEmptyUnifiedPlatformSearchResult("", offset, limit),
        manbo: buildEmptyUnifiedPlatformSearchResult("", offset, limit),
        cv: buildEmptyCvSearchResult(""),
      },
      meta: {
        keyword: "",
        usedApiFallback: false,
      },
    });
  }

  if (!isSearchKeywordLongEnough(normalizedKeyword)) {
    return res.json({
      success: false,
      results: {
        missevan: buildKeywordTooShortSearchResponse(normalizedKeyword, offset, limit),
        manbo: buildKeywordTooShortSearchResponse(normalizedKeyword, offset, limit, {
          hydratedCount: 0,
        }),
        cv: buildEmptyCvSearchResult(normalizedKeyword),
      },
      meta: {
        keyword: normalizedKeyword,
        usedApiFallback: false,
      },
    });
  }

  if (DESKTOP_APP) {
    const [missevan, manbo] = await Promise.all([
      runMissevanApiUnifiedSearch(normalizedKeyword, offset, limit),
      runManboApiUnifiedSearch(normalizedKeyword, offset, limit),
    ]);
    return res.json(buildUnifiedResponse(missevan, manbo));
  }

  void writeUsageLog({
    platform: "unified",
    action: "search",
    keyword: normalizedKeyword,
  });

  try {
    await Promise.all([
      ensureInfoStoreReadyForSearch(missevanInfoStore),
      ensureInfoStoreReadyForSearch(manboInfoStore),
      ensureInfoStoreReadyForSearch(cvInfoStore),
    ]);
    const cvResult = buildCvSearchResult(normalizedKeyword, offset);

    const [missevanLibrarySettled, manboLibrarySettled] = await Promise.allSettled([
      runMissevanLibraryUnifiedSearch(normalizedKeyword, offset, limit, "strict"),
      runManboLibraryUnifiedSearch(normalizedKeyword, offset, limit, "strict"),
    ]);
    let missevanLibraryResult = normalizeSettledUnifiedSearchResult("missevan",
      missevanLibrarySettled,
      buildEmptyUnifiedPlatformSearchResult(normalizedKeyword, offset, limit, "library_error"),
      "library"
    );
    let manboLibraryResult = normalizeSettledUnifiedSearchResult("manbo",
      manboLibrarySettled,
      buildEmptyUnifiedPlatformSearchResult(normalizedKeyword, offset, limit, "library_error", {
        hydratedCount: 0,
      }),
      "library"
    );
    const shouldRunCompatibilitySearch = !hasUnifiedSearchMatches(missevanLibraryResult) &&
      !hasUnifiedSearchMatches(manboLibraryResult);

    if (shouldRunCompatibilitySearch) {
      void writeUsageLog(buildCompatibilitySearchUsageLog("unified", normalizedKeyword));
      const [missevanCompatibleSettled, manboCompatibleSettled] = await Promise.allSettled([
        runMissevanLibraryUnifiedSearch(normalizedKeyword, offset, limit, "compatible"),
        runManboLibraryUnifiedSearch(normalizedKeyword, offset, limit, "compatible"),
      ]);
      missevanLibraryResult = normalizeSettledUnifiedSearchResult("missevan",
        missevanCompatibleSettled, missevanLibraryResult, "compatibility");
      manboLibraryResult = normalizeSettledUnifiedSearchResult("manbo",
        manboCompatibleSettled, manboLibraryResult, "compatibility");
    }

    const shouldRunApiFallback = !hasUnifiedSearchMatches(missevanLibraryResult) &&
      !hasUnifiedSearchMatches(manboLibraryResult) &&
      !cvResult.success;
    if (!shouldRunApiFallback) {
      return res.json(buildUnifiedResponse(
        missevanLibraryResult,
        manboLibraryResult,
        cvResult,
        false
      ));
    }
    const [missevanFinalSettled, manboFinalSettled] = await Promise.allSettled([
      runMissevanApiUnifiedSearch(normalizedKeyword, offset, limit),
      runManboApiUnifiedSearch(normalizedKeyword, offset, limit),
    ]);
    const missevanFinal = normalizeSettledUnifiedSearchResult("missevan",
      missevanFinalSettled, missevanLibraryResult, "api");
    const manboFinal = normalizeSettledUnifiedSearchResult("manbo",
      manboFinalSettled, manboLibraryResult, "api");
    return res.json(buildUnifiedResponse(missevanFinal, manboFinal, cvResult, true));
  } catch (error) {
    void logger.error("unified_search_failed", error, { keyword: normalizedKeyword });
    return res.status(500).json({
      success: false,
      results: {
        missevan: buildEmptyUnifiedPlatformSearchResult(normalizedKeyword, offset, limit),
        manbo: buildEmptyUnifiedPlatformSearchResult(normalizedKeyword, offset, limit),
        cv: buildEmptyCvSearchResult(normalizedKeyword),
      },
      meta: {
        keyword: normalizedKeyword,
        usedApiFallback: false,
      },
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

export async function loadCvProfileRanks(catalog, entry, {
  readRanks = getCachedRanksResponse,
  readTrends = readCvRankTrendV3Snapshots,
  onError = (error) => { void logger.operation("cv_profile_ranks_read_failed", {}, "warn", error); },
} = {}) {
  try {
    const [rankData, trendSnapshots] = await Promise.all([
      readRanks().then(({ response }) => response).catch((error) => { onError(error); return null; }),
      readTrends([getCvCatalogTrendKey(entry)].filter(Boolean))
        .catch((error) => { onError(error); return null; }),
    ]);
    return buildCvProfileRanks({ catalog, entry, rankData,
      trendSnapshots: scopeCvTrendToRanks(trendSnapshots, getCvCatalogTrendKey(entry), rankData),
    });
  } catch (error) {
    onError(error);
    return { updatedAt: "", items: [] };
  }
}

if (!DESKTOP_APP) app.get("/cv-profile", expensiveDataLimiter, async (req, res) => {
  const requestedName = normalizeTextValue(req.query.name);
  const requestedProfileId = normalizeTextValue(req.query.profileId).slice(0, 240);
  if (!requestedName) {
    return res.status(400).json({
      success: false,
      message: "Missing CV name",
    });
  }

  try {
    await Promise.all([
      ensureInfoStoreReadyForSearch(missevanInfoStore),
      ensureInfoStoreReadyForSearch(manboInfoStore),
      ensureInfoStoreReadyForSearch(cvInfoStore),
    ]);
    if (!hasCvProfileLibraryData(
      missevanInfoStore.records,
      manboInfoStore.records
    )) {
      return res.status(503).json({
        success: false,
        message: "CV profile library is unavailable",
      });
    }
    const catalog = getCvCatalog();
    const resolution = resolveCvCatalogEntry(
      catalog,
      requestedName,
      requestedProfileId
    );
    if (!resolution.entry) {
      return res.status(resolution.status).json({
        success: false,
        code: resolution.code,
        message: resolution.status === 409
          ? "CV identity is ambiguous"
          : "CV not found",
      });
    }
    const catalogEntry = resolution.entry;
    const works = collectCvWorks({
      ...catalogEntry,
      missevanRecords: missevanInfoStore.records,
      manboRecords: manboInfoStore.records,
    });
    if (!works.length) {
      return res.status(404).json({
        success: false,
        message: "CV works not found",
      });
    }
    const idsByPlatform = {
      missevan: works
        .filter((work) => work.platform === "missevan")
        .map((work) => work.id),
      manbo: works
        .filter((work) => work.platform === "manbo")
        .map((work) => work.id),
    };
    const [missevanPlayback, manboPlayback, cvRanks] = await Promise.all([
      idsByPlatform.missevan.length
        ? getCachedWeeklyPlaybackSnapshot("missevan", {
            ids: idsByPlatform.missevan,
          }).catch(() => null)
        : null,
      idsByPlatform.manbo.length
        ? getCachedWeeklyPlaybackSnapshot("manbo", {
            ids: idsByPlatform.manbo,
          }).catch(() => null)
        : null,
      loadCvProfileRanks(catalog, catalogEntry),
    ]);
    const seriesIndex = await cvSeriesStore.read();
    const response = buildCvProfileResponse({
      seriesIndex,
      cvRanks,
      name: catalogEntry.name,
      avatar: catalogEntry.avatar,
      works,
      playbackBundles: {
        missevan: missevanPlayback,
        manbo: manboPlayback,
      },
    });
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.json(response);
  } catch (error) {
    void logger.error("cv_profile_build_failed", error, { cvName: requestedName });
    return res.status(503).json({
      success: false,
      message: "CV profile is unavailable",
    });
  }
});

app.post("/search-card-metrics", searchCardMetricsLimiter, async (req, res) => {
  const platform = req.body?.platform === "manbo"
    ? "manbo"
    : req.body?.platform === "missevan"
      ? "missevan"
      : "";
  const rawId = String(req.body?.id ?? "").trim();
  const id = platform === "missevan" ? Number(rawId) : rawId;
  const soundId = platform === "missevan" ? Number(req.body?.soundId ?? 0) || null : null;
  const soundMetricsOnly = platform === "missevan" && req.body?.soundMetricsOnly === true;
  if (!platform || !isNumericId(rawId)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_METRICS_REQUEST",
      message: "动态指标请求无效。",
    });
  }
  if (activeSearchCardMetricRequests >= SEARCH_CARD_METRICS_MAX_ACTIVE) {
    res.setHeader("Retry-After", "3");
    return res.status(503).json({
      success: false,
      code: "METRICS_BUSY",
      message: "动态指标队列繁忙，请稍后重试。",
      retryAfterSeconds: 3,
    });
  }

  const requestAbort = createRequestAbortContext(req, res);
  activeSearchCardMetricRequests += 1;
  try {
    const result = await searchCardMetricRequests.run(
      `${platform}:${rawId}${soundMetricsOnly ? ":sound" : ""}`,
      requestAbort.signal,
      async (sharedSignal) => {
        const timeout = createTimeoutSignal(SEARCH_CARD_METRICS_TIMEOUT_MS, sharedSignal);
        try {
          return await fetchSearchCardMetrics(platform, id, soundId, timeout.signal, {
            fallbackTimeoutMsByRoute: SEARCH_CARD_METRICS_FALLBACK_TIMEOUTS_MS,
            metricsRequestSignal: sharedSignal,
            soundMetricsOnly,
          });
        } catch (error) {
          if (timeout.timedOut) {
            error.searchMetricsTimeout = true;
          }
          throw error;
        } finally {
          timeout.cleanup();
        }
      }
    );
    return res.json({
      success: true,
      id: platform === "missevan" ? Number(id) : String(id),
      cached: Boolean(result.cached),
      metrics: result.metrics,
      card_patch: result.cardPatch,
      ...(result.detailsUnavailable ? { details_unavailable: true } : {}),
    });
  } catch (error) {
    if (requestAbort.signal.aborted) {
      return;
    }
    const timeout = error?.searchMetricsTimeout === true;
    const accessDenied = isCooldownError(error) || isAccessDeniedError(error);
    const code = timeout
      ? "METRICS_TIMEOUT"
      : accessDenied
        ? "ACCESS_DENIED"
        : "UPSTREAM_ERROR";
    const status = timeout ? 504 : accessDenied ? 503 : 502;
    return res.status(status).json({
      success: false,
      code,
      message: timeout
        ? "动态指标获取超时。"
        : accessDenied
          ? "动态指标暂时不可用。"
          : "动态指标获取失败。",
    });
  } finally {
    activeSearchCardMetricRequests = Math.max(0, activeSearchCardMetricRequests - 1);
    requestAbort.cleanup();
  }
});

app.get("/search", expensiveDataLimiter, async (req, res) => {
  if (!ensureMissevanEnabled(res)) {
    return;
  }
  if (["keyword", "offset", "limit", "apiFallback"].some((key) => (
    req.query[key] !== undefined && typeof req.query[key] !== "string"
  ))) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_QUERY",
      message: "Search query parameters must be strings",
      requestId: req.requestId,
    });
  }
  const { keyword } = req.query;
  const normalizedKeyword = normalizeKeyword(keyword);
  const offset = normalizeSearchOffset(req.query.offset);
  const limit = normalizeSearchLimit(req.query.limit, 5, 5);
  const useApiFallback = shouldUseMissevanApiFallback(req.query.apiFallback);

  if (!normalizedKeyword) {
    return res.json({ success: false, message: "Missing keyword" });
  }

  if (!isSearchKeywordLongEnough(normalizedKeyword)) {
    return res.json(buildKeywordTooShortSearchResponse(normalizedKeyword, offset, limit));
  }

  if (DESKTOP_APP) {
    const directInput = normalizeMissevanDirectSearchInput(normalizedKeyword);
    if (directInput) {
      const resolved = await buildMissevanDramaCardFromInput(directInput);
      const results = resolved?.card ? [resolved.card] : [];
      return res.json({ success: results.length > 0, results, meta: {
        ...buildSearchPageMeta(normalizedKeyword, results.length, offset, limit),
        source: "direct_link",
      } });
    }
    return res.json(await runMissevanApiUnifiedSearch(normalizedKeyword, offset, limit));
  }

  void writeUsageLog({
    platform: "missevan",
    action: "search",
    keyword: normalizedKeyword,
  });

  try {
    await ensureInfoStoreLoaded(missevanInfoStore);
    await refreshMissevanCooldownState();

    const directInput = normalizeMissevanDirectSearchInput(normalizedKeyword);
    if (directInput) {
      const resolvedCard = await buildMissevanDramaCardFromInput(directInput);
      const results = resolvedCard?.card ? [resolvedCard.card] : [];
      const meta = {
        ...buildSearchPageMeta(
          normalizedKeyword,
          results.length,
          offset,
          limit
        ),
        source: "direct_link",
      };

      return res.json({
        success: results.length > 0,
        results,
        meta,
      });
    }

    let source = "missevan_api";
    let totalMatched = 0;
    let results = [];

    if (missevanInfoStore.remoteAvailable) {
      const librarySearch = await searchLibraryWithFallback({
        keyword: normalizedKeyword,
        libraryOnly: true,
        searchLibrary(searchKeyword, mode) {
          if (mode === "compatible") {
            void writeUsageLog(
              buildCompatibilitySearchUsageLog("missevan", normalizedKeyword)
            );
          }
          return searchMissevanLibraryRecords(
            missevanInfoStore.records,
            searchKeyword,
            SEARCH_RESULT_LIMIT,
            mode
          );
        },
      });
      const matchedRecords = librarySearch.items;
      source = "library";
      totalMatched = matchedRecords.length;

      if (matchedRecords.length > 0) {
        const pagedRecords = matchedRecords.slice(offset, offset + limit);
        results = await mapWithConcurrency(
          pagedRecords,
          4,
          hydrateMissevanSearchRecord
        );
      }
    }

    if (!results.length && totalMatched === 0 && useApiFallback) {
      source = "missevan_api";
      const apiRecords = await searchMissevanApiRecords(
        normalizedKeyword,
        SEARCH_RESULT_LIMIT,
        { logApiCall: true }
      );
      totalMatched = apiRecords.length;
      const pagedRecords = apiRecords.slice(offset, offset + limit);
      results = await mapWithConcurrency(
        pagedRecords,
        4,
        hydrateMissevanApiSearchRecord
      );
    } else if (!results.length && totalMatched === 0 && !useApiFallback) {
      source = "library_only";
    }

    const meta = {
      ...buildSearchPageMeta(
        normalizedKeyword,
        totalMatched,
        offset,
        limit
      ),
      source,
    };

    return res.json({
      success: totalMatched > 0,
      results,
      meta,
    });
  } catch (error) {
    void logger.error("missevan_search_failed", error, {
      platform: "missevan",
      keyword: normalizedKeyword,
    });
    return res.json(buildMissevanAccessDeniedResponse(error));
  }
});

if (!DESKTOP_APP) registerNewDramaRoutes(app, {
  filterUntrackedNewDramaIds,
  logger,
  normalizeNewDramaIdsForPlatform,
  queueNewDramaIdsAppend,
});

const recordRevenueDisplayLog = createRevenueDisplayLogRecorder({
  getSnapshot: (taskId) => statsTaskEngine.getSnapshot(taskId),
  writeLog: writeUsageLog,
  buildCompletedLog: buildStatsTaskCompletedUsageLog,
});

if (!DESKTOP_APP) app.post("/usage-log", async (req, res) => {
  try {
    if (!isSameHostUsageLogRequest(req)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden usage log request",
      });
    }

    const payload = req.body && typeof req.body === "object" ? req.body : {};
    const platform = String(payload.platform ?? "").trim();
    const action = String(payload.action ?? "").trim();
    const error = String(payload.error ?? "").trim();

    if (action === "stats_task_displayed") {
      if (!await recordRevenueDisplayLog(payload)) {
        return res.status(400).json({ success: false, message: "Invalid revenue display log payload" });
      }
      return res.json({ success: true });
    }

    if (action === "compare") {
      const dramaIds = (Array.isArray(payload.dramaIds) ? payload.dramaIds : [])
        .map((id) => normalizeTextValue(id).slice(0, 80))
        .filter(Boolean)
        .slice(0, 6);
      const dramaTitles = (Array.isArray(payload.dramaTitles) ? payload.dramaTitles : [])
        .map((title) => normalizeTextValue(title).slice(0, 200))
        .filter(Boolean)
        .slice(0, 6);
      const platforms = (Array.isArray(payload.platforms) ? payload.platforms : [])
        .map((item) => normalizeTextValue(item).slice(0, 40))
        .filter(Boolean)
        .slice(0, 6);
      const compareKinds = (Array.isArray(payload.compareKinds) ? payload.compareKinds : [])
        .map((item) => normalizeTextValue(item).slice(0, 40))
        .filter(Boolean)
        .slice(0, 6);
      if (!dramaIds.length || !dramaTitles.length) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }
      await writeUsageLog({
        action,
        dramaIds,
        dramaTitles,
        ...(platforms.length ? { platforms } : {}),
        ...(compareKinds.length ? { compareKinds } : {}),
        success: true,
      });
      return res.json({ success: true });
    }

    if (action === "trend") {
      const entry = buildTrendOpenUsageLog(payload);
      if (!entry) {
        return res.status(400).json({
          success: false,
          message: "Invalid trend usage log payload",
        });
      }
      await writeUsageLog(entry);
      return res.json({ success: true });
    }

    if (action === "ongoing_metric_change") {
      const entry = buildOngoingMetricChangeUsageLog(payload);
      if (!entry) {
        return res.status(400).json({
          success: false,
          message: "Invalid ongoing metric usage log payload",
        });
      }
      await writeUsageLog(entry);
      return res.json({ success: true });
    }

    if (action === "share_image_generate") {
      const entry = buildShareImageGenerateUsageLog(payload);
      if (!entry) {
        return res.status(400).json({
          success: false,
          message: "Invalid share image usage log payload",
        });
      }
      await writeUsageLog(entry);
      return res.json({ success: true });
    }

    if (["drama_preview_open", "drama_preview_enter_statistics"].includes(action)) {
      const dramaId = String(payload.dramaId ?? "").trim().slice(0, 80);
      const dramaName = normalizeTextValue(payload.dramaName).slice(0, 200);
      const source = normalizeTextValue(payload.source).slice(0, 40);
      if (
        !["missevan", "manbo"].includes(platform) || !isNumericId(dramaId) || !dramaName ||
        !["ongoing", "ranks", "ranks_cv", "cv_profile", "homeview"].includes(source) || payload.success !== true
      ) {
        return res.status(400).json({ success: false, message: "Invalid drama preview usage log payload" });
      }
      await writeUsageLog({ platform, action, dramaId, dramaName, source, success: true });
      return res.json({ success: true });
    }

    if (["paid_id_click", "revenue_click"].includes(action)) {
      const dramaId = String(payload.dramaId ?? payload.id ?? "").trim().slice(0, 80);
      const dramaName = normalizeTextValue(payload.dramaName).slice(0, 200);
      const source = normalizeTextValue(payload.source).slice(0, 40);
      if (
        !["missevan", "manbo"].includes(platform) ||
        !isNumericId(dramaId) ||
        !dramaName ||
        !["ongoing", "ranks", "cv_profile", "homeview"].includes(source) ||
        payload.success !== true
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid statistics usage log payload",
        });
      }

      await writeUsageLog({
        platform,
        action,
        dramaId,
        dramaName,
        source,
        success: true,
      });
      return res.json({ success: true });
    }

    if (action === "external_open") {
      if (!["missevan", "manbo"].includes(platform)) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }

      const dramaId = String(payload.dramaId ?? payload.id ?? "").trim().slice(0, 80);
      if (!isNumericId(dramaId)) {
        return res.status(400).json({
          success: false,
          message: "Missing external drama id",
        });
      }

      const requestedSource = normalizeTextValue(payload.source).slice(0, 40);
      const source = ["search", "ongoing", "ranks", "ranks_cv", "cv_profile", "homeview"].includes(requestedSource)
        ? requestedSource
        : "unknown";
      const title = normalizeTextValue(payload.title).slice(0, 200);
      if (!title) {
        return res.status(400).json({
          success: false,
          message: "Missing external drama title",
        });
      }
      await writeUsageLog({
        platform,
        action,
        dramaId,
        source,
        title,
        success: true,
      });
      return res.json({ success: true });
    }

    if (action === "ranks") {
      if (!["missevan", "manbo", "cv"].includes(platform)) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }

      const keyword = normalizeKeyword(payload.keyword);
      if (!keyword) {
        return res.status(400).json({
          success: false,
          message: "Missing ranks keyword",
        });
      }

      await writeUsageLog({
        platform,
        action,
        keyword,
        success: true,
      });
      return res.json({ success: true });
    }

    if (action === "ongoing") {
      if (!["missevan", "manbo"].includes(platform)) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }

      const keyword = normalizeKeyword(payload.keyword);
      if (!keyword) {
        return res.status(400).json({
          success: false,
          message: "Missing ongoing keyword",
        });
      }

      await writeUsageLog({
        platform,
        action,
        keyword,
        success: true,
      });
      return res.json({ success: true });
    }

    if (["cv_profile_open", "cv_rank_open_profile"].includes(action)) {
      const cvProfileOpenLog = buildCvProfileOpenUsageLog(payload);
      if (!cvProfileOpenLog) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }

      await writeUsageLog(cvProfileOpenLog);
      return res.json({ success: true });
    }

    if (action === "feedback_explanation_open") {
      const section = normalizeTextValue(payload.section).slice(0, 40);
      if (!["revenue_calculation", "danmaku_overflow"].includes(section)) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }

      await writeUsageLog({
        action,
        section,
        success: true,
      });
      return res.json({ success: true });
    }

    if (FAVORITE_USAGE_ACTIONS.has(action)) {
      const entry = buildFavoriteUsageLog(payload);
      if (!entry) {
        return res.status(400).json({
          success: false,
          message: "Invalid usage log payload",
        });
      }
      await writeUsageLog(entry);
      return res.json({ success: true });
    }

    if (
      platform !== "missevan" ||
      !["search", "manual_import"].includes(action) ||
      error !== "ACCESS_DENIED_COOLDOWN:frontend_precheck"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid usage log payload",
      });
    }

    const sanitizedEntry = {
      platform,
      action,
      accessDenied: true,
      success: false,
      error,
      cooldownUntil: Math.max(0, Number(payload.cooldownUntil ?? 0) || 0),
    };

    if (action === "search") {
      const keyword = normalizeKeyword(payload.keyword);
      if (!keyword) {
        return res.status(400).json({
          success: false,
          message: "Missing search keyword",
        });
      }
      sanitizedEntry.keyword = keyword;
    }

    if (action === "manual_import") {
      sanitizedEntry.manualInputCount = Math.max(
        0,
        Math.min(200, Math.floor(Number(payload.manualInputCount ?? 0) || 0))
      );
    }

    await writeUsageLog(sanitizedEntry);
    return res.json({ success: true });
  } catch (error) {
    void logger.error("user_action_log_write_failed", error);
    return res.status(500).json({
      success: false,
      message: "Failed to write usage log",
    });
  }
});

registerMissevanRoutes(app, {
  desktopApp: DESKTOP_APP,
  buildMissevanDramaCardFromInput,
  buildMissevanSearchFallbackCard,
  createRequestAbortContext,
  dedupeMissevanDramaCardResults,
  ensureInfoStoreLoaded,
  ensureMissevanEnabled,
  expensiveDataLimiter,
  fetchDanmakuSummary,
  fetchDramaInfo,
  fetchRewardDetailMeta,
  fetchRewardSummary,
  fetchSoundSummary,
  filterUntrackedNewDramaIds,
  fireAndForget,
  isAccessDeniedError,
  isMissevanAccessDenied,
  loadMissevanHistoricalEpisodeTitles,
  logger,
  missevanInfoStore,
  normalizeDramaCardUsageAction,
  normalizeDramaIds,
  normalizeIds,
  normalizeMissevanDramaCardItems,
  normalizeStatsTaskSource,
  normalizeStringArray,
  queueNewDramaIdsAppend,
  refreshMissevanCooldownState,
  sleep,
  writeUsageLog,
});



registerManboRoutes(app, {
  desktopApp: DESKTOP_APP,
  runManboApiUnifiedSearch,
  buildCompatibilitySearchUsageLog,
  buildKeywordTooShortSearchResponse,
  buildMainCvText,
  buildManboApiSearchFallbackCard,
  buildManboContentTypeLabel: getManboContentTypeLabel,
  buildManboSearchFallbackCard,
  buildSearchPageMeta,
  dramaService,
  ensureInfoStoreLoaded,
  expensiveDataLimiter,
  fetchManboDanmakuSummary,
  fetchManboSearchApiRecords,
  fetchManboSetSummary,
  filterUntrackedNewDramaIds,
  fireAndForget,
  getManboMainCvNames,
  hydrateManboSearchRecord,
  isAccessDeniedError,
  logger,
  manboInfoStore,
  mapWithConcurrency,
  normalizeDramaCardUsageAction,
  normalizeKeyword,
  normalizeManboCardFromDramaInfo,
  normalizeRawInputItems,
  normalizeSearchLimit,
  normalizeSearchOffset,
  normalizeStatsTaskSource,
  normalizeStringIds,
  normalizeStringArray,
  normalizeTextValue,
  queueNewDramaIdsAppend,
  resolveManboItem,
  searchLibraryWithFallback,
  searchManboLibraryRecords,
  selectManboSearchSourceRecords,
  shouldUseMissevanApiFallback,
  sleep,
  writeUsageLog,
  SEARCH_RESULT_LIMIT,
  isSearchKeywordLongEnough,
});



export function getStatsTaskItemCounts(options = {}) {
  return getStatsTaskItemCountsFromRequestService(options);
}

export function isStatsTaskItemLimitExceeded(
  itemCounts,
  limit = STATS_TASK_MAX_ITEMS
) {
  return isStatsTaskItemLimitExceededFromRequestService(itemCounts, limit);
}

const distDirectory = path.join(__dirname, "dist");
const distAssetsDirectory = path.join(distDirectory, "assets");

app.get("/adminupdate", (_req, res) => {
  if (DESKTOP_APP) return res.status(404).json({ success: false, message: "接口不存在" });
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.sendFile(path.join(distDirectory, "index.html"));
});

app.use("/assets", express.static(distAssetsDirectory, {
  fallthrough: true,
  immutable: true,
  maxAge: "1y",
}));

app.use(express.static(distDirectory, {
  fallthrough: true,
  maxAge: 0,
  setHeaders: (res, filePath) => {
    if (path.basename(filePath).toLowerCase() === "index.html") {
      res.setHeader("Cache-Control", "no-store");
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=300, must-revalidate");
  },
}));

app.get("*", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.sendFile(path.join(distDirectory, "index.html"));
});

app.use((error, req, res, _next) => {
  if (res.headersSent) {
    return _next(error);
  }
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      code: "INVALID_JSON_BODY",
      message: req.path === "/feedback"
        ? "请检查反馈内容后重试。"
        : "Invalid JSON request body",
      requestId: req.requestId || null,
    });
  }
  void logger.error("unhandled_request_error", error, {
    requestId: req.requestId || null,
    method: req.method || null,
    route: req.path || null,
  });
  return res.status(500).json({
    success: false,
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal server error",
    requestId: req.requestId || null,
  });
});

let serverInstance = null;

export async function startServer(port = defaultPort, options = {}) {
  if (serverInstance) {
    return serverInstance;
  }

  await loadAccessDeniedCooldown();
  await persistCurrentAppVersionToCooldownState();

  serverInstance = await new Promise((resolve, reject) => {
    const onListening = () => {
      resolve(listener);
    };
    const host = String(options?.host || "").trim();
    const listener = host ? app.listen(port, host, onListening) : app.listen(port, onListening);

    listener.once("error", (error) => {
      serverInstance = null;
      reject(error);
    });
  });

  const actualPort = serverInstance.address()?.port ?? port;
  renderKeepAliveConfig = resolveRenderKeepAliveConfig({
    hosted: isHostedDeployment(),
    desktop: DESKTOP_APP,
    missevanEnabled: MISSEVAN_ENABLED,
    renderConfigured: isMissevanFallbackEnabled(),
    baseUrl: MISSEVAN_FALLBACK_BASE_URL,
  });
  const keepAlive = createRenderKeepAliveService({
    ...renderKeepAliveConfig,
    log: (event, fields, level) => logger.operation(event, fields, level),
  });
  renderKeepAliveService = keepAlive;
  syncRenderKeepAlive();
  serverInstance.once("close", () => {
    keepAlive.dispose();
    if (renderKeepAliveService === keepAlive) {
      renderKeepAliveService = null;
      renderKeepAliveConfig = null;
      serverInstance = null;
    }
  });
  logger.info("server_started", { port: actualPort, host: options?.host || null });
  if (runtimePolicy.cloudData) void Promise.all([
    ensureInfoStoreLoaded(missevanInfoStore),
    ensureInfoStoreLoaded(manboInfoStore),
    ensureInfoStoreLoaded(cvInfoStore),
  ]).catch((error) => {
    void logger.warn("info_store_prewarm_failed", {
      errorMessage: formatImageProxyError(error),
    });
  });
  void statsTaskEngine.restore().catch((error) => {
    void logger.warn("stats_task_recovery_failed", {
      errorMessage: formatImageProxyError(error),
    });
    return [];
  });
  return serverInstance;
}

if (process.env.START_SERVER_ON_IMPORT !== "false") {
  startServer().catch((error) => {
    void logger.error("server_start_failed", error);
    process.exitCode = 1;
  });
}
