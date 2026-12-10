import { buildCvSeriesIndex } from "./shared/cvSeriesUtils.js";
import test from "node:test";
import assert from "node:assert/strict";

const personKey = (id) => `person:00000000-0000-0000-0000-${String(id).padStart(12, "0")}`;

test("CV profile rank loading reuses ranks response and isolates read failures", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { loadCvProfileRanks } = await import("./server.js");
  const entry = { profileId: "cv:test", cvKey: personKey(1), name: "测试CV", aliases: [] };
  const response = {
    cvSummary: { updatedAt: "2026-11-12" },
    platforms: { missevan: { categories: [{ key: "cv", ranks: [{ key: "cv", items: [{ cvName: "测试CV", rank: 23 }] }] }] } },
  };
  assert.deepEqual(await loadCvProfileRanks([entry], entry, { readRanks: async () => ({ response }), readTrends: async () => null }), {
    updatedAt: "2026-11-12", updatedAtByPlatform: { missevan: "2026-11-12", manbo: "2026-11-12" },
    items: [{ platform: "missevan", rankKey: "cv", rank: 23 }],
  });
  const failure = new Error("snapshot unavailable");
  const errors = [];
  assert.deepEqual(await loadCvProfileRanks([entry], entry, {
    readRanks: async () => { throw failure; }, readTrends: async () => null, onError: (error) => errors.push(error),
  }), { updatedAt: "", updatedAtByPlatform: { missevan: "", manbo: "" }, items: [] });
  assert.deepEqual(errors, [failure]);
  const trendSnapshots = { missevan: {
    updated_at: "2026-11-12",
    cvs: { [entry.cvKey]: { cvKey: entry.cvKey, samples: { "2026-11-12": { ranks: { total: 57 } } } } },
  } };
  assert.deepEqual(await loadCvProfileRanks([entry], entry, {
    readRanks: async () => { throw failure; }, readTrends: async (keys) => {
      assert.deepEqual(keys, [entry.cvKey]);
      return trendSnapshots;
    }, onError: () => {},
  }), { updatedAt: "2026-11-12", updatedAtByPlatform: { missevan: "2026-11-12", manbo: "" }, items: [{ platform: "missevan", rankKey: "cv", rank: 57 }] });
  assert.deepEqual(await loadCvProfileRanks([entry], entry, {
    readRanks: async () => ({ response }), readTrends: async () => { throw failure; }, onError: () => {},
  }), { updatedAt: "2026-11-12", updatedAtByPlatform: { missevan: "2026-11-12", manbo: "2026-11-12" }, items: [{ platform: "missevan", rankKey: "cv", rank: 23 }] });
});

test("CV trend cache keeps namesakes separate and refreshes same-week rank and playback republications", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getCachedCvRankTrendResponse } = await import("./server.js");
  const cvName = "趋势同名测试";
  const date = "2026-11-20";
  const generatedAt = `${date}T05:00:00Z`;
  const firstWork = { platform: "missevan", dramaId: "1" };
  const secondWork = { platform: "manbo", dramaId: "2" };
  const catalog = [
    { profileId: "first", cvKey: personKey(1), name: cvName, workIds: { missevan: ["1"] } },
    { profileId: "second", cvKey: personKey(2), name: cvName, workIds: { manbo: ["2"] } },
  ];
  function makeRanks(firstRank) {
    return { cvSummary: { date, updatedAt: generatedAt, publicationId: "current" },
      platforms: { cv: { categories: [{ key: "total", ranks: [{ key: "combined", fetchedAt: generatedAt, items: [
      { cvName, cvKey: personKey(1), rank: firstRank, works: [firstWork] },
      { cvName, cvKey: personKey(2), rank: 8, works: [secondWork] },
    ] }] }] } } };
  }
  function makeTrend(work, totalViewCount) {
    return { platform: work.platform, updated_at: generatedAt, cvs: { [personKey(work.dramaId)]: {
      works: [work], samples: { [date]: { generated_at: generatedAt, publicationId: "current", metrics: { totalViewCount } } },
    } } };
  }
  let rankVersion = "rank-a";
  let rankData = makeRanks(6);
  let currentCatalog = [];
  let batch = {
    contentSha1: "trend-a", publicationId: "current", requestedKeys: new Set([personKey(1), personKey(2)]),
    missevan: makeTrend(firstWork, 100), manbo: makeTrend(secondWork, 900),
  };
  const options = {
    readRanks: async () => ({ response: rankData }), getCatalog: () => currentCatalog,
    getBatch: () => batch, getRankVersion: () => rankVersion,
    readTrend: async () => assert.fail("Ranked CV trends should reuse the batch"),
  };
  const read = (id) => getCachedCvRankTrendResponse(cvName, id, options);
  const total = (response) => response.windows["3w"].metrics.find(({ key }) => key === "combined_total_view_count").toValue;
  const pending = await read("rank-work:missevan:1");
  assert.equal(pending.code, "CV_CATALOG_PENDING");
  assert.equal(pending.windows, undefined);
  currentCatalog = catalog;
  const first = await read("rank-work:missevan:1");
  const second = await read("rank-work:manbo:2");
  assert.deepEqual([first.cvRanks.items[0].rank, second.cvRanks.items[0].rank], [6, 8]);
  assert.deepEqual([total(first), total(second)], [100, 900]);
  assert.equal(await read("rank-work:missevan:1"), first);
  assert.equal((await read("")).status, 409);
  const unmatched = await read("rank-work:missevan:999");
  assert.equal(unmatched.code, "CV_IDENTITY_UNCONFIRMED");
  assert.equal(unmatched.windows, undefined);
  rankVersion = "rank-b";
  rankData = makeRanks(5);
  assert.equal((await read("rank-work:missevan:1")).cvRanks.items[0].rank, 5);
  batch = { ...batch, contentSha1: "trend-b", missevan: makeTrend(firstWork, 120) };
  assert.equal(total(await read("rank-work:missevan:1")), 120);
  currentCatalog = null;
  assert.equal((await read("rank-work:missevan:1")).windows, undefined);
});

test("CV combined trends keep a gap when a known platform has no current sample", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildCvTrendResponseWithRanks } = await import("./server.js");
  const cvName = "单榜双平台CV";
  const previousDate = "2026-11-13";
  const currentDate = "2026-11-20";
  const updatedAt = currentDate + "T05:00:00Z";
  const actor = { profileId: "actor", cvKey: personKey(1), name: cvName, workIds: { missevan: ["101"], manbo: ["202"] } };
  const rankData = { cvSummary: { updatedAt, date: currentDate, publicationId: "current" },
    platforms: { cv: { categories: [{ key: "total", ranks: [
    { key: "combined", items: [] },
    { key: "missevan", items: [{ cvName, rank: 1, works: [{ platform: "missevan", dramaId: "101" }] }] },
  ] }] } } };
  function makeTrend(platform, previous, current) {
    const samples = { [previousDate]: { metrics: { totalViewCount: previous, paidViewCount: previous / 2 } } };
    if (current != null) samples[currentDate] = {
      generated_at: updatedAt, publicationId: "current", metrics: { totalViewCount: current, paidViewCount: current / 2 },
    };
    return { platform, cvs: { [actor.cvKey]: { samples } } };
  }
  function metricFor(trendSnapshots, key, entry = actor) {
    const response = buildCvTrendResponseWithRanks({
      cvName, profileId: actor.profileId, rankData, catalog: [entry],
      trendSnapshots: { publicationId: "current", ...trendSnapshots },
    });
    assert.equal(response.success, true);
    return response.windows["3w"].metrics.find((metric) => metric.key === key);
  }
  for (const [missevan, manbo] of [[150, null], [null, 950]]) {
    const trendSnapshots = { missevan: makeTrend("missevan", 100, missevan), manbo: makeTrend("manbo", 900, manbo) };
    for (const [key, previousValue] of [["combined_total_view_count", 1000], ["combined_paid_view_count", 500]]) {
      const metric = metricFor(trendSnapshots, key);
      assert.deepEqual(metric.history.map(({ value }) => value), [previousValue, null]);
      assert.equal(metric.toValue, null);
      assert.equal(metric.delta, null);
    }
    const presentPlatform = missevan == null ? "manbo" : "missevan";
    assert.equal(metricFor(trendSnapshots, `${presentPlatform}_total_view_count`).toValue, missevan ?? manbo);
  }
  const missevan = makeTrend("missevan", 100, 150);
  const manbo = makeTrend("manbo", 900, null);
  const singlePlatformActor = { ...actor, workIds: { missevan: ["101"] } };
  assert.equal(metricFor({ missevan, manbo }, "combined_total_view_count", singlePlatformActor).toValue, null);
  const noManboHistory = { platform: "manbo", cvs: {} };
  assert.equal(metricFor({ missevan, manbo: noManboHistory }, "combined_total_view_count").toValue, null);
  assert.equal(metricFor({ missevan, manbo: noManboHistory }, "combined_total_view_count", singlePlatformActor).toValue, 150);

  const stale = { cvIdentityVersion: 1, publicationId: "old", missevan, manbo };
  const metric = metricFor(stale, "missevan_total_view_count");
  assert.deepEqual(metric.history.map(({ value }) => value), [100, null]);
  assert.equal(metric.toValue, null);
});

test("CV trend keeps historical points and leaves the current week blank if ranks cannot be read", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getCachedCvRankTrendResponse } = await import("./server.js");
  const cvName = "批次测试 CV";
  const cvKey = personKey(3);
  const date = "2026-11-20";
  const updatedAt = date + "T05:00:00Z";
  const catalog = [{ profileId: cvKey, cvKey, name: cvName, workIds: { missevan: ["101"] } }];
  const batch = {
    cvIdentityVersion: 1,
    publicationId: "new",
    missevan: { platform: "missevan", dates: ["2026-11-13", date], updated_at: updatedAt, cvs: {
      [cvKey]: { cvKey, samples: {
        "2026-11-13": { cvKey, metrics: { totalViewCount: 800 } },
        [date]: { cvKey, generated_at: updatedAt, publicationId: "old", metrics: { totalViewCount: 900 } },
      } },
    } },
    manbo: { platform: "manbo", updated_at: updatedAt, cvs: {} },
  };
  const options = { getCatalog: async () => catalog, getBatch: () => null, readTrend: async () => batch };
  const missing = await getCachedCvRankTrendResponse(cvName, cvKey, {
    ...options,
    readRanks: async () => { throw new Error("ranks unavailable"); },
  });
  const total = (response) => response.windows["3w"].metrics.find(({ key }) => key === "missevan_total_view_count");
  assert.equal(missing.success, true);
  assert.equal(missing.latestDate, date);
  assert.deepEqual(total(missing).history.map(({ value }) => value), [800, null]);
  assert.equal(total(missing).toValue, null);
  assert.equal(total(missing).delta, null);

  batch.missevan.cvs[cvKey].samples[date].publicationId = "new";
  const recovered = await getCachedCvRankTrendResponse(cvName, cvKey, {
    ...options,
    readRanks: async () => ({ response: { cvSummary: { date, updatedAt, publicationId: "new" } } }),
  });
  assert.deepEqual(total(recovered).history.map(({ value }) => value), [800, 900]);
  assert.equal(total(recovered).toValue, 900);
});

test("CV labor rankings preserve published groups and ranks and enrich playback from full trends", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const snapshot = {
    generated_at: "2026-11-06T00:00:00Z",
    publicationId: "labor-edition",
    seriesCountMeta: Object.fromEntries(["missevan", "manbo"].map((platform) => [platform, {
      generated_at: platform === "missevan" ? "2026-11-13T01:00:00Z" : "2026-11-13T02:00:00Z",
      sourceVersions: { info: "sha256:source", series: "sha256:group" },
    }])),
    seriesCountRankings: Object.fromEntries(["missevan", "manbo"].map((platform) => [platform,
      Array.from({ length: 31 }, (_, index) => ({
        cvName: index === 0 ? "勤劳CV" : `无播放CV${index}`, cvKey: personKey(index + 1), rank: index + 1, seriesCount: 2,
        works: [
          { seriesKey: "published", title: "上游系列", dramaIds: ["101", "102"] },
          { seriesKey: `${platform}:drama:103`, title: "数据不全系列", dramaIds: ["103", "104"] },
        ],
      })),
    ])),
  };
  const response = buildNormalizedRanksResponse({}, null, snapshot, {
    seriesIndex: new Map([["missevan:101", { seriesId: "different", seriesTitle: "新映射" }]]),
    cvWorkMetadata: { missevan: new Map([["103", { title: "库内独立作品", cover: "library.jpg", maincvs: [1], cvnames: { 1: "勤劳CV" } }]]) },
    cvTrendSnapshots: { publicationId: snapshot.publicationId, ...Object.fromEntries(["missevan", "manbo"].map((platform) => [platform, { updated_at: snapshot.generated_at, cvs: {
      [personKey(1)]: { samples: {
        "2026-10-30": { metrics: { totalViewCount: 100 } },
        "2026-11-06": { generated_at: snapshot.generated_at, publicationId: snapshot.publicationId, metrics: { totalViewCount: 200000000 } },
        "2026-11-13": { metrics: { totalViewCount: null } },
      }, works: [
        { dramaId: "101", title: "第一季", cover: "trend.jpg", viewCount: 30 },
        { dramaId: "102", title: "第二季", viewCount: 20 },
        { dramaId: "104", title: "有播放量的一季", viewCount: 1000 },
      ] },
    } }])) },
  });
  assert.equal(response.schemaVersion, 9);
  assert.equal(response.cvSummary.updatedAt, snapshot.generated_at);
  assert.equal(response.cvSummary.resourceUpdatedAt, snapshot.seriesCountMeta.manbo.generated_at);
  for (const platform of ["missevan", "manbo"]) {
    const rank = response.platforms[platform].categories.find((category) => category.key === "cv").ranks.at(-1);
    assert.equal(rank.key, "cv-series-count");
    assert.equal(rank.fetchedAt, snapshot.seriesCountMeta[platform].generated_at);
    assert.deepEqual(rank.sourceVersions, snapshot.seriesCountMeta[platform].sourceVersions);
    assert.equal(rank.items.length, 30);
    assert.deepEqual(rank.items.map((item) => item.rank), Array.from({ length: 30 }, (_, index) => index + 1));
    const first = rank.items[0];
    assert.equal(first.totalViewCount, 200000000);
    assert.equal(first.playbackDate, "2026-11-06");
    assert.equal(first.seriesCount, 2);
    assert.equal(first.workCount, 4);
    assert.equal(first.series[0].id, `${platform}:published`);
    assert.equal(first.series[0].works.length, 2);
    assert.equal(first.series[0].playCount, 50);
    assert.deepEqual(first.topSeries.map(({ title }) => title), ["上游系列"]);
    assert.equal(first.series[1].playCount, null);
    assert.equal(first.works[0].cover, "trend.jpg");
    assert.equal(rank.items[1].totalViewCount, null);
    assert.deepEqual(rank.items[1].topSeries, []);
    assert.equal("trendKind" in first, false);
    assert.equal(first.playbackDelta.delta, 199999900);
  }
  const work = response.platforms.missevan.categories[0].ranks[0].items[0].works[2];
  assert.equal(work.title, "库内独立作品");
  assert.equal(work.cover, "library.jpg");
  assert.deepEqual(work.mainCvs, ["勤劳CV"]);
});

test("CV labor ranks and shares retain every tied rank through 30 on both platforms", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator } = await import("./server.js");
  const { buildRanksShareTable } = await import("./src/app/ranksShare.js");
  const rows = [
    ...Array.from({ length: 29 }, (_, index) => ({ cvName: `CV${index + 1}`, rank: index + 1, seriesCount: 40 - index, works: [] })),
    ...["并列甲", "并列乙", "并列丙"].map((cvName) => ({ cvName, rank: 30, seriesCount: 10, works: [] })),
    { cvName: "第33名", rank: 33, seriesCount: 9, works: [] },
    ...[0, -1, 1.5, null, undefined, true, "bad"].map((rank) => ({ cvName: `无效${rank}`, rank, seriesCount: 1, works: [] })),
  ];
  const expected = rows.slice(0, 32);
  const response = buildNormalizedRanksResponse({}, null, {
    generated_at: "2026-11-13T00:00:00Z",
    seriesCountRankings: { missevan: rows, manbo: rows },
  });
  for (const platform of ["missevan", "manbo"]) {
    const rank = response.platforms[platform].categories.find((category) => category.key === "cv").ranks.at(-1);
    assert.equal(rank.items.length, 32);
    assert.deepEqual(rank.items.map((item) => [item.cvName, item.rank]), expected.map((item) => [item.cvName, item.rank]));
    const direct = buildRanksShareTable({ platform, categoryKey: "cv", rank: { key: "cv-series-count", items: rows } });
    const fromApi = buildRanksShareTable({ platform, categoryKey: "cv", rank });
    assert.deepEqual(fromApi.rows, direct.rows);
    assert.equal(fromApi.rows.length, 32);
    assert.deepEqual(fromApi.rows.slice(-3).map((row) => row.title), ["30. 并列甲", "30. 并列乙", "30. 并列丙"]);
    for (const key of ["cv", "cv-paid"]) {
      const other = buildRanksShareTable({ platform, categoryKey: "cv", rank: { key, items: rows } });
      assert.equal(other.rows.length, 30);
    }
  }
  // Old cached responses must not hide the additional ties after deployment.
  const truncated = structuredClone(response);
  truncated.platforms.missevan.categories[0].ranks.at(-1).items = truncated.platforms.missevan.categories[0].ranks.at(-1).items.slice(0, 30);
  assert.notEqual(getRanksResponseCacheValidator(response), getRanksResponseCacheValidator(truncated));
});

test("CV labor rank filtering preserves ties and upstream order without assigning new ranks", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const rows = [
    { cvName: "并列一", rank: 1, seriesCount: 20 },
    { cvName: "并列二", rank: 1, seriesCount: 20 },
    { cvName: "第三名", rank: 3, seriesCount: 19 },
    { cvName: "越界", rank: 31, seriesCount: 1 },
    { cvName: "第三十名", rank: "30", seriesCount: 2 },
  ];
  const response = buildNormalizedRanksResponse({}, null, { seriesCountRankings: { missevan: rows } });
  const items = response.platforms.missevan.categories[0].ranks.at(-1).items;
  assert.deepEqual(items.map((item) => item.rank), [1, 1, 3, 30]);
  assert.deepEqual(items.map((item) => item.cvName), ["并列一", "并列二", "第三名", "第三十名"]);
});

test("labor ties use descending playback consistently in API and shares without changing ranks", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator } = await import("./server.js");
  const { buildRanksShareTable } = await import("./src/app/ranksShare.js");
  const entries = [
    ["第一名", 1, 1], ["缺失甲", 2, null], ["零播放", 2, 0], ["低播放", 2, 100],
    ["高播放甲", 2, 500], ["高播放乙", 2, 500], ["缺失乙", 2, NaN], ["第八名", 8, 2000],
  ];
  const rows = entries.map(([cvName, rank, totalViewCount]) => ({ cvName, rank, totalViewCount, seriesCount: 10, works: [] }));
  const original = rows.map((item) => item.cvName);
  const platforms = ["missevan", "manbo"];
  const rankedRows = rows.map((item, index) => ({ ...item, cvKey: personKey(index + 1), works: [{ seriesKey: "series", dramaIds: ["101"] }] }));
  const cvSnapshot = { generated_at: "2026-11-13T00:00:00Z", publicationId: "edition",
    seriesCountRankings: Object.fromEntries(platforms.map((platform) => [platform, rankedRows])),
  };
  const options = { cvTrendSnapshots: { publicationId: cvSnapshot.publicationId,
    ...Object.fromEntries(platforms.map((platform) => [platform, {
      cvs: Object.fromEntries(rankedRows.map((item) => [item.cvKey, { samples: {
        "2026-11-13": { generated_at: cvSnapshot.generated_at, publicationId: cvSnapshot.publicationId, metrics: { totalViewCount: item.totalViewCount } },
      } }])),
    }])),
  } };
  const response = buildNormalizedRanksResponse({}, null, cvSnapshot, options);
  const expected = ["第一名", "高播放甲", "高播放乙", "低播放", "零播放", "缺失甲", "缺失乙", "第八名"];
  for (const platform of platforms) {
    const rank = response.platforms[platform].categories[0].ranks.at(-1);
    assert.deepEqual(rank.items.map((item) => item.cvName), expected);
    assert.deepEqual(rank.items.map((item) => item.rank), [1, 2, 2, 2, 2, 2, 2, 8]);
    const shared = buildRanksShareTable({ platform, categoryKey: "cv", rank: { key: "cv-series-count", items: rows } });
    const fromApi = buildRanksShareTable({ platform, categoryKey: "cv", rank });
    assert.deepEqual(shared.rows, fromApi.rows);
    assert.deepEqual(shared.rows.map((row) => row.title), expected.map((name) => `${name === "第一名" ? 1 : name === "第八名" ? 8 : 2}. ${name}`));
    for (const key of ["cv", "cv-paid"]) {
      const unchanged = buildRanksShareTable({ platform, categoryKey: "cv", rank: { key, items: rows } });
      assert.deepEqual(unchanged.rows.map((row) => row.title), rows.map((item) => `${item.rank}. ${item.cvName}`));
    }
  }
  assert.deepEqual(rows.map((item) => item.cvName), original);
  const unsorted = structuredClone(response);
  unsorted.platforms.missevan.categories[0].ranks.at(-1).items.reverse();
  assert.notEqual(getRanksResponseCacheValidator(response), getRanksResponseCacheValidator(unsorted));
});

test("CV labor versions affect response validators without changing playback timestamps", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator } = await import("./server.js");
  const base = { generated_at: "2026-11-06T00:00:00Z", rankings: { missevan: [{ cvName: "原CV", totalViewCount: 500 }] } };
  const build = (meta) => buildNormalizedRanksResponse({}, null, { ...base, seriesCountMeta: meta });
  const old = build({});
  const newer = build({ missevan: { generated_at: "2026-11-13T00:00:00Z", sourceVersions: { info: "a" } } });
  const changed = build({ missevan: { generated_at: "2026-11-13T00:00:00Z", sourceVersions: { info: "b" } } });
  assert.notEqual(getRanksResponseCacheValidator(old), getRanksResponseCacheValidator(newer));
  assert.notEqual(getRanksResponseCacheValidator(newer), getRanksResponseCacheValidator(changed));
  assert.equal(newer.cvSummary.updatedAt, base.generated_at);
  assert.deepEqual(old.platforms.missevan.categories[0].ranks[0], newer.platforms.missevan.categories[0].ranks[0]);
  assert.equal(old.platforms.missevan.categories[0].ranks.at(-1).items.length, 0);
  assert.equal(old.platforms.missevan.categories[0].ranks.at(-1).fetchedAt, "");
});

test("CV labor validators include enriched content even when published versions and ordering do not change", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator } = await import("./server.js");
  for (const platform of ["missevan", "manbo"]) {
    const snapshot = {
      generated_at: "2026-11-06T00:00:00Z", publicationId: "edition",
      seriesCountMeta: { [platform]: { generated_at: "2026-11-13T00:00:00Z", sourceVersions: { info: "same-version" } } },
      rankings: { [platform]: [{ cvName: "原总榜CV", totalViewCount: 999, works: [] }] },
      paidRankings: { [platform]: [{ cvName: "原付费榜CV", totalViewCount: 888, works: [] }] },
      seriesCountRankings: { [platform]: [{ cvName: "补全CV", cvKey: personKey(1), rank: 1, seriesCount: 1,
        works: [{ seriesKey: "series", title: "系列名称", dramaIds: ["101"] }] }] },
    };
    const build = (record, metadata) => buildNormalizedRanksResponse({}, null, snapshot, {
      cvTrendSnapshots: { publicationId: snapshot.publicationId, [platform]: {
        updated_at: snapshot.generated_at,
        cvs: { [personKey(1)]: record && { ...record, samples: { "2026-11-06": {
          ...record.samples?.["2026-11-06"], generated_at: snapshot.generated_at, publicationId: snapshot.publicationId,
        } } } },
      } },
      cvWorkMetadata: { [platform]: new Map([["101", metadata]]) },
    });
    const baseline = build(null);
    const validator = getRanksResponseCacheValidator(baseline);
    const recoveries = {
      playback: { works: [{ dramaId: "101" }], samples: { "2026-11-06": { metrics: { totalViewCount: 123456 } } } },
      title: { works: [{ dramaId: "101", title: "恢复的作品标题" }] },
      cover: { works: [{ dramaId: "101", cover: "https://example.com/cover.jpg" }] },
      workPlayback: { works: [{ dramaId: "101", viewCount: 345 }] },
      mainCvs: { works: [{ dramaId: "101", mainCvs: ["补全CV"] }] },
      paid: { works: [{ dramaId: "101", isPaid: true }] },
      avatar: { works: [{ dramaId: "101" }], avatar: "https://example.com/avatar.jpg" },
    };
    for (const [field, record] of Object.entries(recoveries)) {
      const recovered = build(record);
      assert.deepEqual(recovered.cvSummary, baseline.cvSummary);
      assert.notEqual(getRanksResponseCacheValidator(recovered), validator, `${platform}: ${field}`);
      assert.equal(getRanksResponseCacheValidator(build(structuredClone(record))), getRanksResponseCacheValidator(recovered));
      const ranks = (response) => response.platforms[platform].categories.find(({ key }) => key === "cv").ranks;
      assert.deepEqual(ranks(recovered).slice(0, 2), ranks(baseline).slice(0, 2));
      assert.deepEqual(ranks(recovered).at(-1).items.map(({ cvName, rank }) => [cvName, rank]), [["补全CV", 1]]);
    }
    for (const metadata of [{ title: "库内作品标题" }, { cover: "https://example.com/library.jpg" }]) {
      assert.notEqual(getRanksResponseCacheValidator(build(null, metadata)), validator, `${platform}: library recovery`);
    }
  }
});

test("cached CV ranks refresh once when only labor generation time advances", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getCachedRanksResponse, __setRanksCacheForTest, __getRanksCacheForTest } = await import("./server.js");
  const saved = __getRanksCacheForTest();
  const now = Date.parse("2026-11-13T02:00:00Z");
  const normalTime = new Date(now).toISOString();
  let version = "2026-11-12T01:00:00Z";
  let cvReads = 0;
  const options = {
    now,
    readNormalRanksBundle: async () => ({ snapshot: { _meta: { updated_at: normalTime } }, updatedAt: normalTime }),
    readCvRanksBundle: async () => {
      cvReads++;
      return { cvSnapshot: { generated_at: "2026-11-06T00:00:00Z", seriesCountMeta: { missevan: { generated_at: version } } }, updatedAt: version };
    },
    readGrowthRanksBundle: async () => ({}),
    readRanksMeta: async () => ({ normal: { updatedAt: normalTime }, cv: { updatedAt: version } }),
  };
  try {
    __setRanksCacheForTest({ response: null, loadPromise: null, meta: null, metaLoadedAt: 0 });
    await getCachedRanksResponse(options);
    version = "2026-11-13T01:00:00Z";
    __setRanksCacheForTest({ metaLoadedAt: 0 });
    const refreshed = await getCachedRanksResponse({ ...options, now: now + 1000 });
    assert.equal(cvReads, 2);
    assert.equal(refreshed.response.cvSummary.updatedAt, "2026-11-06T00:00:00Z");
    assert.equal(__getRanksCacheForTest().cvUpdatedAt, version);
    __setRanksCacheForTest({ metaLoadedAt: 0 });
    await getCachedRanksResponse({ ...options, now: now + 2000 });
    assert.equal(cvReads, 2);
  } finally {
    __setRanksCacheForTest({ ...saved, loadPromise: null, metaLoadedAt: 0 });
  }
});

test("ongoing new-drama month uses the Beijing calendar boundary", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getBeijingYearMonth } = await import("./server.js");

  assert.equal(getBeijingYearMonth("2026-06-30T15:59:59.999Z"), "2026.06");
  assert.equal(getBeijingYearMonth("2026-06-30T16:00:00.000Z"), "2026.07");
  assert.equal(getBeijingYearMonth("2026-12-31T16:00:00.000Z"), "2027.01");
});

test("cold ranks batch parser tolerates malformed optional JSON only when requested", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { parseRanksBatchJson } = await import("./server.js");

  assert.equal(parseRanksBatchJson("{broken", null, { tolerateError: true }), null);
  assert.throws(() => parseRanksBatchJson("{broken"), SyntaxError);
});

test("CV v3 reconstruction keeps platform shells and discards mismatched record and sample keys", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildCvRankTrendV3Snapshots } = await import("./server.js");
  const cvKey = personKey(1);
  const meta = { version: 3, cvIdentityVersion: 1, kind: "cv", platforms: {
    missevan: { updated_at: "2026-07-10" }, manbo: { updated_at: "2026-07-10" },
  } };
  const snapshots = buildCvRankTrendV3Snapshots([
    JSON.stringify(meta),
    JSON.stringify({ version: 3, cvKey, cvName: "测试CV", samples: {
      "2026-07-03": { cvKey: personKey(2), metrics: { totalViewCount: 100 } },
      "2026-07-10": { cvKey, metrics: { totalViewCount: 10 } },
    } }),
    JSON.stringify({ version: 3, cvKey: personKey(2), cvName: "测试CV", samples: {} }),
  ], [cvKey]);
  assert.deepEqual([...snapshots.requestedKeys], [cvKey]);
  assert.deepEqual(Object.keys(snapshots.missevan.cvs[cvKey].samples), ["2026-07-10"]);
  assert.deepEqual(snapshots.manbo.cvs, {});
  assert.equal(buildCvRankTrendV3Snapshots([JSON.stringify({ ...meta, cvIdentityVersion: undefined }), null, null], [cvKey]), null);
});

test("rank response appends normalized CV ranks per platform", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");

  const snapshot = {
    _meta: { updated_at: "2026-06-10T08:00:00+00:00" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const cvSnapshot = {
    version: 2,
    date: "2026-06-10",
    generated_at: "2026-06-10T09:30:00+00:00",
    missevanDramaCount: 842,
    manboDramaCount: 331,
    rankings: {
      missevan: [
        {
          cvName: "路知行",
          avatar: "https://avatar.test/missevan.jpg",
          totalViewCount: 1188561622,
          rank: 1,
          workCount: 2,
          works: [
            {
              platform: "missevan",
              dramaId: "22602",
              title: "魔道祖师 第三季",
              cover: "https://cover.test/missevan.jpg",
              mainCvs: ["路知行", "魏超"],
              viewCount: 295782463,
            },
          ],
        },
      ],
      manbo: [
        {
          cvName: "张福正",
          avatar: "https://avatar.test/manbo.jpg",
          totalViewCount: 248362571,
          rank: 1,
          works: [
            {
              platform: "manbo",
              dramaId: "1697533863498088523",
              title: "人鱼陷落·第一季",
              cover: "https://cover.test/manbo.jpg",
              mainCvs: ["张福正", "马正阳"],
              viewCount: 58396828,
            },
          ],
        },
      ],
    },
  };

  const response = buildNormalizedRanksResponse(snapshot, null, cvSnapshot, {
    meta: {
      normal: {
        updatedAt: "2026-06-10T08:00:00+00:00",
        publishedAt: "2026-06-10T08:05:00+00:00",
      },
      cv: {
        updatedAt: "2026-06-10T09:30:00+00:00",
        publishedAt: "2026-06-10T09:35:00+00:00",
      },
    },
  });

  assert.equal(response.schemaVersion, 9);
  assert.deepEqual(response.meta, {
    normal: { publishedAt: "2026-06-10T08:05:00+00:00" },
    cv: { publishedAt: "2026-06-10T09:35:00+00:00" },
    growth: { publishedAt: "" },
  });
  assert.deepEqual(response.cvSummary, {
    updatedAt: "2026-06-10T09:30:00+00:00",
    resourceUpdatedAt: "2026-06-10T09:30:00+00:00",
    seriesCountMeta: {},
    missevanDramaCount: 842,
    manboDramaCount: 331,
    seriesMappingVersion: response.cvSummary.seriesMappingVersion,
  });
  assert.match(response.cvSummary.seriesMappingVersion, /^[a-f0-9]{64}$/);

  const missevanCvCategory = response.platforms.missevan.categories.find((category) => category.key === "cv");
  assert.equal(missevanCvCategory.label, "CV榜");
  assert.equal(missevanCvCategory.ranks[0].fetchedAt, "2026-06-10T09:30:00+00:00");
  assert.equal(missevanCvCategory.ranks[0].items[0].cvName, "路知行");
  assert.equal(missevanCvCategory.ranks[0].items[0].workCount, 2);
  assert.equal(missevanCvCategory.ranks[0].items[0].topWorks[0].title, "魔道祖师 第三季");
  assert.equal(missevanCvCategory.ranks[0].items[0].works[0].dramaId, "22602");

  const manboCvCategory = response.platforms.manbo.categories.find((category) => category.key === "cv");
  assert.equal(manboCvCategory.ranks[0].items[0].works[0].platform, "manbo");
});

test("rank response exposes CV total and paid ranks with playback deltas", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");

  const snapshot = {
    _meta: { updated_at: "2026-06-19T08:00:00+00:00" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const cvSnapshot = {
    generated_at: "2026-06-19T04:04:53+00:00",
    publicationId: "platform-edition",
    rankings: {
      missevan: [
        {
          cvName: "路知行", cvKey: personKey(1),
          totalViewCount: 1190603800,
          rank: 1,
          works: [{ dramaId: "22602", title: "魔道祖师 第三季", viewCount: 295982382 }],
        },
      ],
    },
    paidRankings: {
      missevan: [
        {
          cvName: "路知行", cvKey: personKey(1),
          totalViewCount: 1183878183,
          rank: 1,
          works: [{ dramaId: "22602", title: "魔道祖师 第三季", viewCount: 295982382, isPaid: true }],
        },
      ],
    },
  };
  const cvTrendSnapshots = {
    publicationId: cvSnapshot.publicationId,
    missevan: {
      platform: "missevan",
      dates: ["2026-06-13"],
      cvs: {
        [personKey(1)]: {
          cvName: "路知行", cvKey: personKey(1),
          works: [{ dramaId: "22602" }],
          samples: {
            "2026-06-13": {
              generated_at: "2026-06-13T02:38:36+00:00",
              metrics: {
                totalViewCount: 1189097577,
              },
              ranks: {
                total: 1,
              },
            },
            "2026-06-19": {
              generated_at: cvSnapshot.generated_at,
              publicationId: cvSnapshot.publicationId,
              metrics: {
                totalViewCount: 1190000000,
              },
              ranks: {
                total: 1,
              },
            },
          },
        },
      },
    },
  };

  const response = buildNormalizedRanksResponse(snapshot, null, cvSnapshot, {
    cvTrendSnapshots,
  });
  const cvCategory = response.platforms.missevan.categories.find((category) => category.key === "cv");

  assert.deepEqual(
    cvCategory.ranks.map((rank) => [rank.key, rank.label, rank.name]),
    [
      ["cv", "总榜", "CV总榜"],
      ["cv-paid", "付费榜", "CV付费榜"],
      ["cv-series-count", "勤劳榜", "CV勤劳榜"],
    ]
  );
  assert.equal(cvCategory.ranks[0].items[0].trendKind, "cv");
  assert.equal(cvCategory.ranks[0].items[0].trendScope, "total");
  assert.equal(cvCategory.ranks[0].items[0].playbackDelta.available, true);
  assert.equal(cvCategory.ranks[0].items[0].playbackDelta.delta, 902423);
  assert.equal(cvCategory.ranks[0].items[0].totalViewCount, 1190603800);
  assert.equal(cvCategory.ranks[1].items[0].trendKind, "cv");
  assert.equal(cvCategory.ranks[1].items[0].trendScope, "paid");
  assert.equal(cvCategory.ranks[1].items[0].playbackDelta.available, false);
  assert.equal(cvCategory.ranks[1].items[0].playbackDelta.delta, null);
});

test("rank response inserts weekly growth ranks before CV with periods and string ids", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const snapshot = {
    _meta: { updated_at: "2026-08-31T08:00:00+00:00" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const cvSnapshot = {
    generated_at: "2026-09-03T04:00:00+00:00",
    missevanDramaCount: 842,
    manboDramaCount: 331,
    rankings: {
      missevan: [{ cvName: "甲", rank: 1, works: [] }],
      manbo: [{ cvName: "乙", rank: 1, works: [] }],
    },
  };
  const growthSnapshot = {
    version: 1,
    kind: "weeklyViewGrowth",
    date: "2026-09-03",
    generated_at: "2026-09-03T05:00:00+00:00",
    missevanDramaCount: 901,
    manboDramaCount: 402,
    statisticsPeriods: {
      weekly: {
        missevan: { startDate: "2026-08-27", endDate: "2026-09-03" },
        manbo: { startDate: "2026-08-27", endDate: "2026-09-03" },
      },
      fourWeek: {
        missevan: { startDate: "2026-08-06", endDate: "2026-09-03" },
        manbo: { startDate: "2026-08-06", endDate: "2026-09-03" },
      },
    },
    rankings: {
      weekly: {
        missevan: [{ rank: 1, platform: "missevan", dramaId: "22602", title: "猫耳测试剧", viewCount: 295782463, viewCountIncrease: 123456, mainCvs: ["甲", "乙"], catalogName: "广播剧", payStatus: "付费", createTime: "2024-01-02" }],
        manbo: [{ rank: 1, platform: "manbo", dramaId: "1697533863498088523", title: "漫播测试剧", viewCount: 58396828, viewCountIncrease: 654321, mainCvs: ["乙"], catalogName: "有声书", payStatus: "会员", createTime: "2025-02-03" }],
      },
      fourWeek: {
        missevan: [],
        manbo: [],
      },
    },
  };

  const response = buildNormalizedRanksResponse(
    snapshot,
    null,
    cvSnapshot,
    {
      meta: {
        cv: {
          resources: {
            "ranks:cv:latest": { updatedAt: "cv-version", publishedAt: "cv-published" },
          },
        },
        watchcountGrowth: {
          updatedAt: "growth-version",
          publishedAt: "growth-published",
          resources: {
            "ranks:weekly-growth:latest": { updatedAt: "growth-version", publishedAt: "growth-published" },
          },
        },
      },
    },
    growthSnapshot,
    {
      missevan: { "22602": "https://cover.test/missevan.jpg" },
      manbo: { "1697533863498088523": "https://cover.test/manbo.jpg" },
    }
  );

  assert.deepEqual(response.growthSummary, {
    updatedAt: "2026-09-03T05:00:00+00:00",
    date: "2026-09-03",
    missevanDramaCount: 901,
    manboDramaCount: 402,
  });
  assert.equal(response.meta.growth.publishedAt, "growth-published");
  assert.equal(response.meta.cv.publishedAt, "cv-published");
  for (const platform of ["missevan", "manbo"]) {
    assert.deepEqual(
      response.platforms[platform].categories.map((category) => category.key),
      ["growth", "cv"]
    );
    const growth = response.platforms[platform].categories[0];
    assert.equal(growth.label, "飙升榜");
    assert.deepEqual(growth.ranks.map((rank) => [rank.key, rank.label, rank.name]), [
      ["growth_weekly", "周榜", "7日飙升榜"],
      ["growth_monthly", "月榜", "4周飙升榜"],
    ]);
    assert.deepEqual(growth.ranks[0].statisticsPeriod, {
      startDate: "2026-08-27",
      endDate: "2026-09-03",
    });
  }
  const missevanItem = response.platforms.missevan.categories[0].ranks[0].items[0];
  assert.equal(missevanItem.id, "22602");
  assert.equal(missevanItem.cover, "https://cover.test/missevan.jpg");
  assert.equal(missevanItem.view_count_increase, 123456);
  assert.equal(missevanItem.main_cv_text, "主要CV：甲，乙");
  assert.equal(missevanItem.payment_label, "付费");
  assert.equal(missevanItem.create_time, "2024-01-02");
  const manboItem = response.platforms.manbo.categories[0].ranks[0].items[0];
  assert.equal(manboItem.id, "1697533863498088523");
  assert.equal(typeof manboItem.id, "string");
  assert.equal(manboItem.content_type_label, "有声剧");

  const growthWithoutMissevanCount = { ...growthSnapshot };
  delete growthWithoutMissevanCount.missevanDramaCount;
  const responseWithoutGrowthCounts = buildNormalizedRanksResponse(
    snapshot,
    null,
    cvSnapshot,
    {},
    { ...growthWithoutMissevanCount, manboDramaCount: null }
  );
  assert.equal(responseWithoutGrowthCounts.growthSummary.missevanDramaCount, null);
  assert.equal(responseWithoutGrowthCounts.growthSummary.manboDramaCount, null);
});

test("CV platform exposes published scopes, mixed releases, and missing snapshot groups", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator, buildRanksMetaRefreshDecision } = await import("./server.js");
  const generated_at = "2026-11-20T05:18:15Z";
  const works = [
    { platform: "missevan", dramaId: "101", title: "猫耳版", viewCount: 200 },
    { platform: "manbo", dramaId: "101", title: "漫播版", viewCount: 300 },
  ];
  const actor = { rank: 1, cvName: "CV甲", cvKey: personKey(1), totalViewCount: 500, works };
  const pair = { rank: 1, cvs: [{ cvName: "CV甲" }, { cvName: "CV乙" }], workCount: 4, totalViewCount: 500 };
  const v4 = {
    version: 4, generated_at, publicationId: "original-edition",
    rankings: { missevan: [{ ...actor, works: works.slice(0, 1) }], combined: [actor] },
    paidRankings: { combined: [] },
    seriesCountRankings: { combined: [{
      rank: 1, cvName: "CV甲", cvKey: personKey(1), seriesCount: 1,
      works: [{ seriesKey: "shared", title: "同一系列", dramaIds: { missevan: ["101"], manbo: ["101"] } }],
    }] },
    partnerRankings: {
      workCount: [{ ...pair, works: [
        { seriesKey: "unmeasured", title: "未记录播放量", releases: [{ ...works[0], dramaId: "11", viewCount: null }] },
        { seriesKey: "zero", title: "零播放", releases: [{ ...works[0], dramaId: "12", viewCount: 0 }] },
        { seriesKey: "shared", title: "同一系列", releases: works },
      ] }],
      viewCount: [],
    },
  };
  const response = buildNormalizedRanksResponse({}, null, v4);
  const [total, paid, labor, partner] = response.platforms.cv.categories;
  assert.deepEqual(total.ranks.map(({ label }) => label), ["合计", "猫耳", "漫播"]);
  assert.deepEqual(partner.ranks.map(({ label }) => label), ["次数", "播放"]);
  assert.deepEqual(response.platforms.cv.categories.map(({ key, ranks }) => [key, ranks.map((rank) => rank.key)]), [
    ["total", ["combined", "missevan", "manbo"]], ["paid", ["combined", "missevan", "manbo"]],
    ["labor", ["combined", "missevan", "manbo"]], ["partner", ["workCount", "viewCount"]],
  ]);
  assert.deepEqual(response.platforms.cv.categories.map(({ ranks }) => ranks.map(({ name }) => name)), [
    ["播放总榜", "猫耳播放榜", "漫播播放榜"],
    ["付费总榜", "猫耳付费榜", "漫播付费榜"],
    ["勤劳总榜", "猫耳勤劳榜", "漫播勤劳榜"],
    ["搭档次数榜", "搭档播放榜"],
  ]);
  assert.deepEqual(total.ranks[0].items[0].works.map((work) => work.platform), ["missevan", "manbo"]);
  assert.equal(total.ranks[0].items[0].playbackDelta.available, false);
  assert.equal(total.ranks[1].items[0].cvName, "CV甲");
  assert.equal(response.platforms.missevan.categories.find((category) => category.key === "cv").ranks[0].key, "cv");
  assert.equal(paid.ranks[0].available, true);
  assert.equal(paid.ranks[1].available, false);
  assert.equal(labor.ranks[0].items[0].totalViewCount, null);
  assert.deepEqual(labor.ranks[0].items[0].series.map((series) => [series.id, series.works.length, series.playCount]), [["shared", 2, null]]);
  assert.deepEqual(partner.ranks[0].items[0].series.map((series) => [series.id, series.works.length, series.playCount]), [["shared", 2, 500], ["zero", 1, 0], ["unmeasured", 1, null]]);
  assert.equal(partner.ranks[0].items[0].workCount, 4);
  assert.deepEqual(partner.ranks[0].items[0].series[0].works.map((work) => work.viewCount), [300, 200]);

  const date = generated_at.slice(0, 10);
  const trendRecord = (work, sampledAt = generated_at) => ({
    works: [work],
    samples: { [date]: { generated_at: sampledAt, publicationId: v4.publicationId, metrics: { totalViewCount: work.viewCount } } },
  });
  const trend = {
    cvIdentityVersion: 1, publicationId: v4.publicationId,
    missevan: { updated_at: generated_at, cvs: { [personKey(1)]: trendRecord(works[0]) } },
    manbo: { updated_at: generated_at, cvs: { [personKey(1)]: trendRecord(works[1]) } },
  };
  const combined = v4.seriesCountRankings.combined;
  combined[0].works.unshift({ seriesKey: "incomplete", title: "数据缺失系列", dramaIds: { missevan: ["101", "102"] } });
  combined.push({
    rank: 2, cvName: "CV乙", cvKey: personKey(2), seriesCount: 1,
    works: [{ seriesKey: "single", title: "独立作品", dramaIds: { manbo: ["201"] } }],
  });
  trend.manbo.cvs[personKey(2)] = trendRecord({ dramaId: "201", viewCount: 130 });
  trend.missevan.cvs[personKey(2)] = trendRecord({ dramaId: "301", viewCount: 1000 });
  trend.manbo.cvs[personKey(2)].samples["2026-11-13"] = { metrics: { totalViewCount: 100 } };
  trend.missevan.cvs[personKey(2)].samples["2026-11-13"] = { metrics: { totalViewCount: 950 } };
  for (const [platform, total, paid] of [["missevan", 150, 40], ["manbo", 200, 60]]) {
    trend[platform].cvs[personKey(1)].samples[date].metrics.paidViewCount = paid + 40;
    trend[platform].cvs[personKey(1)].samples["2026-11-13"] = {
      generated_at: "2026-11-13T05:18:15Z",
      metrics: { totalViewCount: total, paidViewCount: paid },
    };
  }
  v4.paidRankings.combined.push({ ...actor, totalViewCount: 180 });
  v4.partnerRankings.workCount.unshift({
    ...pair, totalViewCount: 250,
    cvs: [{ cvName: "CV丙" }, { cvName: "CV丁" }],
    works: [{ seriesKey: "alternate", title: "另一系列", releases: works }],
  });
  const enriched = buildNormalizedRanksResponse({}, null, v4, { cvTrendSnapshots: trend });
  const [both, single] = enriched.platforms.cv.categories[2].ranks[0].items;
  assert.equal(enriched.platforms.cv.categories[0].ranks[0].items[0].playbackDelta.delta, 150);
  assert.equal(enriched.platforms.cv.categories[1].ranks[0].items[0].playbackDelta.delta, 80);
  assert.equal(both.playbackDelta.delta, 150);
  assert.equal(both.playbackPlatform, "combined");
  assert.equal(single.playbackPlatform, "manbo");
  assert.equal(single.playbackDelta.delta, 30);
  assert.equal(single.playbackDelta.toValue, single.totalViewCount);
  assert.deepEqual(enriched.platforms.cv.categories[3].ranks[0].items.map(({ rank, totalViewCount }) => [rank, totalViewCount]), [
    [1, 500], [1, 250],
  ]);
  assert.equal(both.totalViewCount, 500);
  assert.equal(single.totalViewCount, 130);
  assert.deepEqual(both.series[0].works.map((work) => [work.platform, work.dramaId, work.viewCount]), [
    ["manbo", "101", 300], ["missevan", "101", 200],
  ]);
  assert.equal(both.series[1].playCount, null);
  assert.deepEqual(both.topSeries.map((series) => series.id), ["shared"]);
  assert.notEqual(getRanksResponseCacheValidator(response), getRanksResponseCacheValidator(enriched));

  const republished = { ...v4, publicationId: "replacement-edition" };
  const readEdition = (snapshot, cvTrendSnapshots) => buildNormalizedRanksResponse({}, null, snapshot, { cvTrendSnapshots });
  const weekly = (snapshot) => snapshot.platforms.cv.categories[0].ranks[0].items[0].playbackDelta;
  const editionTrend = structuredClone(trend);
  assert.equal(weekly(readEdition(republished, editionTrend)).available, false);
  editionTrend.publicationId = republished.publicationId;
  editionTrend.missevan.cvs[personKey(1)].samples[date].publicationId = republished.publicationId;
  assert.equal(weekly(readEdition(republished, editionTrend)).available, false);
  editionTrend.manbo.cvs[personKey(1)].samples[date].publicationId = republished.publicationId;
  editionTrend.manbo.cvs[personKey(1)].samples[date].metrics.totalViewCount = 340;
  const updatedEdition = readEdition(republished, editionTrend);
  assert.equal(weekly(updatedEdition).delta, 190);
  assert.notEqual(getRanksResponseCacheValidator(enriched), getRanksResponseCacheValidator(updatedEdition));
  const unmarked = readEdition({ ...v4, publicationId: undefined }, { ...trend, publicationId: undefined });
  assert.equal(weekly(unmarked).available, false);
  assert.equal(unmarked.platforms.cv.categories[2].ranks[0].items[0].totalViewCount, null);

  trend.manbo.cvs[personKey(1)] = trendRecord(works[1], "2026-11-20T01:00:00Z");
  const stale = buildNormalizedRanksResponse({}, null, v4, { cvTrendSnapshots: trend });
  assert.equal(stale.platforms.cv.categories[2].ranks[0].items[0].totalViewCount, null);
  assert.deepEqual(stale.platforms.cv.categories[2].ranks[0].items[0].topSeries, []);

  const older = buildNormalizedRanksResponse({}, null, { ...v4, partnerRankings: undefined });
  assert.equal(older.platforms.cv.categories[3].ranks[0].available, false);
  assert.notEqual(getRanksResponseCacheValidator(older), getRanksResponseCacheValidator(response));
  const sameDateMeta = { cv: { resources: { "ranks:cv:latest": { updatedAt: generated_at, contentSha1: "new-hash" } } } };
  assert.equal(buildRanksMetaRefreshDecision({ cvUpdatedAt: generated_at, cvContentSha1: "old-hash" }, sameDateMeta).refreshCv, true);
  assert.equal(buildRanksMetaRefreshDecision({ cvUpdatedAt: generated_at, cvContentSha1: "new-hash" }, sameDateMeta).refreshCv, false);
  const currentCv = { cvUpdatedAt: generated_at, cvContentSha1: "new-hash" };
  sameDateMeta.cv.resources["ranks:trend:cv:v2"] = { updatedAt: generated_at, contentSha1: "ignored-v2-hash" };
  assert.equal(buildRanksMetaRefreshDecision(currentCv, sameDateMeta).refreshCv, false);
  sameDateMeta.cv.resources["ranks:trend:cv:v3"] = { updatedAt: generated_at, contentSha1: "new-trend-hash" };
  assert.equal(buildRanksMetaRefreshDecision({ ...currentCv, cvTrendContentSha1: "old-trend-hash" }, sameDateMeta).refreshCv, true);
  assert.equal(buildRanksMetaRefreshDecision({ ...currentCv, cvTrendContentSha1: "new-trend-hash" }, sameDateMeta).refreshCv, false);
});

test("CV ranks use the stable key across renames and never match a namesake or stale labor sample", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const key = personKey(1);
  const cvName = "同名CV";
  const publicationId = "edition";
  const date = "2026-11-20";
  const generated_at = date + "T05:00:00Z";
  const rows = [key, personKey(2), undefined].map((cvKey, index) => ({
    cvKey, cvName, rank: index + 1, totalViewCount: 500,
    works: [{ platform: "missevan", dramaId: "101", title: "同剧" }],
  }));
  const rankData = { date, publicationId, generated_at,
    rankings: { missevan: rows },
    seriesCountRankings: { missevan: rows.map((row) => ({
      ...row, seriesCount: 1, works: [{ seriesKey: "series", title: "同剧", dramaIds: ["101"] }],
    })) },
  };
  const trend = { cvIdentityVersion: 1, publicationId, missevan: {
    updated_at: generated_at, cvs: { [key]: { cvName: "旧艺名", samples: {
      "2026-11-13": { cvKey: key, metrics: { totalViewCount: 80 } },
      [date]: { cvKey: key, generated_at, publicationId, metrics: { totalViewCount: 100 } },
    } } },
  } };
  const build = () => buildNormalizedRanksResponse({}, null, rankData, { cvTrendSnapshots: trend }).platforms.cv.categories;
  const [total, , labor] = build();
  assert.deepEqual(total.ranks[1].items.map((item) => item.playbackDelta.delta), [20, null, null]);
  assert.deepEqual(labor.ranks[1].items.map((item) => item.totalViewCount), [100, null, null]);
  trend.missevan.cvs[key].samples[date].publicationId = "stale-edition";
  const [staleTotal, , staleLabor] = build();
  assert.deepEqual(staleTotal.ranks[1].items.map((item) => item.playbackDelta.delta), [null, null, null]);
  assert.deepEqual(staleLabor.ranks[1].items.map((item) => item.totalViewCount), [null, null, null]);
});

test("all three CV labor boards sort tied ranks by total playback without renumbering", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const generated_at = "2026-11-20T05:00:00Z";
  const date = "2026-11-20";
  const names = ["未记录", "较少", "较多", "下一名"];
  const makeRows = (scope) => names.map((cvName, index) => ({
    cvName, cvKey: personKey(index + 1), rank: index === 3 ? 4 : 1, seriesCount: index === 3 ? 1 : 2,
    works: [{
      seriesKey: "series", title: "系列",
      dramaIds: scope === "combined" ? { missevan: ["101"], manbo: ["101"] } : ["101"],
    }],
  }));
  const cvSnapshot = {
    generated_at, date, publicationId: "edition",
    seriesCountRankings: Object.fromEntries(["combined", "missevan", "manbo"].map((scope) => [scope, makeRows(scope)])),
  };
  const cvTrendSnapshots = { publicationId: cvSnapshot.publicationId, ...Object.fromEntries(["missevan", "manbo"].map((platform) => [platform, {
    updated_at: generated_at,
    cvs: Object.fromEntries(names.slice(1).map((name, index) => [personKey(index + 2), {
      works: [{ dramaId: "101" }],
      samples: { [date]: { generated_at, publicationId: cvSnapshot.publicationId, metrics: { totalViewCount: [0, 200, 999][index] } } },
    }])),
  }])) };
  const response = buildNormalizedRanksResponse({}, null, cvSnapshot, { cvTrendSnapshots });
  const board = response.platforms.cv.categories.find((category) => category.key === "labor");
  for (const rank of board.ranks) {
    assert.deepEqual(rank.items.map(({ cvName, rank }) => [cvName, rank]), [
      ["较多", 1], ["较少", 1], ["未记录", 1], ["下一名", 4],
    ]);
  }
});

test("rank response keeps ordinary ranks when CV snapshot is unavailable", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");

  const response = buildNormalizedRanksResponse(
    {
      _meta: { updated_at: "2026-06-10T08:00:00+00:00" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    null,
    null
  );

  assert.equal(response.schemaVersion, 9);
  assert.deepEqual(response.meta, {
    normal: { publishedAt: "" },
    cv: { publishedAt: "" },
    growth: { publishedAt: "" },
  });
  assert.equal(response.cvSummary.updatedAt, "");
  assert.equal(response.platforms.missevan.categories.some((category) => category.key === "cv"), false);
  assert.equal(response.platforms.manbo.categories.some((category) => category.key === "cv"), false);
});

test("rank response reads legacy, object and mixed Missevan rank items", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const rankKeys = [
    "new_daily",
    "new_weekly",
    "popular_weekly",
    "popular_monthly",
    "bestseller_weekly",
    "bestseller_monthly",
  ];

  for (const itemCount of [30, 50]) {
    const ids = Array.from({ length: itemCount }, (_, index) => String(10000 + index));
    const dramas = Object.fromEntries(ids.map((id, index) => [
      id,
      {
        name: `测试剧集 ${index + 1}`,
        view_count: 1000 + index,
        subscription_num: 100 + index,
        danmaku_uid_count: index >= 30 ? "  无需抓取  " : index === 1 ? null : index,
      },
    ]));
    const formats = [
      ids.map(Number),
      ids,
      ids.map((dramaId, index) => ({ dramaId, position: index + 1 })),
      ids.map((dramaId, index) => index % 2 ? { dramaId } : Number(dramaId)),
    ];
    let legacyRanks;
    for (const items of formats) {
      const ranks = Object.fromEntries(rankKeys.map((key) => [
        key,
        { name: key, items },
      ]));
      const response = buildNormalizedRanksResponse({
        missevan: { ranks, dramas },
        manbo: { ranks: {}, dramas: {} },
      });
      const ordinaryRanks = response.platforms.missevan.categories.flatMap((category) => category.ranks);
      legacyRanks ??= ordinaryRanks;
      assert.deepEqual(ordinaryRanks, legacyRanks);
      assert.deepEqual(ordinaryRanks.map((rank) => rank.key), rankKeys);
      ordinaryRanks.forEach((rank) => {
        assert.equal(rank.items.length, itemCount);
        assert.equal(rank.items.at(-1).rank, itemCount);
        assert.equal(rank.items.at(-1).id, 10000 + itemCount - 1);
        assert.equal(rank.items[0].danmaku_uid_count, 0);
        assert.equal(rank.items[1].danmaku_uid_count, null);
        assert.equal(rank.items[1].danmaku_uid_count_skipped, undefined);
        assert.equal(rank.items[29].danmaku_uid_count, 29);
        if (itemCount === 50) {
          assert.equal(rank.items[30].danmaku_uid_count, null);
          assert.equal(rank.items[30].danmaku_uid_count_skipped, true);
          assert.equal(rank.items[49].danmaku_uid_count, null);
        }
      });
    }
  }
});

test("rank response preserves official positions and rank-only cards across platforms", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const dramaId = "2238948515889807453";
  const snapshot = {
    missevan: {
      ranks: {
        popular_weekly: { items: [
          { dramaId: "invalid", position: 1 },
          { dramaId: "94604", position: 14 },
          { dramaId: "86778", position: "15" },
        ] },
        peak: { items: [{ name: "巅峰系列", position: 8, dramaIds: ["86778"] }] },
      },
      dramas: {
        "94604": { name: "重创星纪元", cover: "cover.jpg", maincvs: null, view_count: 12345 },
        "86778": { name: "普通剧目", maincvs: ["甲", "乙"] },
      },
    },
    manbo: {
      ranks: {
        hot: { unitName: "热度", items: [{ dramaId, position: 14, hotValue: 88.5 }] },
        diamond_monthly: { items: [{ dramaId, position: 3, diamondValue: 123.5 }] },
      },
      dramas: { [dramaId]: { name: "漫播作品", maincvs: null } },
    },
  };
  const response = buildNormalizedRanksResponse(snapshot);
  const ranks = (platform) => Object.fromEntries(response.platforms[platform].categories
    .flatMap((category) => category.ranks).map((rank) => [rank.key, rank.items]));
  const missevan = ranks("missevan");
  assert.deepEqual(missevan.popular_weekly.map((item) => [item.id, item.rank]), [[94604, 14], [86778, 15]]);
  assert.equal(missevan.popular_weekly[0].name, "重创星纪元");
  assert.equal(missevan.popular_weekly[0].cover, "cover.jpg");
  assert.equal(missevan.popular_weekly[0].view_count, 12345);
  assert.deepEqual(missevan.popular_weekly[0].main_cvs, []);
  assert.deepEqual(missevan.popular_weekly[1].main_cvs, ["甲", "乙"]);
  assert.equal(missevan.peak[0].rank, 8);
  const manbo = ranks("manbo");
  assert.equal(manbo.hot[0].id, dramaId);
  assert.equal(manbo.hot[0].rank, 14);
  assert.equal(manbo.hot[0].rank_value, 88.5);
  assert.equal(manbo.diamond_monthly[0].rank, 3);
  assert.equal(manbo.diamond_monthly[0].rank_value, 123.5);
});

test("rank response falls back to source order for missing or invalid positions", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const positions = [undefined, null, "", 0, -1, 1.5, "bad", Infinity, true, [], {}];
  const items = positions.map((position) => ({ dramaId: "1", name: "系列", position }));
  const response = buildNormalizedRanksResponse({
    missevan: { ranks: { new_daily: { items }, peak: { items } }, dramas: { "1": { name: "猫耳作品" } } },
    manbo: { ranks: { hot: { items } }, dramas: { "1": { name: "漫播作品" } } },
  });
  for (const platform of [response.platforms.missevan, response.platforms.manbo]) {
    for (const rank of platform.categories.flatMap((category) => category.ranks)) {
      assert.deepEqual(rank.items.map((item) => item.rank), positions.map((_, index) => index + 1));
    }
  }
});

test("cold ranks response reads and exposes published times from ranks meta", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  let metaCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: null,
    peakTrendSnapshot: null,
    cvSnapshot: null,
    cvTrendSnapshots: null,
    cvBaselineSnapshot: null,
    normalUpdatedAt: "",
    cvUpdatedAt: "",
    response: null,
    loadedAt: 0,
    loadPromise: null,
    meta: null,
    metaLoadedAt: 0,
    metaLoadFailedAt: 0,
    metaLoadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const result = await getCachedRanksResponse({
    now: Date.parse("2026-06-20T12:00:00.000Z"),
    readNormalRanksBundle: async () => ({
      snapshot: {
        _meta: { updated_at: "normal-version" },
        missevan: { ranks: {}, dramas: {} },
        manbo: { ranks: {}, dramas: {} },
      },
      peakTrendSnapshot: null,
      updatedAt: "normal-version",
    }),
    readCvRanksBundle: async () => ({
      cvSnapshot: { generated_at: "cv-version", rankings: {} },
      cvTrendSnapshots: null,
      cvBaselineSnapshot: null,
      updatedAt: "cv-version",
    }),
    readGrowthRanksBundle: async () => ({
      weeklyGrowthSnapshot: null,
      weeklyGrowthCovers: { missevan: {}, manbo: {} },
      weeklyGrowthUpdatedAt: "",
    }),
    readRanksMeta: async () => {
      metaCalls += 1;
      return {
        normal: {
          updatedAt: "normal-version",
          publishedAt: "2026-06-20T08:05:00+00:00",
        },
        cv: {
          updatedAt: "cv-version",
          publishedAt: "2026-06-19T04:10:00+00:00",
        },
      };
    },
  });

  assert.equal(result.cacheStatus, "cold-refresh");
  assert.equal(metaCalls, 1);
  assert.deepEqual(result.response.meta, {
    normal: { publishedAt: "2026-06-20T08:05:00+00:00" },
    cv: { publishedAt: "2026-06-19T04:10:00+00:00" },
    growth: { publishedAt: "" },
  });
});

test("cold ranks response keeps rank data when ranks meta is unavailable", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");

  __setRanksCacheForTest({
    normalSnapshot: null,
    peakTrendSnapshot: null,
    cvSnapshot: null,
    cvTrendSnapshots: null,
    cvBaselineSnapshot: null,
    normalUpdatedAt: "",
    cvUpdatedAt: "",
    response: null,
    loadedAt: 0,
    loadPromise: null,
    meta: null,
    metaLoadedAt: 0,
    metaLoadFailedAt: 0,
    metaLoadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const warn = console.warn;
  console.warn = () => {};
  try {
    const result = await getCachedRanksResponse({
      now: Date.parse("2026-06-20T12:00:00.000Z"),
      readNormalRanksBundle: async () => ({
        snapshot: {
          _meta: { updated_at: "normal-version" },
          missevan: { ranks: {}, dramas: {} },
          manbo: { ranks: {}, dramas: {} },
        },
        peakTrendSnapshot: null,
        updatedAt: "normal-version",
      }),
      readCvRanksBundle: async () => ({
        cvSnapshot: null,
        cvTrendSnapshots: null,
        cvBaselineSnapshot: null,
        updatedAt: "",
      }),
      readGrowthRanksBundle: async () => ({
        weeklyGrowthSnapshot: null,
        weeklyGrowthCovers: { missevan: {}, manbo: {} },
        weeklyGrowthUpdatedAt: "",
      }),
      readRanksMeta: async () => {
        throw new Error("meta unavailable");
      },
    });

    assert.equal(result.response.success, true);
    assert.deepEqual(result.response.meta, {
      normal: { publishedAt: "" },
      cv: { publishedAt: "" },
      growth: { publishedAt: "" },
    });
  } finally {
    console.warn = warn;
  }
});

test("cached ranks response syncs published times when meta versions are unchanged", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "normal-version" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "cv-version", rankings: {} },
    cvTrendSnapshots: null,
    cvBaselineSnapshot: null,
    normalUpdatedAt: "normal-version",
    cvUpdatedAt: "cv-version",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "normal-version",
      cvSummary: { updatedAt: "cv-version" },
      meta: {
        normal: { updatedAt: "normal-version", publishedAt: "old-normal-published" },
        cv: { updatedAt: "cv-version", publishedAt: "old-cv-published" },
      },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T02:34:00.000Z"),
    loadPromise: null,
    meta: null,
    metaLoadedAt: 0,
    metaLoadFailedAt: 0,
    metaLoadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const result = await getCachedRanksResponse({
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: {
        updatedAt: "normal-version",
        publishedAt: "2026-06-15T00:40:00+00:00",
      },
      cv: {
        updatedAt: "cv-version",
        publishedAt: "2026-06-12T04:10:00+00:00",
      },
    }),
    readNormalRanksBundle: async () => {
      throw new Error("normal bundle should not be refreshed");
    },
    readCvRanksBundle: async () => {
      throw new Error("CV bundle should not be refreshed");
    },
  });

  assert.equal(result.cacheStatus, "meta-refresh");
  assert.deepEqual(result.response.meta, {
    normal: { publishedAt: "2026-06-15T00:40:00+00:00" },
    cv: { publishedAt: "2026-06-12T04:10:00+00:00" },
    growth: { publishedAt: "" },
  });
});

test("rank meta probe schedule uses fixed UTC-04 ordinary script phases", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getRanksMetaProbePlan } = await import("./server.js");

  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-12T23:05:00.000Z")).normal,
    { active: false, phase: "idle", ttlMs: Infinity }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-12T23:06:00.000Z")).normal,
    { active: true, phase: "normal-warmup", ttlMs: 10 * 60 * 1000 }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-13T00:36:00.000Z")).normal,
    { active: true, phase: "normal-expected", ttlMs: 2 * 60 * 1000 }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-13T01:36:00.000Z")).normal,
    { active: true, phase: "normal-fallback", ttlMs: 10 * 60 * 1000 }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-13T04:00:00.000Z")).normal,
    { active: false, phase: "idle", ttlMs: Infinity }
  );
});

test("rank meta probe schedule uses fixed UTC-04 Thursday CV script phases", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getRanksMetaProbePlan } = await import("./server.js");

  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-19T03:05:00.000Z")).cv,
    { active: false, phase: "idle", ttlMs: Infinity }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-19T03:06:00.000Z")).cv,
    { active: true, phase: "cv-warmup", ttlMs: 10 * 60 * 1000 }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-19T04:16:00.000Z")).cv,
    { active: true, phase: "cv-expected", ttlMs: 2 * 60 * 1000 }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-19T05:06:00.000Z")).cv,
    { active: true, phase: "cv-fallback", ttlMs: 10 * 60 * 1000 }
  );
  assert.deepEqual(
    getRanksMetaProbePlan(new Date("2026-06-19T08:00:00.000Z")).cv,
    { active: false, phase: "idle", ttlMs: Infinity }
  );
});

test("rank meta refresh decision reads no big keys when versions are unchanged", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildRanksMetaRefreshDecision } = await import("./server.js");

  assert.deepEqual(
    buildRanksMetaRefreshDecision(
      { normalUpdatedAt: "2026-06-12T21:20:00-04:00", cvUpdatedAt: "2026-06-13T00:44:24-04:00" },
      {
        normal: { updatedAt: "2026-06-12T21:20:00-04:00" },
        cv: { updatedAt: "2026-06-13T00:44:24-04:00" },
      }
    ),
    {
      normalUpdatedAt: "2026-06-12T21:20:00-04:00",
      cvUpdatedAt: "2026-06-13T00:44:24-04:00",
      weeklyGrowthUpdatedAt: "",
      refreshNormal: false,
      refreshCv: false,
      refreshGrowth: false,
    }
  );
});

test("rank meta refresh decision refreshes only changed sources", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildRanksMetaRefreshDecision } = await import("./server.js");

  assert.deepEqual(
    buildRanksMetaRefreshDecision(
      { normalUpdatedAt: "old-normal", cvUpdatedAt: "same-cv" },
      { normal: { updatedAt: "new-normal" }, cv: { updatedAt: "same-cv" } }
    ),
    {
      normalUpdatedAt: "new-normal",
      cvUpdatedAt: "same-cv",
      weeklyGrowthUpdatedAt: "",
      refreshNormal: true,
      refreshCv: false,
      refreshGrowth: false,
    }
  );

  assert.deepEqual(
    buildRanksMetaRefreshDecision(
      { normalUpdatedAt: "same-normal", cvUpdatedAt: "old-cv" },
      { normal: { updatedAt: "same-normal" }, cv: { updatedAt: "new-cv" } }
    ),
    {
      normalUpdatedAt: "same-normal",
      cvUpdatedAt: "new-cv",
      weeklyGrowthUpdatedAt: "",
      refreshNormal: false,
      refreshCv: true,
      refreshGrowth: false,
    }
  );
});

test("rank meta refresh decision distinguishes CV and growth resources", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildRanksMetaRefreshDecision } = await import("./server.js");
  const meta = {
    normal: {
      updatedAt: "normal-top-level",
      resources: {
        "ranks:latest": { updatedAt: "normal-version", publishedAt: "normal-published" },
      },
    },
    cv: {
      resources: {
        "ranks:cv:latest": { updatedAt: "cv-version", publishedAt: "cv-published" },
      },
    },
    watchcountGrowth: {
      updatedAt: "growth-top-level",
      resources: {
        "ranks:weekly-growth:latest": { updatedAt: "growth-version", publishedAt: "growth-published" },
      },
    },
  };

  assert.deepEqual(
    buildRanksMetaRefreshDecision(
      {
        normalUpdatedAt: "normal-version",
        cvUpdatedAt: "cv-version",
        weeklyGrowthUpdatedAt: "old-growth",
      },
      meta
    ),
    {
      normalUpdatedAt: "normal-version",
      cvUpdatedAt: "cv-version",
      weeklyGrowthUpdatedAt: "growth-version",
      refreshNormal: false,
      refreshCv: false,
      refreshGrowth: true,
    }
  );

  assert.deepEqual(
    buildRanksMetaRefreshDecision(
      {
        normalUpdatedAt: "normal-version",
        cvUpdatedAt: "cv-version",
        weeklyGrowthUpdatedAt: "old-growth",
      },
      {
        cv: {
          resources: {
            "ranks:weekly-growth:latest": {
              updatedAt: "legacy-cv-growth-version",
              publishedAt: "legacy-cv-growth-published",
            },
          },
        },
      }
    ),
    {
      normalUpdatedAt: "normal-version",
      cvUpdatedAt: "cv-version",
      weeklyGrowthUpdatedAt: "old-growth",
      refreshNormal: false,
      refreshCv: false,
      refreshGrowth: false,
    }
  );
});

test("rank meta probe TTL backs off successful normal refresh for the current cycle", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    getRanksMetaProbeCycleIds,
    getRanksMetaProbePlan,
    getRanksMetaProbeTtlForState,
  } = await import("./server.js");

  const now = new Date("2026-06-13T00:36:00.000Z");
  const probePlan = getRanksMetaProbePlan(now);
  const cycleIds = getRanksMetaProbeCycleIds(now);

  assert.equal(cycleIds.normal, "normal:2026-06-12");
  assert.equal(getRanksMetaProbeTtlForState(probePlan, cycleIds, {}), 2 * 60 * 1000);
  assert.equal(
    getRanksMetaProbeTtlForState(probePlan, cycleIds, {
      normal: { cycleId: "normal:2026-06-12" },
    }),
    30 * 60 * 1000
  );
  assert.equal(
    getRanksMetaProbeTtlForState(probePlan, cycleIds, {
      normal: { cycleId: "normal:2026-06-11" },
    }),
    2 * 60 * 1000
  );
});

test("rank meta probe TTL uses the smaller active source TTL after one source backs off", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    getRanksMetaProbeCycleIds,
    getRanksMetaProbePlan,
    getRanksMetaProbeTtlForState,
  } = await import("./server.js");

  const now = new Date("2026-06-19T03:30:00.000Z");
  const probePlan = getRanksMetaProbePlan(now);
  const cycleIds = getRanksMetaProbeCycleIds(now);

  assert.deepEqual(cycleIds, {
    normal: "normal:2026-06-18",
    cv: "cv:2026-06-18",
  });
  assert.equal(
    getRanksMetaProbeTtlForState(probePlan, cycleIds, {
      normal: { cycleId: "normal:2026-06-18" },
    }),
    10 * 60 * 1000
  );
});

test("rank meta CV cycle id keeps the Thursday date after midnight", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    getRanksMetaProbeCycleIds,
    getRanksMetaProbePlan,
    getRanksMetaProbeTtlForState,
  } = await import("./server.js");

  const now = new Date("2026-06-19T04:16:00.000Z");
  const probePlan = getRanksMetaProbePlan(now);
  const cycleIds = getRanksMetaProbeCycleIds(now);

  assert.equal(cycleIds.cv, "cv:2026-06-18");
  assert.equal(getRanksMetaProbeTtlForState(probePlan, cycleIds, {}), 2 * 60 * 1000);
  assert.equal(
    getRanksMetaProbeTtlForState(probePlan, cycleIds, {
      cv: { cycleId: "cv:2026-06-18" },
    }),
    30 * 60 * 1000
  );
});

test("cached ranks response refreshes normal snapshot when meta normal version advances", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  let normalCalls = 0;
  let cvCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "2026-06-12T20:46:43-04:00" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "same-cv", rankings: {} },
    normalUpdatedAt: "2026-06-12T20:46:43-04:00",
    cvUpdatedAt: "same-cv",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "2026-06-12T20:46:43-04:00",
      cvSummary: { updatedAt: "same-cv" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T02:34:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const result = await getCachedRanksResponse({
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "2026-06-14T20:37:24-04:00" },
      cv: { updatedAt: "same-cv" },
    }),
    readNormalRanksBundle: async () => {
      normalCalls += 1;
      return {
        snapshot: {
          _meta: { updated_at: "2026-06-14T20:37:24-04:00" },
          missevan: { ranks: {}, dramas: {} },
          manbo: { ranks: {}, dramas: {} },
        },
        peakTrendSnapshot: null,
        updatedAt: "2026-06-14T20:37:24-04:00",
      };
    },
    readCvRanksBundle: async () => {
      cvCalls += 1;
      throw new Error("CV bundle should not be read");
    },
  });

  assert.equal(result.cacheStatus, "normal-refresh");
  assert.equal(result.response.updatedAt, "2026-06-14T20:37:24-04:00");
  assert.equal(normalCalls, 1);
  assert.equal(cvCalls, 0);
});

test("cached ranks response throttles stale fallback meta probes outside active window", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  let metaCalls = 0;
  let normalCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "2026-06-12T20:46:43-04:00" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "same-cv", rankings: {} },
    normalUpdatedAt: "2026-06-12T20:46:43-04:00",
    cvUpdatedAt: "same-cv",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "2026-06-12T20:46:43-04:00",
      cvSummary: { updatedAt: "same-cv" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T09:59:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const options = {
    now: Date.parse("2026-06-15T10:00:00.000Z"),
    readRanksMeta: async () => {
      metaCalls += 1;
      return {
        normal: { updatedAt: "2026-06-12T20:46:43-04:00" },
        cv: { updatedAt: "same-cv" },
      };
    },
    readNormalRanksBundle: async () => {
      normalCalls += 1;
      throw new Error("normal bundle should not be read when meta is unchanged");
    },
  };

  const first = await getCachedRanksResponse(options);
  const second = await getCachedRanksResponse(options);

  assert.equal(first.cacheStatus, "meta-refresh");
  assert.equal(second.cacheStatus, "meta-hit");
  assert.equal(metaCalls, 1);
  assert.equal(normalCalls, 0);
});

test("cached ranks response periodically probes meta even when idle response is not old", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  let metaCalls = 0;
  let normalCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "2026-06-15T00:37:24+00:00" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "same-cv", rankings: {} },
    normalUpdatedAt: "2026-06-15T00:37:24+00:00",
    cvUpdatedAt: "same-cv",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "2026-06-15T00:37:24+00:00",
      cvSummary: { updatedAt: "same-cv" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T08:59:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const result = await getCachedRanksResponse({
    now: Date.parse("2026-06-15T09:00:00.000Z"),
    readRanksMeta: async () => {
      metaCalls += 1;
      return {
        normal: { updatedAt: "2026-06-15T04:37:24+00:00" },
        cv: { updatedAt: "same-cv" },
      };
    },
    readNormalRanksBundle: async () => {
      normalCalls += 1;
      return {
        snapshot: {
          _meta: { updated_at: "2026-06-15T04:37:24+00:00" },
          missevan: { ranks: {}, dramas: {} },
          manbo: { ranks: {}, dramas: {} },
        },
        peakTrendSnapshot: null,
        updatedAt: "2026-06-15T04:37:24+00:00",
      };
    },
  });

  assert.equal(result.cacheStatus, "normal-refresh");
  assert.equal(result.response.updatedAt, "2026-06-15T04:37:24+00:00");
  assert.equal(metaCalls, 1);
  assert.equal(normalCalls, 1);
});

test("cached ranks response backs off fallback meta probe failures", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  let metaCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "2026-06-15T00:37:24+00:00" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "same-cv", rankings: {} },
    normalUpdatedAt: "2026-06-15T00:37:24+00:00",
    cvUpdatedAt: "same-cv",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "2026-06-15T00:37:24+00:00",
      cvSummary: { updatedAt: "same-cv" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T08:59:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadFailedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const options = {
    now: Date.parse("2026-06-15T09:00:00.000Z"),
    readRanksMeta: async () => {
      metaCalls += 1;
      throw new Error("Upstash timeout");
    },
  };

  const warn = console.warn;
  console.warn = () => {};
  try {
    const first = await getCachedRanksResponse(options);
    const second = await getCachedRanksResponse({
      ...options,
      now: Date.parse("2026-06-15T09:05:00.000Z"),
    });

    assert.equal(first.cacheStatus, "stale");
    assert.equal(second.cacheStatus, "stale");
    assert.equal(metaCalls, 1);
  } finally {
    console.warn = warn;
  }
});

test("cached ranks response reports meta-refresh when active probe reads unchanged meta", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "2026-06-14T20:37:24-04:00" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "same-cv", rankings: {} },
    normalUpdatedAt: "2026-06-14T20:37:24-04:00",
    cvUpdatedAt: "same-cv",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "2026-06-14T20:37:24-04:00",
      cvSummary: { updatedAt: "same-cv" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T02:34:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const result = await getCachedRanksResponse({
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "2026-06-14T20:37:24-04:00" },
      cv: { updatedAt: "same-cv" },
    }),
  });

  assert.equal(result.cacheStatus, "meta-refresh");
});

test("cached ranks response records meta versions after refresh to avoid repeated bundle reads", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  let normalCalls = 0;
  let cvCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "old-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "old-normal",
      cvSummary: { updatedAt: "old-cv" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T02:34:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  });

  const options = {
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "meta-normal" },
      cv: { updatedAt: "meta-cv" },
    }),
    readNormalRanksBundle: async () => {
      normalCalls += 1;
      return {
        snapshot: {
          _meta: { updated_at: "snapshot-normal" },
          missevan: { ranks: {}, dramas: {} },
          manbo: { ranks: {}, dramas: {} },
        },
        peakTrendSnapshot: null,
        updatedAt: "snapshot-normal",
      };
    },
    readCvRanksBundle: async () => {
      cvCalls += 1;
      return {
        cvSnapshot: { generated_at: "snapshot-cv", rankings: {} },
        updatedAt: "snapshot-cv",
      };
    },
  };

  const first = await getCachedRanksResponse(options);
  const second = await getCachedRanksResponse(options);

  assert.equal(first.cacheStatus, "normal-refresh+cv-refresh");
  assert.equal(second.cacheStatus, "meta-hit");
  assert.equal(normalCalls, 1);
  assert.equal(cvCalls, 1);
});

test("cached ranks response reads and commits only the independently refreshed CV or growth resource", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  const normalSnapshot = {
    _meta: { updated_at: "same-normal" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const response = {
    success: true,
    schemaVersion: 9,
    updatedAt: "same-normal",
    cvSummary: { updatedAt: "same-cv" },
    growthSummary: { updatedAt: "old-growth" },
    platforms: {
      missevan: { key: "missevan", label: "猫耳", categories: [] },
      manbo: { key: "manbo", label: "漫播", categories: [] },
    },
  };
  const oldCvSnapshot = { generated_at: "same-cv", rankings: { stable: true } };
  const oldGrowthSnapshot = { generated_at: "old-growth", weekly: { stable: true } };
  const oldGrowthCovers = { missevan: { 1: "old-cover" }, manbo: {} };
  const baseCache = {
    normalSnapshot,
    peakTrendSnapshot: null,
    normalUpdatedAt: "same-normal",
    response,
    loadedAt: Date.parse("2026-06-15T02:34:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  };

  __setRanksCacheForTest({
    ...baseCache,
    cvSnapshot: oldCvSnapshot,
    cvTrendSnapshots: { stable: true },
    weeklyGrowthSnapshot: oldGrowthSnapshot,
    weeklyGrowthCovers: oldGrowthCovers,
    cvUpdatedAt: "same-cv",
    weeklyGrowthUpdatedAt: "old-growth",
  });

  const growthResult = await getCachedRanksResponse({
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal" },
      cv: { updatedAt: "same-cv" },
      growth: { updatedAt: "new-growth" },
    }),
    readGrowthRanksBundle: async () => {
      return {
        weeklyGrowthSnapshot: { generated_at: "new-growth", weekly: { fresh: true } },
        weeklyGrowthCovers: { missevan: { 2: "new-cover" }, manbo: {} },
        updatedAt: "",
        weeklyGrowthUpdatedAt: "new-growth",
      };
    },
  });

  assert.equal(growthResult.cacheStatus, "growth-refresh");
  assert.deepEqual(__getRanksCacheForTest().cvSnapshot, oldCvSnapshot);
  assert.deepEqual(__getRanksCacheForTest().weeklyGrowthSnapshot, {
    generated_at: "new-growth",
    weekly: { fresh: true },
  });

  __setRanksCacheForTest({
    ...baseCache,
    cvSnapshot: oldCvSnapshot,
    cvTrendSnapshots: { stable: true },
    weeklyGrowthSnapshot: oldGrowthSnapshot,
    weeklyGrowthCovers: oldGrowthCovers,
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "same-growth",
  });

  const cvResult = await getCachedRanksResponse({
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal" },
      cv: { updatedAt: "new-cv" },
      growth: { updatedAt: "same-growth" },
    }),
    readCvRanksBundle: async () => {
      return {
        cvSnapshot: { generated_at: "new-cv", rankings: { fresh: true } },
        cvTrendSnapshots: { fresh: true },
        weeklyGrowthSnapshot: null,
        weeklyGrowthCovers: { missevan: {}, manbo: {} },
        updatedAt: "new-cv",
        weeklyGrowthUpdatedAt: "",
      };
    },
  });

  assert.equal(cvResult.cacheStatus, "cv-refresh");
  assert.deepEqual(__getRanksCacheForTest().cvSnapshot, {
    generated_at: "new-cv",
    rankings: { fresh: true },
  });
  assert.deepEqual(__getRanksCacheForTest().weeklyGrowthSnapshot, oldGrowthSnapshot);
  assert.deepEqual(__getRanksCacheForTest().weeklyGrowthCovers, oldGrowthCovers);
});

test("cached ranks response preserves and retries CV or growth when the refreshed snapshot is missing", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, getCachedRanksResponse } = await import("./server.js");
  const normalSnapshot = {
    _meta: { updated_at: "same-normal" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const oldCvSnapshot = { generated_at: "old-cv", rankings: { stable: true } };
  const oldGrowthSnapshot = { generated_at: "old-growth", rankings: { stable: true } };
  const oldGrowthCovers = { missevan: { 1: "old-cover" }, manbo: {} };
  const baseCache = {
    normalSnapshot,
    peakTrendSnapshot: null,
    cvSnapshot: oldCvSnapshot,
    cvTrendSnapshots: { stable: true },
    weeklyGrowthSnapshot: oldGrowthSnapshot,
    weeklyGrowthCovers: oldGrowthCovers,
    normalUpdatedAt: "same-normal",
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "same-normal",
      cvSummary: { updatedAt: "old-cv" },
      growthSummary: { updatedAt: "old-growth" },
      platforms: {
        missevan: { key: "missevan", label: "猫耳", categories: [] },
        manbo: { key: "manbo", label: "漫播", categories: [] },
      },
    },
    loadedAt: Date.parse("2026-06-15T02:34:00.000Z"),
    meta: null,
    metaLoadedAt: 0,
    metaLoadPromise: null,
    loadPromise: null,
    metaPostRefreshBackoff: {},
  };
  let growthCalls = 0;

  __setRanksCacheForTest({
    ...baseCache,
    cvSnapshot: { generated_at: "same-cv", rankings: { stable: true } },
    cvUpdatedAt: "same-cv",
    weeklyGrowthUpdatedAt: "old-growth",
  });
  const growthOptions = {
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal" },
      cv: { updatedAt: "same-cv" },
      growth: { updatedAt: "new-growth" },
    }),
    readGrowthRanksBundle: async () => {
      growthCalls += 1;
      return {
        weeklyGrowthSnapshot: null,
        weeklyGrowthCovers: { missevan: {}, manbo: {} },
        weeklyGrowthUpdatedAt: "",
      };
    },
  };

  assert.equal((await getCachedRanksResponse(growthOptions)).cacheStatus, "stale");
  assert.equal((await getCachedRanksResponse(growthOptions)).cacheStatus, "stale");
  assert.equal(growthCalls, 2);
  assert.deepEqual(__getRanksCacheForTest().weeklyGrowthSnapshot, oldGrowthSnapshot);
  assert.deepEqual(__getRanksCacheForTest().weeklyGrowthCovers, oldGrowthCovers);
  assert.equal(__getRanksCacheForTest().weeklyGrowthUpdatedAt, "old-growth");

  let cvCalls = 0;
  __setRanksCacheForTest({
    ...baseCache,
    weeklyGrowthSnapshot: { generated_at: "same-growth", rankings: { stable: true } },
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "same-growth",
  });
  const cvOptions = {
    now: Date.parse("2026-06-15T02:35:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal" },
      cv: { updatedAt: "new-cv" },
      growth: { updatedAt: "same-growth" },
    }),
    readCvRanksBundle: async () => {
      cvCalls += 1;
      return {
        cvSnapshot: null,
        cvTrendSnapshots: null,
        updatedAt: "",
      };
    },
  };

  assert.equal((await getCachedRanksResponse(cvOptions)).cacheStatus, "stale");
  assert.equal((await getCachedRanksResponse(cvOptions)).cacheStatus, "stale");
  assert.equal(cvCalls, 2);
  assert.deepEqual(__getRanksCacheForTest().cvSnapshot, oldCvSnapshot);
  assert.equal(__getRanksCacheForTest().cvUpdatedAt, "old-cv");
});

test("admin cache refresh executor requires a configured token", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { executeAdminCacheRefresh } = await import("./server.js");

  const result = await executeAdminCacheRefresh(
    {
      authorization: "Bearer secret",
      body: { target: "ranks", force: true },
    },
    { adminToken: "" }
  );

  assert.equal(result.status, 404);
  assert.equal(result.payload.success, false);
});

test("admin cache refresh executor rejects invalid bearer tokens", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { executeAdminCacheRefresh } = await import("./server.js");

  const result = await executeAdminCacheRefresh(
    {
      authorization: "Bearer wrong",
      body: { target: "ranks", force: true },
    },
    { adminToken: "secret" }
  );

  assert.equal(result.status, 403);
  assert.equal(result.payload.success, false);
});

test("admin cache refresh executor refreshes requested targets and writes a usage log", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { executeAdminCacheRefresh } = await import("./server.js");
  const calls = [];
  const logs = [];

  const result = await executeAdminCacheRefresh(
    {
      authorization: "Bearer secret",
      body: { target: "ranks", force: true, reason: "manual patch" },
    },
    {
      adminToken: "secret",
      refreshRanks: async (options) => {
        calls.push(["ranks", options]);
        return {
          target: "ranks",
          success: true,
          cacheStatus: "normal-refresh+cv-refresh",
          normalUpdatedAt: "normal-new",
          cvUpdatedAt: "cv-new",
          weeklyGrowthUpdatedAt: "growth-new",
        };
      },
      refreshOngoing: async (platform) => {
        calls.push(["ongoing", platform]);
        return { target: `ongoing:${platform}`, success: true };
      },
      writeLog: async (entry) => {
        logs.push(entry);
      },
    }
  );

  assert.equal(result.status, 200);
  assert.equal(result.payload.success, true);
  assert.deepEqual(calls, [["ranks", { target: "ranks", force: true }]]);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, "cache_refresh");
  assert.equal(logs[0].target, "ranks");
  assert.equal(logs[0].force, true);
  assert.equal(logs[0].reason, "manual patch");
  assert.equal(logs[0].normalUpdatedAt, "normal-new");
  assert.equal(logs[0].cvUpdatedAt, "cv-new");
  assert.equal(logs[0].weeklyGrowthUpdatedAt, "growth-new");
  assert.equal(result.payload.weeklyGrowthUpdatedAt, "growth-new");
  assert.deepEqual(logs[0].errors, []);
});

test("admin cache refresh executor refreshes ongoing platforms and logs failures without throwing", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { executeAdminCacheRefresh } = await import("./server.js");
  const calls = [];
  const logs = [];

  const result = await executeAdminCacheRefresh(
    {
      authorization: "Bearer secret",
      body: { target: "ongoing", force: true },
    },
    {
      adminToken: "secret",
      refreshOngoing: async (platform) => {
        calls.push(platform);
        if (platform === "manbo") {
          throw new Error("upstash unavailable");
        }
        return { target: `ongoing:${platform}`, success: true };
      },
      writeLog: async (entry) => {
        logs.push(entry);
      },
    }
  );

  assert.equal(result.status, 207);
  assert.equal(result.payload.success, false);
  assert.deepEqual(calls, ["missevan", "manbo"]);
  assert.equal(logs[0].action, "cache_refresh");
  assert.equal(logs[0].success, false);
  assert.deepEqual(logs[0].errors, ["ongoing:manbo: upstash unavailable"]);
});

test("admin ranks force refresh does not partially mutate cache when a requested source fails", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");

  __setRanksCacheForTest({
    normalSnapshot: { _meta: { updated_at: "old-normal" }, ranks: [] },
    peakTrendSnapshot: { old: true },
    cvSnapshot: { generated_at: "old-cv", items: [] },
    weeklyGrowthSnapshot: { generated_at: "old-growth", rankings: {} },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "old-growth",
    meta: {
      normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
      cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
      growth: { updatedAt: "old-growth", publishedAt: "old-growth-published" },
    },
    response: {
      success: true,
      schemaVersion: 9,
      updatedAt: "old-normal",
      cvSummary: { updatedAt: "old-cv" },
    },
    loadedAt: Date.now(),
  });

  await assert.rejects(
    () =>
      refreshAdminRanksCacheTarget({
        target: "ranks",
        force: true,
        readRanksMeta: async () => ({
          normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
          cv: { updatedAt: "new-cv", publishedAt: "new-cv-published" },
          growth: { updatedAt: "new-growth", publishedAt: "new-growth-published" },
        }),
        readNormalRanksBundle: async () => ({
          snapshot: { _meta: { updated_at: "new-normal" }, ranks: [] },
          peakTrendSnapshot: { new: true },
          updatedAt: "new-normal",
        }),
        readCvRanksBundle: async () => {
          throw new Error("cv unavailable");
        },
      }),
    /cv unavailable/
  );

  const cache = __getRanksCacheForTest();
  assert.equal(cache.normalUpdatedAt, "old-normal");
  assert.deepEqual(cache.normalSnapshot, { _meta: { updated_at: "old-normal" }, ranks: [] });
  assert.deepEqual(cache.peakTrendSnapshot, { old: true });
  assert.equal(cache.response.updatedAt, "old-normal");
  assert.deepEqual(cache.meta, {
    normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
    cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
    growth: { updatedAt: "old-growth", publishedAt: "old-growth-published" },
  });
});

test("admin ranks force refresh leaves cache untouched when meta cannot be read", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const oldSnapshot = {
    _meta: { updated_at: "old-normal" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const oldMeta = {
    normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
    cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
  };

  __setRanksCacheForTest({
    normalSnapshot: oldSnapshot,
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    meta: oldMeta,
    response: null,
  });

  await assert.rejects(
    () => refreshAdminRanksCacheTarget({
      target: "ranks",
      force: true,
      readRanksMeta: async () => {
        throw new Error("meta unavailable");
      },
      readNormalRanksBundle: async () => {
        throw new Error("bundle reads must wait for meta");
      },
      readCvRanksBundle: async () => {
        throw new Error("bundle reads must wait for meta");
      },
    }),
    /meta unavailable/
  );

  const cache = __getRanksCacheForTest();
  assert.deepEqual(cache.normalSnapshot, oldSnapshot);
  assert.equal(cache.normalUpdatedAt, "old-normal");
  assert.equal(cache.cvUpdatedAt, "old-cv");
  assert.deepEqual(cache.meta, oldMeta);
});

test("admin ranks force refresh rejects incomplete target meta before reading bundles", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const oldSnapshot = {
    _meta: { updated_at: "old-normal" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const oldMeta = {
    normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
    cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
  };
  let bundleCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: oldSnapshot,
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    meta: oldMeta,
    response: null,
  });

  await assert.rejects(
    () => refreshAdminRanksCacheTarget({
      target: "ranks",
      force: true,
      readRanksMeta: async () => ({
        normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
      }),
      readNormalRanksBundle: async () => {
        bundleCalls += 1;
        return {};
      },
      readCvRanksBundle: async () => {
        bundleCalls += 1;
        return {};
      },
    }),
    /Ranks meta is unavailable/
  );

  const cache = __getRanksCacheForTest();
  assert.equal(bundleCalls, 0);
  assert.deepEqual(cache.normalSnapshot, oldSnapshot);
  assert.equal(cache.normalUpdatedAt, "old-normal");
  assert.equal(cache.cvUpdatedAt, "old-cv");
  assert.deepEqual(cache.meta, oldMeta);
});

test("admin ranks non-force partial refresh ignores meta missing the requested branch", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const oldMeta = {
    normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
    cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
  };

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "old-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    meta: oldMeta,
    response: null,
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks:normal",
    force: false,
    readRanksMeta: async () => ({
      cv: { updatedAt: "new-cv", publishedAt: "new-cv-published" },
    }),
    readNormalRanksBundle: async () => {
      throw new Error("bundle must not be read for incomplete meta");
    },
  });

  assert.equal(result.success, true);
  assert.deepEqual(__getRanksCacheForTest().meta, oldMeta);
});

test("admin ranks CV force refresh on a cold cache reads only the CV bundle", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  let normalCalls = 0;
  let cvCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: null,
    peakTrendSnapshot: null,
    cvSnapshot: null,
    normalUpdatedAt: "",
    cvUpdatedAt: "",
    response: null,
    loadedAt: 0,
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks:cv",
    force: true,
    readRanksMeta: async () => ({
      normal: { updatedAt: "", publishedAt: "" },
      cv: { updatedAt: "new-cv", publishedAt: "new-cv-published" },
    }),
    readNormalRanksBundle: async () => {
      normalCalls += 1;
      throw new Error("normal bundle should not be read");
    },
    readCvRanksBundle: async () => {
      cvCalls += 1;
      return {
        cvSnapshot: {
          generated_at: "new-cv",
          rankings: {},
        },
        updatedAt: "new-cv",
      };
    },
  });

  assert.equal(normalCalls, 0);
  assert.equal(cvCalls, 1);
  assert.equal(result.success, true);
  assert.equal(result.cvUpdatedAt, "new-cv");
  assert.equal(__getRanksCacheForTest().response, null);
});

test("admin ranks growth force refresh reads only the growth bundle", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const oldCvSnapshot = { generated_at: "old-cv", rankings: { stable: true } };
  let bundleCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: null,
    cvSnapshot: oldCvSnapshot,
    weeklyGrowthSnapshot: { generated_at: "old-growth", rankings: {} },
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "old-growth",
    response: null,
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks:growth",
    force: true,
    readRanksMeta: async () => ({
      growth: { updatedAt: "new-growth", publishedAt: "new-growth-published" },
    }),
    readGrowthRanksBundle: async () => {
      bundleCalls += 1;
      return {
        weeklyGrowthSnapshot: { generated_at: "new-growth", rankings: { fresh: true } },
        weeklyGrowthCovers: { missevan: { 2: "new-cover" }, manbo: {} },
        weeklyGrowthUpdatedAt: "new-growth",
      };
    },
  });

  assert.equal(bundleCalls, 1);
  assert.equal(result.cacheStatus, "cold-refresh+growth-refresh");
  assert.equal(result.weeklyGrowthUpdatedAt, "new-growth");
  assert.deepEqual(__getRanksCacheForTest().cvSnapshot, oldCvSnapshot);
});

test("admin ranks normal force refresh on a cold cache reads only the normal bundle", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  let normalCalls = 0;
  let cvCalls = 0;

  __setRanksCacheForTest({
    normalSnapshot: null,
    peakTrendSnapshot: null,
    cvSnapshot: null,
    normalUpdatedAt: "",
    cvUpdatedAt: "",
    response: null,
    loadedAt: 0,
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks:normal",
    force: true,
    readRanksMeta: async () => ({
      normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
      cv: { updatedAt: "", publishedAt: "" },
    }),
    readNormalRanksBundle: async () => {
      normalCalls += 1;
      return {
        snapshot: {
          _meta: { updated_at: "new-normal" },
          missevan: { ranks: {}, dramas: {} },
          manbo: { ranks: {}, dramas: {} },
        },
        peakTrendSnapshot: null,
        updatedAt: "new-normal",
      };
    },
    readCvRanksBundle: async () => {
      cvCalls += 1;
      throw new Error("CV bundle should not be read");
    },
  });

  assert.equal(normalCalls, 1);
  assert.equal(cvCalls, 0);
  assert.equal(result.success, true);
  assert.equal(result.normalUpdatedAt, "new-normal");
});

test("admin ranks force refresh publishes matching bundles and meta in the first response", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    __getRanksCacheForTest,
    __setRanksCacheForTest,
    getCachedRanksResponse,
    getRanksMetaProbeCycleIds,
    refreshAdminRanksCacheTarget,
  } = await import("./server.js");
  const now = Date.parse("2026-06-13T00:36:00.000Z");

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "old-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: { old: true },
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    cvTrendSnapshots: { old: true },
    weeklyGrowthSnapshot: { generated_at: "old-growth", rankings: {} },
    weeklyGrowthCovers: { missevan: {}, manbo: {} },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "old-growth",
    meta: {
      normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
      cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
      growth: { updatedAt: "old-growth", publishedAt: "old-growth-published" },
    },
    metaLoadedAt: now - 60_000,
    metaPostRefreshBackoff: {},
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks",
    force: true,
    now,
    readRanksMeta: async () => ({
      normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
      cv: { updatedAt: "new-cv", publishedAt: "new-cv-published" },
      growth: { updatedAt: "new-growth", publishedAt: "new-growth-published" },
    }),
    readNormalRanksBundle: async () => ({
      snapshot: {
        _meta: { updated_at: "new-normal" },
        missevan: { ranks: {}, dramas: {} },
        manbo: { ranks: {}, dramas: {} },
      },
      peakTrendSnapshot: { new: true },
      updatedAt: "new-normal",
    }),
    readCvRanksBundle: async () => ({
      cvSnapshot: { generated_at: "new-cv", rankings: {} },
      cvTrendSnapshots: { new: true },
      updatedAt: "new-cv",
    }),
    readGrowthRanksBundle: async () => ({
        weeklyGrowthSnapshot: { generated_at: "new-growth", rankings: {} },
        weeklyGrowthCovers: { missevan: {}, manbo: {} },
        weeklyGrowthUpdatedAt: "new-growth",
    }),
  });

  assert.equal(result.normalUpdatedAt, "new-normal");
  assert.equal(result.cvUpdatedAt, "new-cv");
  assert.deepEqual(__getRanksCacheForTest().meta, {
    normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
    cv: { updatedAt: "new-cv", publishedAt: "new-cv-published" },
    growth: { updatedAt: "new-growth", publishedAt: "new-growth-published" },
  });
  assert.deepEqual(__getRanksCacheForTest().response.meta, {
    normal: { publishedAt: "new-normal-published" },
    cv: { publishedAt: "new-cv-published" },
    growth: { publishedAt: "new-growth-published" },
  });

  __setRanksCacheForTest({
    metaPostRefreshBackoff: {
      normal: { cycleId: getRanksMetaProbeCycleIds(now).normal },
    },
  });
  let metaCalls = 0;
  const cached = await getCachedRanksResponse({
    now: now + 10 * 60 * 1000,
    readRanksMeta: async () => {
      metaCalls += 1;
      throw new Error("fresh admin meta should remain valid during backoff");
    },
  });
  assert.equal(metaCalls, 0);
  assert.equal(cached.response.meta.normal.publishedAt, "new-normal-published");
});

test("admin ranks non-force refresh commits published times without rereading unchanged bundles", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const normalSnapshot = {
    _meta: { updated_at: "same-normal" },
    missevan: { ranks: {}, dramas: {} },
    manbo: { ranks: {}, dramas: {} },
  };
  const cvSnapshot = { generated_at: "same-cv", rankings: {} };
  const growthSnapshot = { generated_at: "same-growth", rankings: {} };

  __setRanksCacheForTest({
    normalSnapshot,
    peakTrendSnapshot: null,
    cvSnapshot,
    cvTrendSnapshots: null,
    weeklyGrowthSnapshot: growthSnapshot,
    weeklyGrowthCovers: { missevan: {}, manbo: {} },
    normalUpdatedAt: "same-normal",
    cvUpdatedAt: "same-cv",
    weeklyGrowthUpdatedAt: "same-growth",
    meta: {
      normal: { updatedAt: "same-normal", publishedAt: "old-normal-published" },
      cv: { updatedAt: "same-cv", publishedAt: "old-cv-published" },
      growth: { updatedAt: "same-growth", publishedAt: "old-growth-published" },
    },
    response: null,
    metaPostRefreshBackoff: {},
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks",
    force: false,
    now: Date.parse("2026-06-13T00:36:00.000Z"),
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal", publishedAt: "new-normal-published" },
      cv: { updatedAt: "same-cv", publishedAt: "new-cv-published" },
      growth: { updatedAt: "same-growth", publishedAt: "new-growth-published" },
    }),
    readNormalRanksBundle: async () => {
      throw new Error("unchanged normal bundle should not be read");
    },
    readCvRanksBundle: async () => {
      throw new Error("unchanged CV bundle should not be read");
    },
  });

  assert.equal(result.cacheStatus, "cold-refresh");
  assert.deepEqual(__getRanksCacheForTest().response.meta, {
    normal: { publishedAt: "new-normal-published" },
    cv: { publishedAt: "new-cv-published" },
    growth: { publishedAt: "new-growth-published" },
  });
});

test("admin non-force refresh reads and commits only the independently refreshed CV or growth resource", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const oldGrowthSnapshot = { generated_at: "same-growth", weekly: { stable: true } };
  const oldGrowthCovers = { missevan: { 1: "old-cover" }, manbo: {} };

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "same-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    cvTrendSnapshots: { old: true },
    weeklyGrowthSnapshot: oldGrowthSnapshot,
    weeklyGrowthCovers: oldGrowthCovers,
    normalUpdatedAt: "same-normal",
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "same-growth",
    meta: {
      normal: { updatedAt: "same-normal", publishedAt: "same-normal-published" },
      cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
      growth: { updatedAt: "same-growth", publishedAt: "same-growth-published" },
    },
    response: null,
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks:cv",
    force: false,
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal", publishedAt: "same-normal-published" },
      cv: { updatedAt: "new-cv", publishedAt: "new-cv-published" },
      growth: { updatedAt: "same-growth", publishedAt: "same-growth-published" },
    }),
    readCvRanksBundle: async () => {
      return {
        cvSnapshot: { generated_at: "new-cv", rankings: { fresh: true } },
        cvTrendSnapshots: { fresh: true },
        weeklyGrowthSnapshot: null,
        weeklyGrowthCovers: { missevan: {}, manbo: {} },
        updatedAt: "new-cv",
        weeklyGrowthUpdatedAt: "",
      };
    },
  });

  const cache = __getRanksCacheForTest();
  assert.equal(result.cacheStatus, "cold-refresh+cv-refresh");
  assert.deepEqual(cache.weeklyGrowthSnapshot, oldGrowthSnapshot);
  assert.deepEqual(cache.weeklyGrowthCovers, oldGrowthCovers);

  const oldCvSnapshot = { generated_at: "same-cv", rankings: { stable: true } };
  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "same-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: oldCvSnapshot,
    cvTrendSnapshots: { stable: true },
    weeklyGrowthSnapshot: oldGrowthSnapshot,
    weeklyGrowthCovers: oldGrowthCovers,
    normalUpdatedAt: "same-normal",
    cvUpdatedAt: "same-cv",
    weeklyGrowthUpdatedAt: "old-growth",
    meta: {
      normal: { updatedAt: "same-normal", publishedAt: "same-normal-published" },
      cv: { updatedAt: "same-cv", publishedAt: "same-cv-published" },
      growth: { updatedAt: "old-growth", publishedAt: "old-growth-published" },
    },
    response: null,
  });

  const growthResult = await refreshAdminRanksCacheTarget({
    target: "ranks:growth",
    force: false,
    readRanksMeta: async () => ({
      normal: { updatedAt: "same-normal", publishedAt: "same-normal-published" },
      cv: { updatedAt: "same-cv", publishedAt: "same-cv-published" },
      growth: { updatedAt: "new-growth", publishedAt: "new-growth-published" },
    }),
    readGrowthRanksBundle: async () => {
      return {
        cvSnapshot: null,
        cvTrendSnapshots: null,
        weeklyGrowthSnapshot: { generated_at: "new-growth", weekly: { fresh: true } },
        weeklyGrowthCovers: { missevan: { 2: "new-cover" }, manbo: {} },
        updatedAt: "",
        weeklyGrowthUpdatedAt: "new-growth",
      };
    },
  });

  const growthCache = __getRanksCacheForTest();
  assert.equal(growthResult.cacheStatus, "cold-refresh+growth-refresh");
  assert.deepEqual(growthCache.cvSnapshot, oldCvSnapshot);
  assert.deepEqual(growthCache.weeklyGrowthSnapshot, {
    generated_at: "new-growth",
    weekly: { fresh: true },
  });
});

test("admin non-force refresh rejects missing CV or growth snapshots without mutating cache", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");
  const oldCvSnapshot = { generated_at: "old-cv", rankings: { stable: true } };
  const oldGrowthSnapshot = { generated_at: "old-growth", rankings: { stable: true } };
  const oldMeta = {
    normal: { updatedAt: "same-normal", publishedAt: "same-normal-published" },
    cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
    growth: { updatedAt: "old-growth", publishedAt: "old-growth-published" },
  };
  const baseCache = {
    normalSnapshot: {
      _meta: { updated_at: "same-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: oldCvSnapshot,
    cvTrendSnapshots: { stable: true },
    weeklyGrowthSnapshot: oldGrowthSnapshot,
    weeklyGrowthCovers: { missevan: { 1: "old-cover" }, manbo: {} },
    normalUpdatedAt: "same-normal",
    meta: oldMeta,
    response: null,
  };

  __setRanksCacheForTest({
    ...baseCache,
    cvUpdatedAt: "old-cv",
    weeklyGrowthUpdatedAt: "same-growth",
  });
  await assert.rejects(
    () => refreshAdminRanksCacheTarget({
      target: "ranks:cv",
      force: false,
      readRanksMeta: async () => ({
        normal: { updatedAt: "same-normal" },
        cv: { updatedAt: "new-cv" },
        growth: { updatedAt: "same-growth" },
      }),
      readCvRanksBundle: async () => {
        return { cvSnapshot: null, updatedAt: "" };
      },
    }),
    /CV ranks snapshot is unavailable/
  );
  assert.deepEqual(__getRanksCacheForTest().cvSnapshot, oldCvSnapshot);
  assert.equal(__getRanksCacheForTest().cvUpdatedAt, "old-cv");
  assert.deepEqual(__getRanksCacheForTest().meta, oldMeta);

  __setRanksCacheForTest({
    ...baseCache,
    cvUpdatedAt: "same-cv",
    weeklyGrowthUpdatedAt: "old-growth",
  });
  await assert.rejects(
    () => refreshAdminRanksCacheTarget({
      target: "ranks:growth",
      force: false,
      readRanksMeta: async () => ({
        normal: { updatedAt: "same-normal" },
        cv: { updatedAt: "same-cv" },
        growth: { updatedAt: "new-growth" },
      }),
      readGrowthRanksBundle: async () => {
        return { weeklyGrowthSnapshot: null, weeklyGrowthUpdatedAt: "" };
      },
    }),
    /Weekly growth ranks snapshot is unavailable/
  );
  assert.deepEqual(__getRanksCacheForTest().weeklyGrowthSnapshot, oldGrowthSnapshot);
  assert.equal(__getRanksCacheForTest().weeklyGrowthUpdatedAt, "old-growth");
  assert.deepEqual(__getRanksCacheForTest().meta, oldMeta);
});

test("admin ranks partial refresh updates only the requested meta branch", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");

  __setRanksCacheForTest({
    normalSnapshot: {
      _meta: { updated_at: "old-normal" },
      missevan: { ranks: {}, dramas: {} },
      manbo: { ranks: {}, dramas: {} },
    },
    peakTrendSnapshot: null,
    cvSnapshot: { generated_at: "old-cv", rankings: {} },
    cvTrendSnapshots: { old: true },
    normalUpdatedAt: "old-normal",
    cvUpdatedAt: "old-cv",
    meta: {
      normal: { updatedAt: "old-normal", publishedAt: "old-normal-published" },
      cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
    },
    response: null,
  });

  await refreshAdminRanksCacheTarget({
    target: "ranks:normal",
    force: true,
    readRanksMeta: async () => ({
      normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
      cv: { updatedAt: "unrequested-cv", publishedAt: "unrequested-cv-published" },
    }),
    readNormalRanksBundle: async () => ({
      snapshot: {
        _meta: { updated_at: "new-normal" },
        missevan: { ranks: {}, dramas: {} },
        manbo: { ranks: {}, dramas: {} },
      },
      peakTrendSnapshot: null,
      updatedAt: "new-normal",
    }),
    readCvRanksBundle: async () => {
      throw new Error("unrequested CV bundle should not be read");
    },
  });

  const cache = __getRanksCacheForTest();
  assert.equal(cache.normalUpdatedAt, "new-normal");
  assert.equal(cache.cvUpdatedAt, "old-cv");
  assert.deepEqual(cache.cvSnapshot, { generated_at: "old-cv", rankings: {} });
  assert.deepEqual(cache.meta, {
    normal: { updatedAt: "new-normal", publishedAt: "new-normal-published" },
    cv: { updatedAt: "old-cv", publishedAt: "old-cv-published" },
    growth: { updatedAt: "", publishedAt: "" },
  });
});

test("admin ranks non-force refresh does not poison a cold cache when meta is unavailable", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { __getRanksCacheForTest, __setRanksCacheForTest, refreshAdminRanksCacheTarget } = await import("./server.js");

  __setRanksCacheForTest({
    normalSnapshot: null,
    peakTrendSnapshot: null,
    cvSnapshot: null,
    normalUpdatedAt: "",
    cvUpdatedAt: "",
    response: null,
    loadedAt: 0,
  });

  const result = await refreshAdminRanksCacheTarget({
    target: "ranks",
    force: false,
    readRanksMeta: async () => null,
    readNormalRanksBundle: async () => {
      throw new Error("normal bundle should not be read without meta change");
    },
    readCvRanksBundle: async () => {
      throw new Error("CV bundle should not be read without meta change");
    },
  });

  assert.equal(result.success, true);
  assert.equal(__getRanksCacheForTest().response, null);
});

test("rank response cache validator changes when schema, rank versions or published times update", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator } = await import("./server.js");

  const response = buildNormalizedRanksResponse({});
  assert.notEqual(
    getRanksResponseCacheValidator(response),
    getRanksResponseCacheValidator({ ...response, schemaVersion: 6 })
  );

  const normalVersion = "2026-06-12T23:10:00+00:00";
  const firstResponse = {
    schemaVersion: 9,
    updatedAt: normalVersion,
    cvSummary: { updatedAt: "2026-06-12T04:04:24+00:00" },
    meta: {
      normal: { publishedAt: "2026-06-12T23:15:00+00:00" },
      cv: { publishedAt: "2026-06-12T04:10:00+00:00" },
    },
  };
  const updatedCvSummary = { ...firstResponse, cvSummary: { updatedAt: "2026-06-13T04:04:24+00:00" } };
  const updatedPublication = {
    ...firstResponse,
    meta: {
      normal: { publishedAt: "2026-06-13T23:15:00+00:00" },
      cv: { publishedAt: "2026-06-13T04:10:00+00:00" },
    },
  };
  const firstValidator = getRanksResponseCacheValidator(firstResponse);
  assert.notEqual(firstValidator, getRanksResponseCacheValidator(updatedCvSummary));
  assert.notEqual(firstValidator, getRanksResponseCacheValidator(updatedPublication));
});

test("rank-derived caches expire by daily update cycle", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    getRankDerivedCacheCycleIdForConfig,
    isRankDerivedCacheEntryFreshForConfig,
  } = await import("./server.js");
  const config = {
    timeZone: "Asia/Shanghai",
    startHour: 7,
    endHour: 10,
    ttlMs: 10 * 60 * 1000,
  };

  assert.equal(
    getRankDerivedCacheCycleIdForConfig(Date.parse("2026-06-18T22:50:00.000Z"), config),
    "2026-06-18"
  );
  assert.equal(
    getRankDerivedCacheCycleIdForConfig(Date.parse("2026-06-19T00:40:00.000Z"), config),
    "2026-06-19"
  );

  assert.equal(
    isRankDerivedCacheEntryFreshForConfig(
      Date.parse("2026-06-18T22:50:00.000Z"),
      Date.parse("2026-06-19T02:10:00.000Z"),
      config
    ),
    false
  );

  assert.equal(
    isRankDerivedCacheEntryFreshForConfig(
      Date.parse("2026-06-19T00:40:00.000Z"),
      Date.parse("2026-06-19T02:10:00.000Z"),
      config
    ),
    true
  );

  assert.equal(
    isRankDerivedCacheEntryFreshForConfig(
      Date.parse("2026-06-19T00:40:00.000Z"),
      Date.parse("2026-06-19T00:55:00.000Z"),
      config
    ),
    false
  );

  assert.equal(
    isRankDerivedCacheEntryFreshForConfig(
      Date.parse("2026-06-19T00:40:00.000Z"),
      Date.parse("2026-06-19T22:00:00.000Z"),
      config
    ),
    true
  );

  assert.equal(
    isRankDerivedCacheEntryFreshForConfig(
      Date.parse("2026-06-19T00:40:00.000Z"),
      Date.parse("2026-06-19T23:01:00.000Z"),
      config
    ),
    false
  );
});


test("CV total and paid ranks aggregate only their own works into top series", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse } = await import("./server.js");
  const works = [
    { dramaId: "1", title: "第一季", viewCount: 60 },
    { dramaId: "2", title: "第二季", viewCount: 50 },
    { dramaId: "3", title: "独立作品", viewCount: 100 },
  ];
  const seriesIndex = buildCvSeriesIndex({ source: { platform: "猫耳", "series title": "两季系列", dramaIds: ["1", "2", "4"] } });
  const response = buildNormalizedRanksResponse({}, null, {
    rankings: { missevan: [{ cvName: "测试CV", works, workCount: 3, totalViewCount: 210 }] },
    paidRankings: { missevan: [{ cvName: "测试CV", works: [works[0], works[2]], workCount: 2, totalViewCount: 160 }] },
  }, { seriesIndex });
  const ranks = response.platforms.missevan.categories.find((category) => category.key === "cv").ranks;
  const total = ranks[0].items[0];
  assert.equal(total.workCount, 3);
  assert.equal(total.seriesCount, 2);
  assert.deepEqual(total.topSeries.map(({ title, playCount }) => [title, playCount]), [["两季系列", 110], ["独立作品", 100]]);
  assert.equal(total.works.length, 3);
  const paid = ranks[1].items[0];
  assert.equal(paid.seriesCount, 2);
  assert.deepEqual(paid.topSeries.map(({ title, playCount }) => [title, playCount]), [["独立作品", 100], ["两季系列", 60]]);
  assert.equal(paid.series[1].works.length, 1);
});


test("rank validators change for series merges, renames and recovery but remain stable on identical reads", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildNormalizedRanksResponse, getRanksResponseCacheValidator } = await import("./server.js");
  const snapshot = { generatedAt: "2026-10-12T00:00:00Z", rankings: { missevan: [{
    cvName: "测试CV", works: [
      { dramaId: "1", title: "第一季", viewCount: 60 },
      { dramaId: "2", title: "第二季", viewCount: 50 },
    ], workCount: 2, totalViewCount: 110,
  }] } };
  const record = { platform: "猫耳", "series title": "合并系列", dramaIds: ["1", "2"] };
  const build = (seriesIndex) => buildNormalizedRanksResponse({}, null, snapshot, { seriesIndex });
  const standalone = build(new Map());
  const index = buildCvSeriesIndex({ sample: record });
  const merged = build(index);
  const renamed = build(buildCvSeriesIndex({ sample: { ...record, "series title": "新系列名" } }));
  const getItem = (response) => response.platforms.missevan.categories.find(({ key }) => key === "cv").ranks[0].items[0];
  assert.equal(getItem(standalone).seriesCount, 2);
  assert.equal(getItem(merged).seriesCount, 1);
  assert.equal(standalone.cvSummary.updatedAt, merged.cvSummary.updatedAt);
  assert.notEqual(getRanksResponseCacheValidator(standalone), getRanksResponseCacheValidator(merged));
  assert.notEqual(getRanksResponseCacheValidator(merged), getRanksResponseCacheValidator(renamed));
  assert.equal(getRanksResponseCacheValidator(merged), getRanksResponseCacheValidator(build(new Map([...index].reverse()))));
  const { createCvSeriesStore } = await import("./server/services/cvSeriesStore.js");
  let fail = true;
  const store = createCvSeriesStore({ ttlMs: 100, readSnapshot: async () => {
    if (fail) throw new Error("offline");
    return { sample: record };
  } });
  await store.read({ now: 0 });
  const fallbackValidator = getRanksResponseCacheValidator(build(store.index));
  fail = false;
  await store.read({ now: 100 });
  const recoveredValidator = getRanksResponseCacheValidator(build(store.index));
  assert.notEqual(fallbackValidator, recoveredValidator);
  fail = true;
  await store.read({ now: 200 });
  assert.equal(getRanksResponseCacheValidator(build(store.index)), recoveredValidator);
});
