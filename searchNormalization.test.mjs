import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

test("rank view keywords flow unchanged into keywordText for single and all-rank views", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeUsageLogFields } = await import("./server.js");
  const { buildRanksViewUsagePayload } = await import("./src/app/app-utils.js");
  const category = { key: "new", label: "新品榜", ranks: [{ key: "new_daily", label: "日榜" }, { key: "new_weekly", label: "周榜" }] };
  for (const [rank, showAllRanks, expected] of [
    [category.ranks[0], false, "新品日榜"],
    [category.ranks[1], false, "新品周榜"],
    [category.ranks[1], true, "新品榜"],
  ]) {
    const payload = buildRanksViewUsagePayload({ platform: "missevan", category, rank, showAllRanks });
    assert.equal(normalizeUsageLogFields(payload, "ranks").keywordText, expected);
  }
});

test("new drama id normalization preserves long Manbo ids as strings", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeNewDramaIdsForPlatform } = await import("./server.js");
  const ids = ["2235647356781461610", "2235627191910006844"];

  assert.deepEqual(
    normalizeNewDramaIdsForPlatform("manbo", [ids[0], ids[1], ids[0], "invalid", ""]),
    ids
  );
  assert.ok(normalizeNewDramaIdsForPlatform("manbo", ids).every((id) => typeof id === "string"));
  assert.deepEqual(normalizeNewDramaIdsForPlatform("missevan", [123, "123", "456"]), ["123", "456"]);
  assert.deepEqual(normalizeNewDramaIdsForPlatform("invalid", ids), []);
});

test("Manbo library normalization preserves positional long CV ids as strings", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeManboLibraryRecord } = await import("./server.js");
  const cvIds = ["2028968973537640401", "2235627191910006844"];
  const normalized = normalizeManboLibraryRecord({
    dramaId: "2235647356781461610",
    name: "测试作品",
    mainCvIds: [cvIds[0], cvIds[1], cvIds[0]],
    alias: "旧别名",
    aliases: ["已有别名"],
  });

  assert.deepEqual(normalized.mainCvIds, [cvIds[0], cvIds[1], cvIds[0]]);
  assert.deepEqual(normalized.aliases, ["已有别名", "旧别名"]);
  assert.ok(normalized.mainCvIds.every((id) => typeof id === "string"));

  const positional = normalizeManboLibraryRecord({
    dramaId: "1",
    name: "位置映射",
    mainCvNames: ["甲", "", "乙"],
    mainCvNicknames: ["甲", "缺失本名", "乙"],
    mainCvIds: ["11", Number("2028968973537640401"), "33"],
  });
  assert.deepEqual(positional.mainCvNames, ["甲", "", "乙"]);
  assert.deepEqual(positional.mainCvIds, ["11", "", "33"]);
});

test("CV profile library availability requires both platform snapshots", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { hasCvProfileLibraryData } = await import("./server.js");

  assert.equal(hasCvProfileLibraryData([{ dramaId: "1" }], [{ dramaId: "2" }]), true);
  assert.equal(hasCvProfileLibraryData([], [{ dramaId: "2" }]), false);
  assert.equal(hasCvProfileLibraryData([{ dramaId: "1" }], []), false);
  assert.equal(hasCvProfileLibraryData(null, [{ dramaId: "2" }]), false);
});

function buildMissevanSearchRecord(title, dramaId) {
  return {
    dramaId,
    soundIds: [],
    title,
    seriesTitle: "",
    cvnames: {},
    cvroles: {},
    author: "",
    catalog: 89,
  };
}

function buildManboSearchRecord(name, dramaId) {
  return {
    dramaId,
    name,
    aliases: [],
    mainCvNicknames: [],
    mainCvNames: [],
    mainCvRoleNames: [],
    seriesTitle: "",
    author: "",
    catalogName: "",
  };
}

test("Missevan library search matches explicit aliases without changing original records", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    { ...buildMissevanSearchRecord("我嗑了对家X我的CP", "21102"), aliases: ["嗑对家"] },
    { ...buildMissevanSearchRecord("沙子，时间，雨树", "94825"), aliases: ["时间沙子"] },
    { ...buildMissevanSearchRecord("我只喜欢你的人设 第一季", "29154"), aliases: ["我喜欢你的人设"] },
  ];
  const before = structuredClone(records);
  for (const record of records) {
    const result = searchMissevanLibraryRecords(records, record.aliases[0], null, "strict");
    assert.deepEqual(result, [record]);
    assert.equal(result[0], record);
  }
  for (const query of ["时间沙子", "时间", "间沙"]) {
    assert.deepEqual(searchMissevanLibraryRecords(records, query).map((item) => item.dramaId), ["94825"]);
  }
  assert.deepEqual(records, before);
});

test("Missevan alias pinyin supports precomputed units and the dynamic fallback", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const { buildCombinedPinyinSearchUnits } = await import("./shared/pinyinSearchUtils.js");
  const record = { ...buildMissevanSearchRecord("City of Angels 全一季", "87409"), aliases: ["天使之城"] };
  for (const candidate of [
    record,
    { ...record, searchPinyinUnits: [] },
    { ...record, searchPinyinUnits: buildCombinedPinyinSearchUnits([record.title, record.aliases]) },
  ]) {
    for (const query of ["tianshizhicheng", "tszc"]) {
      assert.equal(searchMissevanLibraryRecords([candidate], query, null, "strict")[0], candidate);
    }
  }
});

test("Missevan alias compatibility handles Traditional Chinese and optional internal 的", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  for (const [alias, query] of [["囂張的故事", "嚣张故事"], ["嚣张的故事", "囂張故事"]]) {
    const record = { ...buildMissevanSearchRecord("另一部作品", "101"), aliases: [alias], cover: "original-cover" };
    assert.deepEqual(searchMissevanLibraryRecords([record], query, null, "strict"), []);
    assert.equal(searchMissevanLibraryRecords([record], query, null, "compatible")[0], record);
    assert.equal(searchMissevanLibraryRecords([record], query)[0], record);
    assert.deepEqual(record.aliases, [alias]);
  }
});

test("Missevan alias matching preserves title priority and supports records without aliases", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  for (const query of ["时间沙子", "时间", "间沙"]) {
    const titleMatch = buildMissevanSearchRecord("时间沙子", "101");
    const aliasMatch = { ...buildMissevanSearchRecord("另一部作品", "999"), aliases: ["时间沙子"] };
    assert.deepEqual(searchMissevanLibraryRecords([aliasMatch, titleMatch], query).map((item) => item.dramaId), ["101", "999"]);
  }
  for (const record of [
    buildMissevanSearchRecord("我嗑了对家X我的CP", "21102"),
    { ...buildMissevanSearchRecord("我嗑了对家X我的CP", "21102"), aliases: [] },
  ]) {
    assert.equal(searchMissevanLibraryRecords([record], "我嗑了对家")[0], record);
    assert.deepEqual(searchMissevanLibraryRecords([record], "嗑对家"), []);
  }
});

test("the active Missevan library supplies search aliases and ordered playback fallbacks", async () => {
  const script = `
    import assert from "node:assert/strict";
    import { createHash } from "node:crypto";
    const nativeFetch = globalThis.fetch;
    const snapshots = {
      "missevan:info:v2": JSON.stringify({
        21102: { dramaId: 21102, title: "我嗑了对家X我的CP", aliases: ["嗑对家"] },
        94825: { dramaId: 94825, title: "沙子，时间，雨树", aliases: ["时间沙子"] },
        29154: { dramaId: 29154, title: "我只喜欢你的人设 第一季", aliases: ["我喜欢你的人设"] },
        87409: { dramaId: 87409, title: "City of Angels 全一季", alias: " 天使之城 ", aliases: ["天使城", "天使城", null, ""] },
        101: { dramaId: 101, title: "正常作品" },
        102: { dramaId: 102, title: "旧的作品", aliases: [] },
        103: { dramaId: 103, title: "另一部作品", aliases: ["囂張的故事"] },
        104: { dramaId: 104, title: "磕CP" },
        105: { dramaId: 105, title: "备用播放量", soundIds: [11, 12, 13, 14] },
        106: { dramaId: 106, title: "备用播放量不可用", soundIds: [21, 22, 23, 24] },
        109: { dramaId: 109, title: "正常付费目录", paidSoundIds: [999] },
        110: { dramaId: 110, title: "完整备用分集", soundIds: [41, 42] },
        111: { dramaId: 111, title: "不完整备用分集", soundIds: [51, 52] },
        112: { dramaId: 112, title: "部分备用分集付费状态未知", soundIds: [61, 62, 63] },
        113: { dramaId: 113, title: "付费列表兜底", soundIds: [71, 72, 73], paidSoundIds: [72, "73", "72", 0, "bad"], price: 279, vip_price: 0, episode_price: 0 },
        114: { dramaId: 114, title: "未缓存付费列表", soundIds: [81] },
        115: { dramaId: 115, title: "主音频无效", soundIds: [0, 90], paidSoundIds: [0, "bad", "91", 92], episode_price: 20 },
        116: { dramaId: 116, title: "代理目录禁止", soundIds: [93], paidSoundIds: [93] },
        117: { dramaId: 117, title: "历史 VIP 价格", soundIds: [94], paidSoundIds: [94], vip_price: 199 },
      }),
      "manbo:info:v2": JSON.stringify({ records: [] }),
      "cvid-map:v1": JSON.stringify([]),
    };
    for (const [dataKey, raw] of Object.entries(snapshots)) {
      const metaKey = dataKey === "cvid-map:v1" ? "cvid-map:meta:v1" : dataKey.replace(":info:v2", ":info:meta:v2");
      snapshots[metaKey] = JSON.stringify({
        schemaVersion: dataKey === "cvid-map:v1" ? 1 : 2,
        dataKey, updatedAt: "2026-10-14T00:00:00Z",
        contentSha1: createHash("sha1").update(raw).digest("hex"), bytes: Buffer.byteLength(raw),
      });
    }
    snapshots["missevan:patchinfo:v2"] = JSON.stringify({ 113: { 71: "预告", 72: "第一集", 999: "目录之外" } });
    let externalCalls = 0;
    let patchReads = 0;
    let abortPlaybackProbe;
    let holdCatalog;
    let holdTitles;
    const coldLibraryLoad = Promise.withResolvers();
    const firstColdCatalogRequest = Promise.withResolvers();
    const secondColdCatalogRequest = Promise.withResolvers();
    let coldCatalogRequests = 0;
    let coldMetadataReads = 0;
    let libraryLoading = true;
    const playbackCalls = [];
    let playbackEnabled = false;
    console.log = console.error = () => {};
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).startsWith("http://127.0.0.1:")) return nativeFetch(url, options);
      if (playbackEnabled && new URL(url).hostname === "catalog-primary.test") {
        const query = new URL(url).searchParams;
        if (query.get("sound_id") === "95") {
          playbackCalls.push("primary:95");
          return new Response("", { status: 418 });
        }
        if (query.get("drama_id") === "118") {
          playbackCalls.push("primary:118");
          return Response.json({ success: true, info: { drama: { id: 118, subscription_num: 61 } } });
        }
        playbackCalls.push("primary:" + new URL(url).searchParams.get("drama_id"));
        return new Response("", { status: 403 });
      }
      if (playbackEnabled && new URL(url).hostname === "catalog-secondary.test" &&
          new URL(url).searchParams.get("sound_id") === "95") {
        playbackCalls.push("secondary:95");
        return new Response("", { status: 418 });
      }
      if (playbackEnabled && new URL(url).hostname === "www.missevan.com") {
        const request = new URL(url);
        const dramaId = Number(request.searchParams.get("drama_id"));
        const soundId = Number(request.searchParams.get("sound_id"));
        const dramaResponse = (id, view_count, episodes = [], subscription_num = 999) => Response.json({
          success: true, info: {
            drama: { id, view_count, subscription_num, updated_at: "2026-12-10" },
            episodes: { episode: episodes },
            sound: { view_count: 999 },
          },
        });
        if (request.pathname === "/dramaapi/getdrama") {
          playbackCalls.push(dramaId);
          if (libraryLoading && dramaId === 113) {
            coldCatalogRequests++;
            if (coldCatalogRequests === 1) firstColdCatalogRequest.resolve();
            if (coldCatalogRequests === 2) secondColdCatalogRequest.resolve();
          }
          if (holdCatalog && dramaId === 113) return holdCatalog(options.signal);
          if ([113, 114, 115, 117].includes(dramaId)) return new Response("", { status: 403 });
          if (dramaId === 116) return new Response("", { status: 418 });
          if (dramaId === 108) return dramaResponse(108, 20);
          if (dramaId === 109) return dramaResponse(109, null, [{ sound_id: 31, need_pay: 1 }]);
          if (dramaId === 119) return dramaResponse(119, null, [], 61);
          return Response.json({ success: false });
        }
        if (request.pathname === "/dramaapi/getdramabysound") {
          playbackCalls.push(soundId);
          if (soundId === 11) return dramaResponse(999, 123);
          if (soundId === 12) return dramaResponse(105, null);
          if (soundId === 13) return dramaResponse(105, 0, [], null);
          if (soundId === 24) return dramaResponse(106, 123);
          if (soundId === 31) return dramaResponse(109, 500);
          if (soundId === 91) return dramaResponse(115, 250);
          if (soundId === 41) return dramaResponse(110, null, [
            { sound_id: 41, price: 10 }, { sound_id: 42, vip_free: 1 },
          ]);
          if (soundId === 51) return dramaResponse(111, 30, [{ sound_id: 51, need_pay: 1 }]);
          if (soundId === 61) return dramaResponse(112, 30, [
            { sound_id: 61, need_pay: 0 }, { sound_id: 62, price: 0 }, { sound_id: 63 },
          ]);
          if (soundId === 71) return dramaResponse(113, null);
          if (soundId === 72) return dramaResponse(113, 1234);
          if (soundId === 95) return new Response("", { status: 418 });
          if (soundId === 96) {
            abortPlaybackProbe();
            throw options.signal.reason;
          }
          return Response.json({ success: false });
        }
        if (request.pathname === "/sound/getsound") {
          const id = Number(request.searchParams.get("soundid"));
          playbackCalls.push("sound:" + id);
          const sound = id === 71 ? {} : id === 72 ? { view_count: "0" } : { view_count: "invalid" };
          return Response.json({ success: true, info: { sound } });
        }
        if (request.pathname === "/reward/drama-reward-detail") {
          playbackCalls.push("reward");
          return Response.json({ info: { reward_num: 1 } });
        }
        if (request.pathname === "/reward/user-reward-rank") {
          playbackCalls.push("ranking");
          return Response.json({ info: { list: [] } });
        }
        if (request.pathname === "/sound/getdm") {
          playbackCalls.push("dm:" + request.searchParams.get("soundid"));
          return new Response('<i><d p="1,1,25,0,0,0,uid1,1">test</d></i>');
        }
      }
      if (String(url) !== "https://redis.test") {
        externalCalls++;
        throw new Error("Unexpected external API call");
      }
      const [command, ...keys] = JSON.parse(options.body);
      if (command === "GET" && keys[0] === "missevan:patchinfo:v2") {
        patchReads++;
        if (holdTitles) return holdTitles(options.signal);
      }
      if (command === "MGET") {
        if (libraryLoading && keys.includes("missevan:info:meta:v2")) {
          coldMetadataReads++;
          await coldLibraryLoad.promise;
        }
        return Response.json({ result: keys.map((key) => snapshots[key] ?? null) });
      }
      if (command === "GET") return Response.json({ result: snapshots[keys[0]] ?? null });
      if (command === "HGETALL" || command === "SMEMBERS") return Response.json({ result: [] });
      throw new Error("Unexpected Redis command: " + command);
    };
    const { fetchSearchCardMetrics, startServer } = await import("./server.js");
    const { isPaidEpisode, isMemberEpisode } = await import("./shared/episodeRules.js");
    const server = await startServer(0, { host: "127.0.0.1" });
    const origin = "http://127.0.0.1:" + server.address().port;
    const post = async (path, body) => (await nativeFetch(origin + path, {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })).json();
    const pollTaskWhile = async (task, statuses) => {
      assert.ok(task.taskId, JSON.stringify(task));
      for (let attempt = 0; attempt < 100 && statuses.includes(task.status); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        task = await (await nativeFetch(origin + "/stat-tasks/" + task.taskId)).json();
      }
      return task;
    };
    const waitForTask = async (body) => {
      const task = await pollTaskWhile(
        await post("/stat-tasks", { platform: "missevan", ...body }),
        ["queued", "running"]
      );
      assert.equal(task.status, "completed", JSON.stringify(task));
      return task.result;
    };
    try {
      playbackEnabled = true;
      const disconnected = Promise.withResolvers();
      server.prependOnceListener("request", (req, res) => {
        res.once("close", () => setImmediate(() => disconnected.resolve(req)));
      });
      const client = new AbortController();
      const historicalBatch = (signal) => nativeFetch(origin + "/getdramas", {
        method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ drama_ids: [113], allow_historical_episodes: true }),
        signal,
      });
      const abandonedBatch = historicalBatch(client.signal);
      await firstColdCatalogRequest.promise;
      const activeBatch = historicalBatch();
      await secondColdCatalogRequest.promise;
      await new Promise(setImmediate);
      client.abort();
      await assert.rejects(abandonedBatch, { name: "AbortError" });
      const closedRequest = await disconnected.promise;
      assert.equal(closedRequest.listeners("aborted").some((listener) => listener.name === "abort"), false);
      assert.equal(coldMetadataReads, 1);
      assert.equal(patchReads, 0);
      await assert.rejects(
        fetchSearchCardMetrics("missevan", 113, 71, AbortSignal.timeout(30), { soundMetricsOnly: true }),
        { name: "TimeoutError" },
      );
      const coldPartialMetrics = await fetchSearchCardMetrics("missevan", 119, 96, AbortSignal.timeout(100), {
        metricsRequestSignal: new AbortController().signal,
      });
      assert.deepEqual(coldPartialMetrics.metrics, { view_count: null, subscription_num: 61, reward_num: null });
      const pendingPlayback = await pollTaskWhile(await post("/stat-tasks", {
        platform: "missevan", taskType: "play_count",
        episodes: [{ drama_id: 113, sound_id: 71, historical_episodes: true }],
      }), ["queued"]);
      assert.equal(pendingPlayback.status, "running");
      const cancelledPlayback = await post("/stat-tasks/" + pendingPlayback.taskId + "/cancel", {});
      assert.equal(cancelledPlayback.status, "cancelled");
      const ordinaryPlayback = await waitForTask({
        taskType: "play_count", episodes: [{ drama_id: 108, sound_id: 72 }],
      });
      assert.equal(ordinaryPlayback.playCountFailed, false);
      assert.equal(coldMetadataReads, 1);
      assert.equal(patchReads, 0);
      libraryLoading = false;
      coldLibraryLoad.resolve();
      const [loaded] = await (await activeBatch).json();
      assert.equal(loaded.info.episodes.episode[1].name, "第一集");
      assert.equal(patchReads, 1);
      assert.deepEqual(playbackCalls.splice(0), [113, 113, 119, "sound:72"]);
      playbackEnabled = false;
      for (const [keyword, id, title] of [
        ["嗑对家", 21102, "我嗑了对家X我的CP"],
        ["时间沙子", 94825, "沙子，时间，雨树"],
        ["我喜欢你的人设", 29154, "我只喜欢你的人设 第一季"],
        ["天使之城", 87409, "City of Angels 全一季"],
        ["天使城", 87409, "City of Angels 全一季"],
        ["tianshizhicheng", 87409, "City of Angels 全一季"],
        ["tszc", 87409, "City of Angels 全一季"],
        ["嚣张故事", 103, "另一部作品"],
        ["正常作品", 101, "正常作品"],
        ["旧的作品", 102, "旧的作品"],
        ["磕CP", 104, "磕CP"],
      ]) {
        const response = await nativeFetch(origin + "/unified-search?keyword=" + encodeURIComponent(keyword));
        assert.equal(response.status, 200, keyword);
        const payload = await response.json();
        assert.equal(payload.success, true, keyword);
        assert.equal(payload.meta.usedApiFallback, false, keyword);
        assert.equal(payload.results.missevan.meta.source, "library", keyword);
        assert.deepEqual(payload.results.missevan.results.map((item) => [item.id, item.name]), [[id, title]], keyword);
        if (id === 103) continue; // Suggestions retain their existing strict compatibility policy.
        const suggestions = await (await nativeFetch(origin + "/search-suggestions?keyword=" + encodeURIComponent(keyword))).json();
        assert.equal(suggestions.suggestions[0]?.id, String(id), keyword);
        assert.equal(suggestions.suggestions[0]?.name, title, keyword);
      }
      for (const route of ["/unified-search", "/search", "/manbo/search"]) {
        const response = await nativeFetch(origin + route + "?keyword=" + encodeURIComponent("磕C"));
        assert.equal(response.status, 200, route);
        const payload = await response.json();
        const platformResults = route === "/unified-search"
          ? [payload.results.missevan, payload.results.manbo]
          : [payload];
        for (const result of platformResults) {
          assert.equal(result.meta.keywordTooShort, true, route);
          assert.match(result.message, /1 个汉字加 2 位字母/);
        }
      }
      assert.equal(externalCalls, 0);
      playbackEnabled = true;
      const fetchMetrics = (id, soundId, options = {}) => nativeFetch(origin + "/search-card-metrics", {
        method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ platform: "missevan", id, soundId, ...options }),
      });
      const recovered = await fetchMetrics(105, 11);
      assert.equal(recovered.status, 200);
      const fallback = await recovered.json();
      assert.deepEqual(fallback.metrics, { view_count: 0, subscription_num: 999, reward_num: null });
      assert.equal(fallback.details_unavailable, true);
      assert.deepEqual(fallback.card_patch, {});
      assert.deepEqual(playbackCalls.splice(0), [105, 11, 12, 13]);
      const getDetails = await nativeFetch(origin + "/getdramas", {
        method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ drama_ids: [105, 108, 109, 110, 111, 112], sound_id_map: { 105: 13, 110: 41, 111: 51, 112: 61 } }),
      });
      const [unavailable, complete, lackingPlayback, bySound, partial, unknownPayment] = await getDetails.json();
      assert.equal(unavailable.success, false);
      assert.equal(complete.info.drama.view_count, 20);
      assert.equal(lackingPlayback.info.drama.view_count, null);
      assert.equal(lackingPlayback.info.episodes.episode[0].sound_id, 31);
      assert.equal(bySound.info.drama.view_count, null);
      const [paid, member] = bySound.info.episodes.episode;
      assert.equal(paid.sound_id, 41);
      assert.equal(isPaidEpisode("missevan", paid), true);
      assert.equal(member.sound_id, 42);
      assert.equal(isMemberEpisode("missevan", member), true);
      assert.equal(paid.payment_status_unknown, undefined);
      assert.equal(member.payment_status_unknown, undefined);
      assert.equal(partial.success, false);
      assert.equal(unknownPayment.success, true);
      assert.deepEqual(unknownPayment.info.episodes.episode.map(({ sound_id, need_pay, price, payment_status_unknown }) =>
        [sound_id, need_pay, price, payment_status_unknown]), [
        [61, 0, null, undefined], [62, null, 0, true], [63, null, null, true],
      ]);
      assert.deepEqual(playbackCalls.splice(0), [105, 13, 108, 109, 110, 41, 111, 51, 112, 61]);
      const recoveredPlayback = await fetchMetrics(109, 31);
      assert.deepEqual((await recoveredPlayback.json()).metrics,
        { view_count: 500, subscription_num: 999, reward_num: null });
      assert.deepEqual(playbackCalls.splice(0), [109, 31]);
      const ordinaryMetrics = await fetchMetrics(108);
      const ordinary = await ordinaryMetrics.json();
      assert.deepEqual(ordinary.metrics, { view_count: 20, subscription_num: 999, reward_num: 1 });
      assert.equal(ordinary.details_unavailable, undefined);
      assert.deepEqual(playbackCalls.splice(0), [108, "reward"]);
      const completeFallback = await fetchMetrics(112, 61);
      assert.equal((await completeFallback.json()).details_unavailable, undefined);
      assert.deepEqual(playbackCalls.splice(0), [112, 61]);
      const exhausted = await fetchMetrics(106, 24);
      assert.equal(exhausted.status, 502);
      assert.deepEqual(playbackCalls.splice(0), [106, 21, 22, 23]);
      assert.equal((await fetchMetrics(107)).status, 502);
      assert.deepEqual(playbackCalls.splice(0), [107]);
      const followOnly = await fetchMetrics(110, 41, { soundMetricsOnly: true });
      assert.equal(followOnly.status, 200);
      assert.deepEqual((await followOnly.json()).metrics, { view_count: null, subscription_num: 999, reward_num: null });
      assert.deepEqual(playbackCalls.splice(0), [41, 42]);
      const [paidFallback, noPaidIds, normalPaid] = await post("/getdramas", {
        drama_ids: [113, 114, 109],
        sound_id_map: { 113: 71, 114: 81, 109: 31 },
        allow_paid_id_fallback: true,
      });
      assert.equal(paidFallback.info.paid_id_fallback, true);
      assert.equal(paidFallback.info.historical_episodes, true);
      const fallbackEpisodes = paidFallback.info.episodes.episode;
      assert.deepEqual(fallbackEpisodes.map((episode) => episode.sound_id), [72, 73]);
      assert.deepEqual(fallbackEpisodes.map((episode) => episode.name), ["第一集", "分集标题暂不可用"]);
      assert.ok(fallbackEpisodes.every((episode) => isPaidEpisode("missevan", episode)));
      const { historical_card: noPaidCard, ...catalogFailure } = noPaidIds;
      assert.deepEqual(catalogFailure, { success: false, id: 114, accessDenied: false, catalog_forbidden: true });
      assert.equal(noPaidCard.sound_id, 81);
      assert.equal(noPaidCard.metrics_by_sound, true);
      assert.equal(paidFallback.info.historical_card.name, "付费列表兜底");
      assert.equal(paidFallback.info.historical_card.sound_id, 71);
      assert.equal(normalPaid.info.paid_id_fallback, undefined);
      assert.equal(normalPaid.info.episodes.episode[0].sound_id, 31);
      assert.deepEqual(playbackCalls.splice(0), [113, 114, 109]);
      const patchReadsBeforeImport = patchReads;
      const [historical, unknownHistorical, normalImport] = await post("/getdramas", {
        drama_ids: [113, 114, 109],
        sound_id_map: { 113: 71, 114: 81, 109: 31 },
        allow_historical_episodes: true,
      });
      assert.equal(historical.info.historical_episodes, true);
      assert.deepEqual(historical.info.episodes.episode.map(({ sound_id, need_pay, name }) =>
        [sound_id, need_pay, name]), [
        [71, 0, "预告"],
        [72, 1, "第一集"],
        [73, 1, "分集标题暂不可用"],
      ]);
      assert.deepEqual(unknownHistorical.info.episodes.episode.map(({ sound_id, need_pay, payment_status_unknown }) =>
        [sound_id, need_pay, payment_status_unknown]), [[81, null, true]]);
      assert.equal(normalImport.info.historical_episodes, undefined);
      assert.equal(normalImport.info.episodes.episode[0].sound_id, 31);
      assert.deepEqual(playbackCalls.splice(0), [113, 114, 109]);
      assert.equal(patchReads, patchReadsBeforeImport + 1);
      for (const { sound_id } of fallbackEpisodes) {
        const summary = await post("/getsounddanmaku", { sound_id });
        assert.equal(summary.success, true);
        assert.equal(summary.danmaku, 1);
      }
      assert.deepEqual(playbackCalls.splice(0), ["dm:72", "dm:73"]);
      const [ordinaryImport] = await post("/getdramas", { drama_ids: [113] });
      assert.equal(ordinaryImport.success, false);
      assert.equal(ordinaryImport.catalog_forbidden, undefined);
      playbackCalls.splice(0);
      const soundOnly = await fetchMetrics(109, 31, { soundMetricsOnly: true });
      assert.equal(soundOnly.status, 200);
      const soundMetrics = await soundOnly.json();
      assert.deepEqual(soundMetrics.metrics, { view_count: 500, subscription_num: 999, reward_num: null });
      assert.equal(soundMetrics.details_unavailable, true);
      assert.deepEqual(playbackCalls.splice(0), [31]);
      const [paidOnly] = await post("/getdramas", { drama_ids: [115], allow_paid_id_fallback: true });
      assert.equal(paidOnly.info.historical_card.sound_id, 91);
      assert.deepEqual(paidOnly.info.episodes.episode.map(({ sound_id }) => sound_id), [91, 92]);
      const paidOnlyMetricsResponse = await fetchMetrics(115, paidOnly.info.historical_card.sound_id, { soundMetricsOnly: true });
      assert.equal(paidOnlyMetricsResponse.status, 200);
      assert.deepEqual((await paidOnlyMetricsResponse.json()).metrics, { view_count: 250, subscription_num: 999, reward_num: null });
      assert.deepEqual(playbackCalls.splice(0), [115, 91]);
      const oldCardMetricsResponse = await fetchMetrics(115, 0, { soundMetricsOnly: true });
      assert.equal(oldCardMetricsResponse.status, 200);
      assert.deepEqual(playbackCalls.splice(0), [91]);
      const staleCardMetricsResponse = await fetchMetrics(115, 90, { soundMetricsOnly: true });
      assert.equal(staleCardMetricsResponse.status, 200);
      assert.deepEqual(playbackCalls.splice(0), [90, 91]);
      const checkPlayback = async (ids, historical, failed, total, requests) => {
        const result = await waitForTask({
          taskType: "play_count",
          episodes: ids.map((sound_id) => ({ drama_id: 113, sound_id, historical_episodes: historical })),
        });
        assert.equal(result.playCountResults[0].playCountFailed, failed);
        assert.equal(result.playCountFailed, failed);
        assert.equal(result.playCountTotal, total);
        assert.deepEqual(playbackCalls.splice(0), requests);
      };
      await checkPlayback([71, 72], true, true, 0, ["sound:71", "sound:72"]);
      await checkPlayback([72, 73], true, true, 0, ["sound:72", "sound:73"]);
      await checkPlayback([72], true, false, 0, ["sound:72"]);
      await checkPlayback([71, 72], false, false, 0, ["sound:71", "sound:72"]);
      await checkPlayback([71, 72, 73], true, false, 1234, [71, 72]);
      const patchReadsBeforeRevenue = patchReads;
      const [seasonRevenue, episodeRevenue, vipRevenue, rewardOnly, currentRevenue] = await post("/getdramas", {
        drama_ids: [113, 115, 117, 114, 109], allow_historical_revenue: true,
      });
      assert.deepEqual([seasonRevenue.info.drama.pay_type, seasonRevenue.info.drama.price], [2, 279]);
      assert.deepEqual(seasonRevenue.info.episodes.episode.map(({ sound_id }) => sound_id), [72, 73]);
      assert.equal(seasonRevenue.info.historical_episodes, true);
      assert.deepEqual([episodeRevenue.info.drama.pay_type, episodeRevenue.info.drama.price], [1, 20]);
      assert.deepEqual([vipRevenue.info.drama.is_member, vipRevenue.info.drama.member_price], [true, 199]);
      assert.deepEqual(vipRevenue.info.episodes.episode, []);
      assert.equal(rewardOnly.info.reward_only_fallback, true);
      assert.equal(currentRevenue.info.historical_revenue, undefined);
      assert.deepEqual(playbackCalls.splice(0), [113, 115, 117, 114, 109]);
      assert.equal(patchReads, patchReadsBeforeRevenue + 1);
      const [preflight] = await post("/getdramas", {
        drama_ids: [113], allow_historical_revenue: true, skip_historical_episode_titles: true,
      });
      assert.equal(preflight.info.historical_revenue, true);
      assert.equal(patchReads, patchReadsBeforeRevenue + 1);
      assert.deepEqual(playbackCalls.splice(0), [113]);
      const revenue = await waitForTask({
        taskType: "revenue", dramaIds: [113], historicalRevenueDramaIds: [113],
      });
      assert.equal(patchReads, patchReadsBeforeRevenue + 2);
      assert.equal(revenue.episodeDetails.find((episode) => episode.episodeId === "72")?.title, "第一集");
      assert.ok(!playbackCalls.splice(0).includes(113));
      for (const pending of ["catalog", "titles"]) {
        const readsBeforeDisconnect = patchReads;
        const client = new AbortController();
        const upstreamAborted = new Promise((resolve) => {
          const hold = (signal) => new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              reject(signal.reason);
              resolve();
            }, { once: true });
            client.abort();
          });
          if (pending === "catalog") holdCatalog = hold;
          else holdTitles = hold;
        });
        await assert.rejects(nativeFetch(origin + "/getdramas", {
          method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
          body: JSON.stringify({ drama_ids: [113, 115], allow_historical_episodes: true }),
          signal: client.signal,
        }), { name: "AbortError" });
        await upstreamAborted;
        holdCatalog = holdTitles = undefined;
        assert.deepEqual(playbackCalls.splice(0), [113]);
        assert.equal(patchReads, readsBeforeDisconnect + Number(pending === "titles"));
      }
      const request = new AbortController();
      const deadline = new AbortController();
      abortPlaybackProbe = () => deadline.abort();
      const timedOutMetrics = await fetchSearchCardMetrics("missevan", 119, 96, deadline.signal, {
        metricsRequestSignal: request.signal,
      });
      assert.deepEqual(timedOutMetrics.metrics, { view_count: null, subscription_num: 61, reward_num: null });
      assert.deepEqual(playbackCalls.splice(0), [119, 96]);
      const cancelled = new AbortController();
      abortPlaybackProbe = () => { request.abort(); cancelled.abort(); };
      await assert.rejects(fetchSearchCardMetrics("missevan", 119, 96, cancelled.signal, {
        metricsRequestSignal: request.signal,
      }));
      assert.deepEqual(playbackCalls.splice(0), [119, 96]);
      const [proxyFallback] = await post("/getdramas", {
        drama_ids: [116], sound_id_map: { 116: 93 }, allow_paid_id_fallback: true,
      });
      assert.equal(proxyFallback.info.paid_id_fallback, true);
      assert.equal(proxyFallback.info.episodes.episode[0].sound_id, 93);
      assert.deepEqual(playbackCalls.splice(0), [116, "primary:116"]);
      const blockedPlayback = await fetchMetrics(118, 95);
      assert.equal(blockedPlayback.status, 200);
      assert.deepEqual((await blockedPlayback.json()).metrics, { view_count: null, subscription_num: 61, reward_num: null });
      assert.deepEqual(playbackCalls, ["primary:118", "primary:95", "secondary:95"]);
      assert.equal(externalCalls, 0);
    } finally {
      coldLibraryLoad.resolve();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    process.exit(0);
  `;
  await promisify(execFile)(process.execPath, ["--input-type=module", "-e", script], {
    cwd: process.cwd(),
    timeout: 20_000,
    env: {
      ...process.env,
      NODE_TEST_CONTEXT: "child-v8",
      START_SERVER_ON_IMPORT: "false",
      DESKTOP_APP: "false",
      DESKTOP_PACKAGED_APP: "true",
      ENABLE_MISSEVAN: "true",
      MISSEVAN_PERSISTENT_COOLDOWN: "false",
      MISSEVAN_STATS_MAX_CONCURRENCY: "1",
      MISSEVAN_FORCE_FALLBACK: "0",
      MISSEVAN_REQUEST_MIN_INTERVAL_MS: "1",
      MISSEVAN_REQUEST_MAX_INTERVAL_MS: "1",
      MISSEVAN_FALLBACK_BASE_URL: "https://catalog-primary.test/missevan",
      MISSEVAN_FALLBACK_PROXY_TOKEN: "test",
      MISSEVAN_SECONDARY_FALLBACK_BASE_URL: "https://catalog-secondary.test/missevan",
      MISSEVAN_SECONDARY_FALLBACK_PROXY_TOKEN: "test",
      RESEND_API_KEY: "",
      UPSTASH_REDIS_REST_URL: "https://redis.test",
      UPSTASH_REDIS_REST_TOKEN: "test",
    },
  });
});

test("library search falls back to Traditional and Simplified Chinese compatibility", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords, searchManboLibraryRecords } = await import("./server.js");

  assert.deepEqual(
    searchMissevanLibraryRecords(
      [buildMissevanSearchRecord("嚣张 第一季", "101")],
      "囂張"
    ).map((item) => item.dramaId),
    ["101"]
  );
  assert.deepEqual(
    searchMissevanLibraryRecords(
      [buildMissevanSearchRecord("囂張 第二季", "102")],
      "嚣张"
    ).map((item) => item.dramaId),
    ["102"]
  );
  assert.deepEqual(
    searchManboLibraryRecords(
      [buildManboSearchRecord("嚣张 第一季", "201")],
      "囂張"
    ).map((item) => item.dramaId),
    ["201"]
  );
  assert.deepEqual(
    searchManboLibraryRecords(
      [buildManboSearchRecord("囂張 第二季", "202")],
      "嚣张"
    ).map((item) => item.dramaId),
    ["202"]
  );
});

test("compatibility search usage logs preserve platform and original keyword", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildCompatibilitySearchUsageLog } = await import("./server.js");

  assert.deepEqual(buildCompatibilitySearchUsageLog("unified", " 囂張 "), {
    platform: "unified",
    action: "compatibility_search",
    keyword: "囂張",
  });
  assert.deepEqual(buildCompatibilitySearchUsageLog("manbo", "愚蠢有钱人"), {
    platform: "manbo",
    action: "compatibility_search",
    keyword: "愚蠢有钱人",
  });
});

test("CV profile open usage logs normalize search, rank and legacy events", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildCvProfileOpenUsageLog } = await import("./server.js");

  assert.deepEqual(buildCvProfileOpenUsageLog({
    action: "cv_profile_open",
    cvName: "路知行",
    source: "search_suggestion",
  }), {
    action: "cv_profile_open",
    cvName: "路知行",
    source: "search_suggestion",
    success: true,
  });

  assert.deepEqual(buildCvProfileOpenUsageLog({
    action: "cv_profile_open",
    cvName: "  倔强的  小红 ",
    source: "search",
    platform: "missevan",
  }), {
    action: "cv_profile_open",
    cvName: "倔强的 小红",
    source: "search",
    success: true,
  });
  assert.deepEqual(buildCvProfileOpenUsageLog({
    action: "cv_profile_open",
    cvName: "张福正",
    source: "ranks",
    platform: "manbo",
    rankKey: "cv_total",
  }), {
    action: "cv_profile_open",
    cvName: "张福正",
    source: "ranks",
    platform: "manbo",
    rankKey: "cv_total",
    success: true,
  });
  assert.deepEqual(buildCvProfileOpenUsageLog({
    action: "cv_rank_open_profile",
    cvName: "乔苏",
    source: "home",
    platform: "missevan",
  }), {
    action: "cv_profile_open",
    cvName: "乔苏",
    source: "ranks",
    platform: "missevan",
    success: true,
  });
  assert.equal(buildCvProfileOpenUsageLog({
    action: "cv_profile_open",
    cvName: "",
    source: "search",
  }), null);
  assert.equal(buildCvProfileOpenUsageLog({
    action: "cv_profile_open",
    cvName: "乔苏",
    source: "direct",
  }), null);
  assert.equal(buildCvProfileOpenUsageLog({
    action: "cv_profile_open",
    cvName: "乔苏",
    source: "ranks",
  }), null);
  assert.equal(buildCvProfileOpenUsageLog({
    action: "cv_profile_open", cvName: "乔苏", source: "ranks", platform: "cv",
  })?.platform, "cv");
});

test("trend usage logs accept named CV ranks without weakening drama id validation", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildTrendOpenUsageLog } = await import("./server.js");

  assert.deepEqual(buildTrendOpenUsageLog({
    platform: "cv",
    action: "trend",
    dramaId: "  陈张太康  ",
    dramaName: "陈张太康",
    source: "homeview",
    rankKey: "cv-paid",
  }), {
    platform: "cv",
    action: "trend",
    dramaId: "陈张太康",
    dramaName: "陈张太康",
    source: "homeview",
    rankKey: "cv-paid",
    success: true,
  });
  assert.equal(buildTrendOpenUsageLog({
    platform: "cv",
    dramaId: "陈张太康",
    dramaName: "陈张太康",
    rankKey: "popular_weekly",
  }), null);
  assert.equal(buildTrendOpenUsageLog({
    platform: "cv",
    dramaId: "陈张太康",
    rankKey: "cv",
  }), null);
  assert.equal(buildTrendOpenUsageLog({
    platform: "missevan",
    dramaId: "not-a-drama-id",
    dramaName: "测试剧集",
    rankKey: "popular_weekly",
  }), null);
  assert.deepEqual(buildTrendOpenUsageLog({
    platform: "manbo",
    dramaId: "1834138790155780240",
    dramaName: "测试剧集",
    source: "ranks",
    rankKey: "hot",
  }), {
    platform: "manbo",
    action: "trend",
    dramaId: "1834138790155780240",
    dramaName: "测试剧集",
    source: "ranks",
    rankKey: "hot",
    success: true,
  });
});

test("library search falls back to optional internal 的 compatibility", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords, searchManboLibraryRecords } = await import("./server.js");

  assert.deepEqual(
    searchMissevanLibraryRecords(
      [buildMissevanSearchRecord("谁来言说夜晚", "301")],
      "谁来言说的夜晚"
    ).map((item) => item.dramaId),
    ["301"]
  );
  assert.deepEqual(
    searchManboLibraryRecords(
      [buildManboSearchRecord("愚蠢的有钱人", "302")],
      "愚蠢有钱人"
    ).map((item) => item.dramaId),
    ["302"]
  );
});

test("library search returns strict matches without compatible-only candidates", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords, searchManboLibraryRecords } = await import("./server.js");

  assert.deepEqual(
    searchMissevanLibraryRecords(
      [
        buildMissevanSearchRecord("囂張 特别篇", "401"),
        buildMissevanSearchRecord("嚣张 第一季", "402"),
      ],
      "囂張"
    ).map((item) => item.dramaId),
    ["401"]
  );
  assert.deepEqual(
    searchManboLibraryRecords(
      [
        buildManboSearchRecord("愚蠢有钱人", "501"),
        buildManboSearchRecord("愚蠢的有钱人", "502"),
      ],
      "愚蠢有钱人"
    ).map((item) => item.dramaId),
    ["501"]
  );
});

test("compatible search preserves boundary 的 and season sorting", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords, searchManboLibraryRecords } = await import("./server.js");

  assert.deepEqual(
    searchMissevanLibraryRecords(
      [
        buildMissevanSearchRecord("士", "601"),
        buildMissevanSearchRecord("我的", "602"),
      ],
      "的士"
    ),
    []
  );
  assert.deepEqual(
    searchManboLibraryRecords(
      [
        buildManboSearchRecord("嚣张 番外篇", "703"),
        buildManboSearchRecord("嚣张 第二季", "702"),
        buildManboSearchRecord("嚣张 第一季", "701"),
      ],
      "囂張"
    ).map((item) => item.name),
    ["嚣张 第一季", "嚣张 第二季", "嚣张 番外篇"]
  );
});

test("library search matches Missevan titles when query omits common symbols", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "101",
      soundIds: [],
      title: "彼得·潘与辛德瑞拉 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "彼得潘");

  assert.equal(results.length, 1);
  assert.equal(results[0].dramaId, "101");
});

test("library search treats comma separated terms as OR groups", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "101",
      soundIds: [],
      title: "魔道祖师 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "102",
      soundIds: [],
      title: "天官赐福 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "103",
      soundIds: [],
      title: "人鱼陷落 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "魔道，天官").map((item) => item.dramaId);

  assert.deepEqual(results, ["102", "101"]);
});

test("library search treats spaces as AND terms across searchable fields", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "201",
      soundIds: [],
      title: "魔道祖师 第一季",
      seriesTitle: "",
      cvnames: { a: "路知行", b: "魏超" },
      cvroles: {},
      author: "墨香铜臭",
      catalog: 89,
    },
    {
      dramaId: "202",
      soundIds: [],
      title: "魔道祖师 第二季",
      seriesTitle: "",
      cvnames: { a: "路知行" },
      cvroles: {},
      author: "墨香铜臭",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "路知行 魏超 墨香").map((item) => item.dramaId);

  assert.deepEqual(results, ["201"]);
});

test("Missevan compound search treats exact content types as filters", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    { ...buildMissevanSearchRecord("你的雪人能活多久 第一季", "93787"), catalog: 89 },
    { ...buildMissevanSearchRecord("你的雪人能活多久 有声版", "93788"), catalog: 93 },
    { ...buildMissevanSearchRecord("伏特加与曼特宁", "92988"), catalog: 89 },
    { ...buildMissevanSearchRecord("伏特加与曼特宁", "92968"), catalog: 93 },
    { ...buildMissevanSearchRecord("无关广播剧", "94000"), catalog: 89 },
    { ...buildMissevanSearchRecord("画中雪人", "95000"), catalog: 96 },
  ];
  const ids = (keyword) => searchMissevanLibraryRecords(records, keyword)
    .map((item) => item.dramaId);

  assert.deepEqual(ids("雪人 广播剧"), ["93787"]);
  assert.deepEqual(ids("雪人，广播剧"), ["93787"]);
  assert.deepEqual(ids("雪人,广播剧"), ["93787"]);
  assert.deepEqual(ids("伏特加 广播剧"), ["92988"]);
  assert.deepEqual(ids("伏特加，有声剧"), ["92968"]);
  assert.deepEqual(ids("雪人，伏特加，广播剧"), ["92988", "93787"]);
  assert.deepEqual(ids("雪人，广播剧，有声剧"), ["93788", "93787"]);
  assert.deepEqual(ids("雪人 广播剧，伏特加 有声剧"), ["92968", "93787"]);
  assert.deepEqual(ids("雪人 有声漫"), ["95000"]);
  assert.deepEqual(ids("雪人，有声漫画"), ["95000"]);
});

test("Manbo compound search treats exact content types as filters", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    { ...buildManboSearchRecord("雪人广播剧", "301"), catalogName: "广播剧" },
    { ...buildManboSearchRecord("雪人有声版", "302"), catalogName: "有声剧" },
    { ...buildManboSearchRecord("伏特加与曼特宁", "303"), catalogName: "广播剧" },
    { ...buildManboSearchRecord("无关广播剧", "304"), catalogName: "广播剧" },
    { ...buildManboSearchRecord("漫画雪人", "305"), catalogName: "有声漫画" },
  ];
  const ids = (keyword) => searchManboLibraryRecords(records, keyword)
    .map((item) => item.dramaId);

  assert.deepEqual(ids("雪人 广播剧"), ["301"]);
  assert.deepEqual(ids("雪人，广播剧"), ["301"]);
  assert.deepEqual(ids("雪人,有声剧"), ["302"]);
  assert.deepEqual(ids("雪人，伏特加，广播剧"), ["303", "301"]);
  assert.deepEqual(ids("雪人 有声漫"), ["305"]);
  assert.deepEqual(ids("雪人，有声漫画"), ["305"]);
});

test("library search keeps season phrases as AND terms but skips comma-only season fragments", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "301",
      soundIds: [],
      title: "魔道祖师 第一季 下",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "302",
      soundIds: [],
      title: "魔道祖师 第一季 上",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  assert.deepEqual(
    searchMissevanLibraryRecords(records, "魔道祖师 第一季 下").map((item) => item.dramaId),
    ["301"]
  );
  assert.deepEqual(
    searchMissevanLibraryRecords(records, "魔道祖师，第一季，下").map((item) => item.dramaId),
    ["302", "301"]
  );
});

test("library search matches Manbo names when query omits common symbols", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "202",
      name: "A・B",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "",
    },
  ];

  const results = searchManboLibraryRecords(records, "AB");

  assert.equal(results.length, 1);
  assert.equal(results[0].dramaId, "202");
});

test("library search matches Missevan titles by pinyin initials", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "301",
      soundIds: [],
      title: "再世权臣",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
      searchPinyinTokens: ["zaishiquanchen", "zsqc"],
    },
  ];

  const results = searchMissevanLibraryRecords(records, "zsqc");

  assert.equal(results.length, 1);
  assert.equal(results[0].dramaId, "301");
});

test("library search matches Missevan titles by homophone pinyin", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "302",
      soundIds: [],
      title: "再世权臣",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
      searchPinyinTokens: ["zaishiquanchen", "zsqc"],
    },
  ];

  const results = searchMissevanLibraryRecords(records, "再试权臣");

  assert.equal(results.length, 1);
  assert.equal(results[0].dramaId, "302");
});

test("library search matches Manbo titles by full pinyin", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "303",
      name: "魔道祖师",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "",
      searchPinyinTokens: ["modaozushi", "mdzs"],
    },
    {
      dramaId: "304",
      name: "奇洛李维斯回信",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "",
      searchPinyinTokens: ["qiluoliweisihuixin", "qllwshx"],
    },
  ];

  assert.equal(searchManboLibraryRecords(records, "modaozushi")[0]?.dramaId, "303");
  assert.equal(searchManboLibraryRecords(records, "huixin")[0]?.dramaId, "304");
});

test("Missevan Han homophone queries rank full pinyin title matches above broad initials matches", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "401",
      soundIds: [],
      title: "洄天 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "淮上",
      catalog: 89,
      searchPinyinTokens: ["huitiandiyiji", "htdyj", "huaishang", "hs"],
    },
    {
      dramaId: "402",
      soundIds: [],
      title: "无关标题",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "壶鱼辣椒",
      catalog: 89,
      searchPinyinTokens: ["wuguanbiaoti", "wgbt", "huyulajiao", "hylj", "ht"],
    },
  ];

  assert.equal(searchMissevanLibraryRecords(records, "洄天")[0]?.dramaId, "401");
  assert.equal(searchMissevanLibraryRecords(records, "回填")[0]?.dramaId, "401");
  assert.equal(searchMissevanLibraryRecords(records, "汇天")[0]?.dramaId, "401");
});

test("library search does not match across pinyin syllable or word boundaries", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");

  const results = searchMissevanLibraryRecords([
    {
      dramaId: "85974",
      soundIds: [],
      title: "奇洛李维斯回信",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "91100",
      soundIds: [],
      title: "束缚厄剌托",
      seriesTitle: "束缚厄剌托",
      cvnames: { 4581: "瀚墨" },
      cvroles: { 4581: "林在水 / 星河Bunny" },
      author: "仿生犬",
      catalog: 93,
      searchPinyinTokens: [
        "shufuelatuo",
        "sfelt",
        "hanmo",
        "hm",
        "linzaishuixinghebunny",
        "lzsxhbunny",
        "fangshengquan",
        "fsq",
      ],
    },
  ], "回信").map((item) => item.title);

  assert.deepEqual(results, ["奇洛李维斯回信"]);
});

test("library search ignores season suffixes during matching", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "401",
      soundIds: [],
      title: "洄天 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "淮上",
      catalog: 89,
    },
  ];

  assert.equal(searchMissevanLibraryRecords(records, "洄天")[0]?.dramaId, "401");
  assert.equal(searchMissevanLibraryRecords(records, "回填")[0]?.dramaId, "401");
  assert.equal(searchMissevanLibraryRecords(records, "huitian")[0]?.dramaId, "401");
  assert.equal(searchMissevanLibraryRecords(records, "tiandi").length, 0);
  assert.equal(searchMissevanLibraryRecords(records, "第一季").length, 0);
});

test("library search matches full-season Missevan queries by stripping query suffixes", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "501",
      soundIds: [],
      title: "一屋暗灯 全一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  assert.equal(searchMissevanLibraryRecords(records, "一屋暗灯")[0]?.dramaId, "501");
  assert.equal(searchMissevanLibraryRecords(records, "一屋暗灯 全一季")[0]?.dramaId, "501");
  assert.equal(searchMissevanLibraryRecords(records, "一屋暗灯全一季")[0]?.dramaId, "501");
  assert.equal(searchMissevanLibraryRecords(records, "第一季").length, 0);
});

test("library search preserves explicit Missevan season intent before stripped query matches", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "601",
      soundIds: [],
      title: "魔道祖师 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "602",
      soundIds: [],
      title: "魔道祖师 第二季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  assert.deepEqual(
    searchMissevanLibraryRecords(records, "魔道祖师 第二季").map((item) => item.dramaId),
    ["602"]
  );
});

test("library search matches full-season Manbo queries by stripping query suffixes", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "1467142227078676553",
      name: "一屋暗灯 全一季",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "广播剧",
    },
  ];

  assert.equal(searchManboLibraryRecords(records, "一屋暗灯")[0]?.dramaId, "1467142227078676553");
  assert.equal(searchManboLibraryRecords(records, "一屋暗灯 全一季")[0]?.dramaId, "1467142227078676553");
  assert.equal(searchManboLibraryRecords(records, "一屋暗灯全一季")[0]?.dramaId, "1467142227078676553");
  assert.equal(searchManboLibraryRecords(records, "第一季").length, 0);
});

test("library search preserves explicit Manbo season intent before stripped query matches", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "701",
      name: "魔道祖师 第一季",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "广播剧",
    },
    {
      dramaId: "702",
      name: "魔道祖师 第二季",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "广播剧",
    },
  ];

  assert.deepEqual(
    searchManboLibraryRecords(records, "魔道祖师 第二季").map((item) => item.dramaId),
    ["702"]
  );
});

test("library search keeps numeric Missevan drama and sound ID matching", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "101",
      soundIds: ["9001"],
      title: "无符号标题",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  assert.equal(searchMissevanLibraryRecords(records, "101")[0]?.dramaId, "101");
  assert.equal(searchMissevanLibraryRecords(records, "9001")[0]?.dramaId, "101");
});

test("library search does not partially match numeric Missevan drama or sound IDs", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "60282",
      soundIds: ["7039650"],
      title: "无符号标题",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  assert.equal(searchMissevanLibraryRecords(records, "602").length, 0);
  assert.equal(searchMissevanLibraryRecords(records, "703").length, 0);
});

test("library search keeps numeric Manbo drama ID matching exact only", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "1467142227078676553",
      name: "神明今夜想你",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "",
    },
  ];

  assert.equal(searchManboLibraryRecords(records, "1467142227078676553")[0]?.dramaId, "1467142227078676553");
  assert.equal(searchManboLibraryRecords(records, "146714").length, 0);
});

test("Missevan manual input normalization preserves drama and sound link intent", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeMissevanDramaCardItems } = await import("./server.js");

  const items = normalizeMissevanDramaCardItems({
    dramaIds: [101],
    items: [
      { raw: "https://www.missevan.com/mdrama/93420?share_channel=wechat" },
      { raw: "https://www.missevan.com/sound/12681701?share_channel=copy" },
      { raw: "123456" },
      { raw: "bad-link" },
    ],
  });

  assert.deepEqual(items, [
    { raw: "101", type: "drama", id: "101" },
    {
      raw: "https://www.missevan.com/mdrama/93420?share_channel=wechat",
      type: "drama",
      id: "93420",
    },
    {
      raw: "https://www.missevan.com/sound/12681701?share_channel=copy",
      type: "sound",
      id: "12681701",
    },
    { raw: "123456", type: "sound", id: "123456" },
    { raw: "bad-link", type: "invalid", id: "" },
  ]);
});

test("Missevan drama card result dedupe keeps one card per resolved drama ID", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { dedupeMissevanDramaCardResults } = await import("./server.js");

  assert.deepEqual(
    dedupeMissevanDramaCardResults([
      { id: 93420, name: "撒野" },
      { id: "93420", name: "撒野 分集链接重复" },
      { id: 101, name: "其他作品" },
    ]),
    [
      { id: 93420, name: "撒野" },
      { id: 101, name: "其他作品" },
    ]
  );
});

test("Missevan direct search normalization detects share links before keyword search", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeMissevanDirectSearchInput } = await import("./server.js");

  assert.deepEqual(
    normalizeMissevanDirectSearchInput("https://www.missevan.com/mdrama/93420?share_channel=wechat"),
    {
      raw: "https://www.missevan.com/mdrama/93420?share_channel=wechat",
      type: "drama",
      id: "93420",
    }
  );
  assert.deepEqual(
    normalizeMissevanDirectSearchInput("https://www.missevan.com/sound/12681701?share_channel=copy"),
    {
      raw: "https://www.missevan.com/sound/12681701?share_channel=copy",
      type: "sound",
      id: "12681701",
    }
  );
  assert.equal(normalizeMissevanDirectSearchInput("普通关键词"), null);
});

test("Missevan API fallback option is disabled only by apiFallback=0", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { shouldUseMissevanApiFallback } = await import("./server.js");

  assert.equal(shouldUseMissevanApiFallback(undefined), true);
  assert.equal(shouldUseMissevanApiFallback(""), true);
  assert.equal(shouldUseMissevanApiFallback("1"), true);
  assert.equal(shouldUseMissevanApiFallback("false"), true);
  assert.equal(shouldUseMissevanApiFallback("0"), false);
  assert.equal(shouldUseMissevanApiFallback(0), false);
});

test("Missevan getdm jitter delay stays within the configured range", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getMissevanGetdmJitterDelayMs } = await import("./server.js");

  assert.equal(getMissevanGetdmJitterDelayMs(0), 200);
  assert.equal(getMissevanGetdmJitterDelayMs(0.5), 300);
  assert.equal(getMissevanGetdmJitterDelayMs(1), 400);

  for (const randomValue of [-1, 0, 0.2, 0.75, 1, 2, Number.NaN]) {
    const delayMs = getMissevanGetdmJitterDelayMs(randomValue);
    assert.ok(delayMs >= 200, `expected ${delayMs} to be at least 200`);
    assert.ok(delayMs <= 400, `expected ${delayMs} to be at most 400`);
  }
});

test("Missevan request interval config falls back and normalizes unsafe values", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getMissevanRequestIntervalConfig, getMissevanRequestJitterDelayMs } = await import("./server.js");

  assert.deepEqual(
    getMissevanRequestIntervalConfig({ hostedDeployment: true }),
    { minMs: 800, maxMs: 1400 }
  );
  assert.deepEqual(
    getMissevanRequestIntervalConfig({ hostedDeployment: false }),
    { minMs: 250, maxMs: 500 }
  );
  assert.deepEqual(
    getMissevanRequestIntervalConfig({
      hostedDeployment: true,
      minIntervalMs: "bad",
      maxIntervalMs: "",
    }),
    { minMs: 800, maxMs: 1400 }
  );
  assert.deepEqual(
    getMissevanRequestIntervalConfig({
      hostedDeployment: true,
      minIntervalMs: 0,
      maxIntervalMs: 0,
    }),
    { minMs: 800, maxMs: 1400 }
  );
  assert.deepEqual(
    getMissevanRequestIntervalConfig({
      hostedDeployment: false,
      minIntervalMs: 1200,
      maxIntervalMs: 300,
    }),
    { minMs: 300, maxMs: 1200 }
  );

  assert.equal(getMissevanRequestJitterDelayMs(0, { minMs: 800, maxMs: 1400 }), 800);
  assert.equal(getMissevanRequestJitterDelayMs(0.5, { minMs: 800, maxMs: 1400 }), 1100);
  assert.equal(getMissevanRequestJitterDelayMs(1, { minMs: 800, maxMs: 1400 }), 1400);
});

test("Missevan API search usage log entries describe real external calls", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildMissevanSearchApiUsageLog } = await import("./server.js");

  assert.deepEqual(buildMissevanSearchApiUsageLog("撒野", { matchedCount: 2 }), {
    platform: "missevan",
    action: "missevan_search_api",
    keyword: "撒野",
    success: true,
    matchedCount: 2,
    cached: false,
  });
  assert.deepEqual(
    buildMissevanSearchApiUsageLog("撒野", {
      matchedCount: 0,
      error: new Error("ACCESS_DENIED_COOLDOWN:test"),
    }),
    {
      platform: "missevan",
      action: "missevan_search_api",
      keyword: "撒野",
      success: false,
      matchedCount: 0,
      cached: false,
      accessDenied: true,
      error: "ACCESS_DENIED_COOLDOWN:test",
    }
  );
});

test("unified search preserves Missevan access denied failures", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeSettledUnifiedSearchResult } = await import("./server.js");

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const result = normalizeSettledUnifiedSearchResult(
      "missevan",
      {
        status: "rejected",
        reason: new Error("ACCESS_DENIED_COOLDOWN:120"),
      },
      {
        success: false,
        results: [],
        meta: {
          keyword: "一屋暗灯",
          matchedCount: 0,
          source: "library_error",
        },
      },
      "library"
    );

    assert.equal(result.success, false);
    assert.equal(result.accessDenied, true);
    assert.equal(result.unavailable, true);
    assert.equal(result.meta.source, "library_error");
    assert.equal(result.meta.error, "ACCESS_DENIED_COOLDOWN:120");
  } finally {
    console.error = originalConsoleError;
  }
});

test("unified search can fall back to Manbo API while Missevan is access denied", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildUnifiedSearchFallbackPlan } = await import("./server.js");

  assert.deepEqual(
    buildUnifiedSearchFallbackPlan(
      {
        success: false,
        accessDenied: true,
        unavailable: true,
        meta: { matchedCount: 0 },
      },
      {
        success: false,
        results: [],
        meta: { matchedCount: 0 },
      }
    ),
    {
      missevan: false,
      manbo: true,
      usedApiFallback: true,
    }
  );

  assert.deepEqual(
    buildUnifiedSearchFallbackPlan(
      {
        success: false,
        results: [],
        meta: { matchedCount: 0 },
      },
      {
        success: false,
        results: [],
        meta: { matchedCount: 0 },
      }
    ),
    {
      missevan: true,
      manbo: true,
      usedApiFallback: true,
    }
  );
});

test("Manbo API search usage log entries describe real external calls", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildManboSearchApiUsageLog } = await import("./server.js");

  assert.deepEqual(buildManboSearchApiUsageLog("心眼", { matchedCount: 2 }), {
    platform: "manbo",
    action: "manbo_search_api",
    keyword: "心眼",
    success: true,
    matchedCount: 2,
    cached: false,
  });
  assert.deepEqual(
    buildManboSearchApiUsageLog("心眼", {
      matchedCount: 0,
      error: new Error("HTTP 500"),
    }),
    {
      platform: "manbo",
      action: "manbo_search_api",
      keyword: "心眼",
      success: false,
      matchedCount: 0,
      cached: false,
      error: "HTTP 500",
    }
  );
});

test("favorite usage log entries are accepted and sanitized", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildFavoriteUsageLog } = await import("./server.js");

  assert.deepEqual(
    buildFavoriteUsageLog({
      platform: "missevan",
      action: "favorite_add",
      dramaId: "93038",
      dramaName: "一屋暗灯",
      source: "search",
    }),
    {
      platform: "missevan",
      action: "favorite_add",
      dramaId: "93038",
      dramaName: "一屋暗灯",
      source: "search",
      success: true,
    }
  );
  assert.equal(buildFavoriteUsageLog({ platform: "manbo", action: "favorite_remove", dramaId: "1467142227078676553" }).action, "favorite_remove");
  assert.equal(buildFavoriteUsageLog({ platform: "missevan", action: "favorite_add", dramaId: "" }), null);
  assert.deepEqual(
    buildFavoriteUsageLog({
      action: "favorite_history_import",
      favoriteCount: 12,
      snapshotCount: 34,
    }),
    {
      action: "favorite_history_import",
      source: "favorites",
      format: "json",
      favoriteCount: 12,
      snapshotCount: 34,
      success: true,
    }
  );
  assert.deepEqual(
    buildFavoriteUsageLog({
      action: "favorite_history_download",
      favoriteCount: 3,
      rowCount: 28,
    }),
    {
      action: "favorite_history_download",
      source: "favorites",
      format: "csv",
      favoriteCount: 3,
      rowCount: 28,
      success: true,
    }
  );
});

test("stats task source is normalized for favorite refresh logs", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeStatsTaskSource } = await import("./server.js");

  assert.equal(normalizeStatsTaskSource(" favorite "), "favorite");
  assert.equal(normalizeStatsTaskSource("x".repeat(80)), "x".repeat(40));
  assert.equal(normalizeStatsTaskSource(" 123456payIDrefresh "), "123456payIDrefresh");
  assert.equal(normalizeStatsTaskSource(`${"x".repeat(40)}refresh`), `${"x".repeat(40)}refresh`);
  assert.equal(normalizeStatsTaskSource(`${"x".repeat(80)}refresh`), `${"x".repeat(40)}refresh`);
  assert.equal(normalizeStatsTaskSource(""), "");
});

test("refreshed task sources survive request creation and terminal usage logging", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeStatsTaskSource, buildStatsTaskCompletedUsageLog, normalizeUsageLogFields, buildOperationTraceLog } = await import("./server.js");
  const { createStatsTaskRequestService } = await import("./server/stats/taskRequestService.js");
  const tasks = [];
  const service = createStatsTaskRequestService({
    createTaskId: () => `refresh-${tasks.length}`,
    normalizeSource: normalizeStatsTaskSource,
    statsTaskEngine: {
      enqueue(task) { tasks.push(task); return { accepted: true, queuePosition: 0 }; },
      getSnapshot() { return null; },
      touch() { return null; },
      report() {},
    },
  });
  for (const platform of ["missevan", "manbo"]) {
    for (const [taskType, baseSource] of [["id", "123456payID"], ["id", "custom"], ["play_count", "custom"], ["revenue", "x".repeat(40)]]) {
      const source = `${baseSource}refresh`;
      const res = { setHeader() {}, json() {}, status() { return this; } };
      service.createStatsTaskFromRequest({ body: {
        platform, taskType, source, dramaIds: ["123456"],
        episodes: [{ drama_id: "123456", sound_id: "1" }],
      } }, res);
      const task = tasks.at(-1);
      assert.equal(task.source, source);
      const log = buildStatsTaskCompletedUsageLog({ ...task, status: "completed" });
      assert.equal(log.source, source);
      assert.equal(log.taskType, taskType);
      assert.equal(log.platform, platform);
      assert.equal(normalizeUsageLogFields(log, "calculate").source, source);
      const operationLog = buildOperationTraceLog({ fields: { source: task.source }, attempts: [] }, {
        action: "danmaku_summary", source: task.source, success: true,
      });
      assert.equal(operationLog.fields.source, source);
    }
  }
});

test("danmaku operation logs merge normal requests and retain anomalous attempts", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    buildOperationTraceLog,
    normalizeOperationAttemptLogFields,
  } = await import("./server.js");
  const entry = {
    action: "danmaku_summary",
    platform: "missevan",
    soundId: 9169699,
    success: true,
    danmaku: 812,
    userCount: 308,
  };
  const normal = buildOperationTraceLog({
    event: "danmaku_summary",
    fields: { platform: "missevan", soundId: 9169699 },
    startedAt: 1000,
    attempts: [{
      endpoint: "sound/getdm",
      attempt: 1,
      status: 200,
      durationMs: 559,
      success: true,
    }],
  }, entry, 1600);

  assert.equal(normal.level, "info");
  assert.equal(normal.fields.attemptCount, 1);
  assert.equal(normal.fields.endpoint, "sound/getdm");
  assert.equal(normal.fields.danmaku, 812);
  assert.equal(normal.fields.requestDurationMs, 559);
  assert.equal(normal.fields.durationMs, 600);
  assert.equal(normal.anomalousAttempts.length, 0);
  assert.equal("attempts" in normal.fields, false);

  const paginated = buildOperationTraceLog({
    event: "danmaku_summary",
    fields: { platform: "manbo", soundId: "2235647356781461610" },
    startedAt: 1000,
    attempts: [
      { endpoint: "web_manbo/getDanmaKuPgList", attempt: 1, status: 200, durationMs: 200, success: true },
      { endpoint: "web_manbo/getDanmaKuPgList", attempt: 1, status: 200, durationMs: 180, success: true },
      { endpoint: "web_manbo/getDanmaKuPgList", attempt: 1, status: 200, durationMs: 160, success: true },
    ],
  }, {
    action: "danmaku_summary",
    platform: "manbo",
    success: true,
    danmaku: 430,
  }, 1300);

  assert.equal(paginated.level, "info");
  assert.equal(paginated.fields.attemptCount, 3);
  assert.equal(paginated.anomalousAttempts.length, 0);
  assert.equal("attempts" in paginated.fields, false);

  const manboFailure = buildOperationTraceLog({
    event: "danmaku_summary",
    fields: { platform: "manbo", soundId: "2235647356781461610" },
    startedAt: 1000,
    attempts: [
      {
        platform: "manbo",
        upstreamHost: "manbo.kilaaudio.com",
        upstreamRoute: "primary",
        endpoint: "web_manbo/getDanmaKuPgList",
        pageNo: 1,
        attempt: 1,
        status: 503,
        httpStatus: 503,
        durationMs: 100,
        success: false,
        failureKind: "http_status",
        errorName: "HttpStatusError",
        errorCode: "HTTP_503",
        errorMessage: "HTTP 503",
      },
      {
        platform: "manbo",
        upstreamHost: "www.kilamanbo.com",
        upstreamRoute: "legacy_fallback",
        endpoint: "web_manbo/getDanmaKuPgList",
        pageNo: 1,
        attempt: 1,
        status: "timeout",
        durationMs: 200,
        success: false,
        failureKind: "timeout",
        errorName: "TimeoutError",
        errorMessage: "Request timeout after 10000ms",
      },
    ],
  }, {
    action: "danmaku_summary",
    platform: "manbo",
    success: false,
    error: "upstream unavailable",
  }, 1400);

  assert.equal(manboFailure.fields.failureKinds.length, 2);
  assert.deepEqual(manboFailure.fields.failedHosts, [
    "manbo.kilaaudio.com",
    "www.kilamanbo.com",
  ]);
  assert.equal(manboFailure.fields.failureSamples.length, 2);
  assert.equal(manboFailure.fields.failureSamples[0].httpStatus, 503);
  assert.doesNotMatch(JSON.stringify(manboFailure.fields.failureSamples), /\?/);

  const fallback = buildOperationTraceLog({
    event: "danmaku_summary",
    fields: { platform: "missevan", soundId: 9169699 },
    startedAt: 1000,
    attempts: [
      { endpoint: "sound/getdm", attempt: 1, status: 418, durationMs: 200, success: false },
      {
        endpoint: "sound/getdm",
        attempt: 2,
        status: 200,
        durationMs: 400,
        success: true,
        fallbackUsed: true,
        fallbackRoute: "render",
        fallbackReason: "http_418",
      },
    ],
  }, entry, 1800);

  assert.equal(fallback.level, "warn");
  assert.equal(fallback.fields.fallbackUsed, true);
  assert.equal(fallback.fields.fallbackRoute, "render");
  assert.equal(fallback.fields.attemptCount, 2);
  assert.equal(fallback.fields.attempts.length, 2);
  assert.equal(fallback.anomalousAttempts.length, 2);
  assert.deepEqual(
    normalizeOperationAttemptLogFields({
      endpoint: "sound/getdm",
      attempt: 1,
      status: 418,
      success: false,
    }),
    {
      endpoint: "sound/getdm",
      attempt: 1,
      success: false,
      httpStatus: 418,
    }
  );
  assert.deepEqual(
    normalizeOperationAttemptLogFields({ status: "timeout", success: false }),
    { success: false, outcome: "timeout" }
  );

  const cancelled = buildOperationTraceLog({
    event: "danmaku_summary",
    fields: { platform: "missevan", soundId: 9169699 },
    startedAt: 1000,
    attempts: [{
      endpoint: "sound/getdm",
      attempt: 1,
      status: "cancelled",
      success: false,
    }],
  }, {
    action: "danmaku_summary",
    platform: "missevan",
    status: "cancelled",
    success: false,
    cancelled: true,
  }, 1200);

  assert.equal(cancelled.level, "info");
  assert.equal(cancelled.fields.outcome, "cancelled");
  assert.equal(cancelled.fields.cancelled, true);
});

test("operation log levels distinguish normal cancellation from timeouts", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    classifyRequestFailureOutcome,
    getOperationAttemptLogLevel,
    getOperationUsageLogLevel,
  } = await import("./server.js");

  assert.equal(getOperationUsageLogLevel("missevan_request", {
    outcome: "cancelled",
    success: false,
  }), "info");
  assert.equal(getOperationUsageLogLevel("danmaku_summary", {
    cancelled: true,
    error: "Client disconnected",
    success: false,
  }), "info");
  assert.equal(getOperationUsageLogLevel("missevan_request", {
    outcome: "timeout",
    success: false,
  }), "error");
  assert.equal(getOperationUsageLogLevel("danmaku_summary", {
    httpStatus: 504,
    success: false,
  }), "error");
  assert.equal(getOperationUsageLogLevel("danmaku_summary", {
    error: "upstream failed",
    success: false,
  }), "error");
  assert.equal(getOperationAttemptLogLevel({
    status: "cancelled",
    success: false,
  }), "info");
  assert.equal(getOperationAttemptLogLevel({
    status: "timeout",
    success: false,
  }), "warn");

  const cancelled = new AbortController();
  cancelled.abort(new DOMException("Client disconnected", "AbortError"));
  assert.equal(classifyRequestFailureOutcome({ externalSignal: cancelled.signal }), "cancelled");

  const parentTimeout = new AbortController();
  parentTimeout.abort(new Error("Request timeout after 12000ms"));
  assert.equal(classifyRequestFailureOutcome({ externalSignal: parentTimeout.signal }), "timeout");
  assert.equal(classifyRequestFailureOutcome({ timeoutState: { timedOut: true } }), "timeout");
  assert.equal(classifyRequestFailureOutcome({ responseStatus: 504 }), 504);
  assert.equal(
    classifyRequestFailureOutcome({ responseStatus: 200, error: new SyntaxError("invalid JSON") }),
    "invalid_payload"
  );
  assert.equal(
    classifyRequestFailureOutcome({
      responseStatus: 200,
      error: Object.assign(new Error("response body timed out"), { name: "TimeoutError" }),
    }),
    "timeout"
  );
  const responseCancelled = new AbortController();
  responseCancelled.abort(new DOMException("Client disconnected", "AbortError"));
  assert.equal(
    classifyRequestFailureOutcome({ responseStatus: 200, externalSignal: responseCancelled.signal }),
    "cancelled"
  );
  assert.equal(classifyRequestFailureOutcome({ responseStatus: 500 }), 500);
  assert.equal(classifyRequestFailureOutcome({ error: new Error("upstream failed") }), "error");
});

test("terminal stats task usage logs preserve the full result and optional source", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    buildOngoingMetricChangeUsageLog,
    buildShareImageGenerateUsageLog,
    buildStatsTaskCompletedUsageLog,
    buildStatsTaskKeyResultText,
    buildStatsTaskKeywordText,
    buildUserActionKeywordText,
    getStatsTaskSummaryLogLevel,
    normalizeUsageLogFields,
  } = await import("./server.js");
  const result = {
    idResults: [{ dramaId: "12345", title: "剑名不奈何 第一季", users: 8 }],
    totalUsers: 8,
  };

  assert.deepEqual(
    buildStatsTaskCompletedUsageLog({
      platform: "missevan",
      taskId: "task-result-1",
      taskType: "id",
      status: "completed",
      source: "12345payID",
      totalCount: 3,
      completedCount: 2,
      failedCount: 1,
      accessDenied: false,
      result,
    }),
    {
      action: "calculate",
      platform: "missevan",
      taskId: "task-result-1",
      taskType: "id",
      status: "completed",
      success: false,
      keywordText: "剑名不奈何 第一季",
      source: "12345payID",
      totalCount: 3,
      completedCount: 2,
      failedCount: 1,
      accessDenied: false,
      result,
    }
  );
  const successful = buildStatsTaskCompletedUsageLog({
    platform: "missevan",
    taskId: "successful-task",
    taskType: "id",
    status: "completed",
    result,
  });
  assert.equal(successful.success, true);
  assert.equal(successful.keywordText, "剑名不奈何 第一季");
  assert.equal(successful.keyResultText, "8");
  assert.equal(successful.result, result);
  assert.equal("keyResultText" in buildStatsTaskCompletedUsageLog({
    platform: "missevan",
    taskId: "partial-task",
    taskType: "id",
    status: "completed",
    failedCount: 1,
    result,
  }), false);
  const failed = buildStatsTaskCompletedUsageLog({
    platform: "manbo",
    taskId: "failed-task",
    taskType: "revenue",
    status: "failed",
    error: "boom",
    result,
  });
  assert.equal(failed.status, "failed");
  assert.equal(failed.success, false);
  assert.equal(failed.errorMessage, "boom");
  assert.equal(failed.result, result);

  const cancelled = buildStatsTaskCompletedUsageLog({
    platform: "missevan",
    taskId: "cancelled-task",
    taskType: "id",
    status: "cancelled",
    resultIncomplete: true,
    result,
  });
  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.resultIncomplete, true);
  assert.equal(cancelled.keywordText, "剑名不奈何 第一季");
  assert.equal("keyResultText" in cancelled, false);
  assert.equal(cancelled.result, result);
  assert.equal(buildStatsTaskKeywordText("id", {
    idResults: [
      { title: " 剑名不奈何 第一季 " },
      { title: "剑名不奈何 第二季" },
      { title: "剑名不奈何 第一季" },
      { title: "" },
    ],
  }), "剑名不奈何 第一季, 剑名不奈何 第二季");
  assert.equal(buildStatsTaskKeywordText("play_count", {
    playCountResults: [{ title: "播放量剧集" }],
  }), "播放量剧集");
  assert.equal(buildStatsTaskKeywordText("revenue", {
    revenueResults: [{ title: "收益剧集" }],
  }), "收益剧集");
  assert.equal(buildStatsTaskKeyResultText("id", { totalUsers: 308 }), "308");
  assert.equal(buildStatsTaskKeyResultText("play_count", { playCountTotal: 125600 }), "125600");
  assert.equal(buildStatsTaskKeyResultText("revenue", {
    revenueSummary: { estimatedRevenueYuan: 120.5 },
  }), "120.50");
  assert.equal(buildStatsTaskKeyResultText("revenue", {
    revenueSummary: { minRevenueYuan: 120.5, maxRevenueYuan: 168 },
  }), "120.50\u2013168.00");
  assert.equal(buildStatsTaskKeyResultText("revenue", {
    revenueSummary: { estimatedRevenueYuan: 0 },
  }), "0.00");
  assert.equal(buildStatsTaskKeyResultText("id", { totalUsers: null }), "");
  assert.equal(buildUserActionKeywordText("search", { keyword: "  剑名不奈何  " }), "剑名不奈何");
  assert.equal(buildUserActionKeywordText("trend", { dramaName: "剑名不奈何 第一季" }), "剑名不奈何 第一季");
  assert.equal(buildUserActionKeywordText("paid_id_click", { dramaName: "剑名不奈何 第一季" }), "剑名不奈何 第一季");
  assert.equal(buildUserActionKeywordText("revenue_click", { dramaName: "剑名不奈何 第一季" }), "剑名不奈何 第一季");
  assert.equal(buildUserActionKeywordText("ranks", { keyword: "猫耳付费榜" }), "猫耳付费榜");
  assert.equal(buildUserActionKeywordText("ongoing", { keyword: "漫播一周内更新" }), "漫播一周内更新");
  assert.equal(buildUserActionKeywordText("compare", {
    dramaTitles: ["情蛊", "奇洛李维斯回信", "情蛊", ""],
  }), "情蛊, 奇洛李维斯回信");
  assert.equal(buildUserActionKeywordText("ranks_open_search_result", {
    titles: ["你的雪人能活多久 第一季", "你的雪人能活多久 第二季", "你的雪人能活多久 第一季", ""],
  }), "你的雪人能活多久 第一季, 你的雪人能活多久 第二季");
  assert.equal(buildUserActionKeywordText("ongoing_open_search_result", {
    titles: ["一周内更新剧集"],
  }), "一周内更新剧集");
  assert.equal(buildUserActionKeywordText("cv_profile_open_search_result", {
    titles: ["CV 作品"],
  }), "CV 作品");
  assert.equal(buildUserActionKeywordText("ranks_open_search_result", { titles: [] }), "");
  assert.equal(buildUserActionKeywordText("manual_import", {
    titles: ["赤霞珠", "赤霞珠", ""],
  }), "赤霞珠");
  assert.equal(buildUserActionKeywordText("cv_profile_open", { cvName: " 倒霉死勒 " }), "倒霉死勒");
  assert.equal(buildUserActionKeywordText("cv_rank_open_profile", { cvName: "倒霉死勒" }), "倒霉死勒");
  assert.equal(buildUserActionKeywordText("favorite_add", { dramaName: " 沉浮事 " }), "沉浮事");
  assert.equal(buildUserActionKeywordText("favorite_remove", { dramaName: "触礁" }), "触礁");
  assert.equal(buildUserActionKeywordText("external_open", { title: "赤霞珠" }), "赤霞珠");
  assert.equal(buildUserActionKeywordText("feedback_explanation_open", { keyword: "不应出现" }), "");
  const metricChangeLog = buildOngoingMetricChangeUsageLog({
    platform: "missevan",
    action: "ongoing_metric_change",
    source: "ongoing",
    previousMetric: "playback",
    metric: "secondary",
    success: true,
    keywordText: "客户端伪造内容",
    unexpected: "discarded",
  });
  assert.deepEqual(metricChangeLog, {
    platform: "missevan",
    action: "ongoing_metric_change",
    source: "ongoing",
    previousMetric: "playback",
    metric: "secondary",
    success: true,
  });
  assert.equal(buildUserActionKeywordText("ongoing_metric_change", metricChangeLog), "连载中指标：播放量→追剧");
  assert.deepEqual(normalizeUsageLogFields(metricChangeLog, "ongoing_metric_change"), {
    platform: "missevan",
    source: "ongoing",
    previousMetric: "playback",
    metric: "secondary",
    success: true,
    keywordText: "连载中指标：播放量→追剧",
  });
  assert.equal(buildOngoingMetricChangeUsageLog({
    platform: "missevan",
    source: "ranks",
    previousMetric: "playback",
    metric: "secondary",
    success: true,
  }), null);
  assert.equal(buildOngoingMetricChangeUsageLog({
    platform: "manbo",
    source: "ongoing",
    previousMetric: "playback",
    metric: "other",
    success: true,
  }), null);
  assert.equal(buildOngoingMetricChangeUsageLog({
    platform: "manbo",
    source: "ongoing",
    previousMetric: "secondary",
    metric: "secondary",
    success: true,
  }), null);

  const ongoingShareLog = buildShareImageGenerateUsageLog({
    platform: "manbo",
    source: "ongoing",
    metric: "paid-id",
    itemCount: 4,
    isRetry: true,
    success: true,
    unexpected: "discarded",
  });
  assert.deepEqual(ongoingShareLog, {
    platform: "manbo",
    action: "share_image_generate",
    source: "ongoing",
    itemCount: 4,
    isRetry: true,
    success: true,
    metric: "paid-id",
  });
  assert.equal(buildUserActionKeywordText("share_image_generate", ongoingShareLog), "连载中图片分享（4项，重试）");
  const ranksShareLog = buildShareImageGenerateUsageLog({
    platform: "missevan",
    source: "ranks",
    categoryKey: "new",
    rankKey: "new_daily",
    itemCount: 2,
    isRetry: false,
    success: true,
  });
  assert.deepEqual(ranksShareLog, {
    platform: "missevan",
    action: "share_image_generate",
    source: "ranks",
    itemCount: 2,
    isRetry: false,
    success: true,
    categoryKey: "new",
    rankKey: "new_daily",
  });
  assert.equal(buildUserActionKeywordText("share_image_generate", ranksShareLog), "榜单图片分享（2项）");
  assert.equal(buildShareImageGenerateUsageLog({ ...ranksShareLog, platform: "cv", categoryKey: "partner", rankKey: "workCount" })?.platform, "cv");
  assert.equal(buildShareImageGenerateUsageLog({ ...ongoingShareLog, platform: "cv" }), null);
  assert.equal(buildShareImageGenerateUsageLog({
    platform: "other",
    source: "ranks",
    categoryKey: "new",
    rankKey: "new_daily",
    itemCount: 2,
    isRetry: false,
    success: true,
  }), null);
  assert.equal(buildShareImageGenerateUsageLog({
    platform: "manbo",
    source: "ongoing",
    metric: "invalid",
    itemCount: 2,
    isRetry: false,
    success: true,
  }), null);
  assert.equal(buildShareImageGenerateUsageLog({
    platform: "missevan",
    source: "ranks",
    categoryKey: "new",
    rankKey: "new_daily",
    itemCount: 0,
    isRetry: false,
    success: true,
  }), null);
  assert.equal(buildShareImageGenerateUsageLog({
    platform: "missevan",
    source: "ranks",
    categoryKey: "new",
    rankKey: "new_daily",
    itemCount: 2,
    isRetry: "false",
    success: true,
  }), null);
  assert.deepEqual(normalizeUsageLogFields({
    action: "search",
    keyword: "剑名不奈何",
    keywordText: "客户端伪造内容",
    keyResultText: "999",
    success: true,
  }, "search"), {
    keyword: "剑名不奈何",
    success: true,
    keywordText: "剑名不奈何",
  });
  assert.deepEqual(normalizeUsageLogFields({
    action: "ranks_open_search_result",
    platform: "missevan",
    titles: ["你的雪人能活多久 第一季"],
    keywordText: "客户端伪造内容",
    count: 1,
  }, "ranks_open_search_result"), {
    platform: "missevan",
    titles: ["你的雪人能活多久 第一季"],
    count: 1,
    source: "ranks",
    keywordText: "你的雪人能活多久 第一季",
  });
  assert.deepEqual(normalizeUsageLogFields({
    action: "cv_profile_open",
    platform: "missevan",
    source: "ranks",
    cvName: "倒霉死勒",
    success: true,
  }, "cv_profile_open"), {
    platform: "missevan",
    source: "ranks",
    cvName: "倒霉死勒",
    success: true,
    keywordText: "倒霉死勒",
  });
  assert.deepEqual(normalizeUsageLogFields({
    action: "compare",
    dramaIds: ["86178", "85974"],
    dramaTitles: ["情蛊", "奇洛李维斯回信"],
    keywordText: "客户端伪造内容",
    success: true,
  }, "compare"), {
    dramaIds: ["86178", "85974"],
    dramaTitles: ["情蛊", "奇洛李维斯回信"],
    success: true,
    keywordText: "情蛊, 奇洛李维斯回信",
  });
  assert.deepEqual(normalizeUsageLogFields({
    action: "manual_import",
    platform: "missevan",
    dramaIds: [95114],
    titles: ["赤霞珠"],
  }, "manual_import"), {
    platform: "missevan",
    dramaIds: [95114],
    titles: ["赤霞珠"],
    keywordText: "赤霞珠",
  });
  assert.equal(
    getStatsTaskSummaryLogLevel({
      outcome: "completed",
      success: false,
      failedCount: 0,
      accessDenied: true,
    }),
    "warn"
  );
  assert.equal(
    getStatsTaskSummaryLogLevel({ outcome: "completed", success: true, failedCount: 0 }),
    "info"
  );
  assert.equal(getStatsTaskSummaryLogLevel({ outcome: "failed" }), "error");
});

test("Manbo API search candidates normalize to search result cards", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeManboSearchApiCandidate, buildManboApiSearchFallbackCard } = await import("./server.js");

  const record = normalizeManboSearchApiCandidate({
    radioDramaId: 1653424609497710600,
    radioDramaIdStr: "1653424609497710659",
    title: "心眼·第一季",
    coverPic: "https://img.kilamanbo.com/h5/1701189900396700.jpg",
    watchCount: 15140036,
    collectionFormatText: "超过19万人追剧",
    cvNameStr: "陈张太康 & 文森",
    category: "有声剧",
    categoryLabels: [{ name: "广播剧" }],
    author: "耳东兔子",
    price: 188,
    vipFree: 1,
  });
  const card = buildManboApiSearchFallbackCard(record);

  assert.deepEqual(
    {
      id: card.id,
      name: card.name,
      cover: card.cover,
      view_count: card.view_count,
      playCountWan: card.playCountWan,
      platform: card.platform,
      checked: card.checked,
      search_source: card.search_source,
      content_type_label: card.content_type_label,
      payment_label: card.payment_label,
      main_cvs: card.main_cvs,
      main_cv_text: card.main_cv_text,
      author: card.author,
    },
    {
      id: "1653424609497710659",
      name: "心眼·第一季",
      cover: "https://img.kilamanbo.com/h5/1701189900396700.jpg",
      view_count: 15140036,
      playCountWan: "1514.0万",
      platform: "manbo",
      checked: false,
      search_source: "manbo_api",
      content_type_label: "有声剧",
      payment_label: "会员",
      main_cvs: ["陈张太康", "文森"],
      main_cv_text: "主要CV：陈张太康，文森",
      author: "耳东兔子",
    }
  );
});

test("Manbo API search payment labels follow price and vipFree", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeManboSearchApiCandidate, buildManboApiSearchFallbackCard } = await import("./server.js");

  const buildCard = (overrides) =>
    buildManboApiSearchFallbackCard(
      normalizeManboSearchApiCandidate({
        radioDramaIdStr: String(overrides.id),
        title: `测试剧${overrides.id}`,
        category: "广播剧",
        ...overrides,
      })
    );

  assert.equal(buildCard({ id: 1, price: 999, vipFree: 1 }).payment_label, "会员");
  assert.equal(buildCard({ id: 2, price: 101, vipFree: 0 }).payment_label, "付费");
  assert.equal(buildCard({ id: 3, price: 100, vipFree: 0 }).payment_label, "免费");
  assert.equal(buildCard({ id: 4, price: 0, vipFree: 0 }).payment_label, "免费");
});

test("Manbo search source chooses library records before API fallback", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { selectManboSearchSourceRecords } = await import("./server.js");

  const libraryRecords = [{ dramaId: "1", name: "本地结果" }];
  const apiRecords = [{ dramaId: "2", name: "接口结果" }];

  assert.deepEqual(selectManboSearchSourceRecords(libraryRecords, apiRecords), {
    source: "library",
    records: libraryRecords,
  });
  assert.deepEqual(selectManboSearchSourceRecords([], apiRecords), {
    source: "manbo_api",
    records: apiRecords,
  });
});

test("Manbo API search payload parser rejects business error responses", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeManboSearchApiPayloadRecords } = await import("./server.js");

  assert.throws(
    () =>
      normalizeManboSearchApiPayloadRecords({
        h: { code: 429, msg: "too many requests" },
        b: { searchStructureNewRespList: [] },
      }),
    /Manbo search API error 429: too many requests/
  );
});

test("Missevan drama detail exposes lastupdate_time as updated_at", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeMissevanDramaInfo } = await import("./server.js");

  const info = normalizeMissevanDramaInfo({
    drama: {
      id: 29187,
      name: "吞海 第一季",
      lastupdate_time: "2026-05-18 12:34:56",
    },
    episodes: { episode: [] },
  });

  assert.equal(info.drama.updated_at, "2026-05-18 12:34:56");
});

test("Manbo drama detail exposes updateTime as updated_at", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { normalizeManboDramaInfo } = await import("./server.js");

  const info = normalizeManboDramaInfo({
    radioDramaIdStr: "123456789012345678",
    title: "测试漫播剧",
    updateTime: "2026-05-18T12:34:56+08:00",
    setRespList: [],
  });

  assert.equal(info.drama.updated_at, "2026-05-18T12:34:56+08:00");
});

test("Missevan library search ranks complete term prefixes above ordinary prefixes", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "3004",
      soundIds: [],
      title: "魔道祖师日语版 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "3003",
      soundIds: [],
      title: "魔道祖师第三季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "3002",
      soundIds: [],
      title: "魔道祖师 第二季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "3001",
      soundIds: [],
      title: "魔道祖师 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "魔道祖师").map((item) => item.title);

  assert.deepEqual(results, [
    "魔道祖师 第一季",
    "魔道祖师 第二季",
    "魔道祖师第三季",
    "魔道祖师日语版 第一季",
  ]);
});

test("Manbo library search ranks complete term prefixes above ordinary prefixes", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchManboLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "4002",
      name: "魔道祖师日语版 第一季",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "",
    },
    {
      dramaId: "4001",
      name: "魔道祖师 第一季",
      aliases: [],
      mainCvNicknames: [],
      mainCvNames: [],
      mainCvRoleNames: [],
      seriesTitle: "",
      author: "",
      catalogName: "",
    },
  ];

  const results = searchManboLibraryRecords(records, "魔道祖师").map((item) => item.name);

  assert.deepEqual(results, ["魔道祖师 第一季", "魔道祖师日语版 第一季"]);
});

test("library search sorts ordinary prefix matches by season when they share a title base", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "5001",
      soundIds: [],
      title: "魔道祖师日语版 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "5002",
      soundIds: [],
      title: "魔道祖师日语版 第二季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "魔道祖师日").map((item) => item.title);

  assert.deepEqual(results, [
    "魔道祖师日语版 第一季",
    "魔道祖师日语版 第二季",
  ]);
});

test("library search ranks regular seasons before special entries for the same title base", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "6006",
      soundIds: [],
      title: "撒野 粤语版",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "6005",
      soundIds: [],
      title: "撒野 独家番外",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "6004",
      soundIds: [],
      title: "撒野 小剧场",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "6003",
      soundIds: [],
      title: "撒野 番外篇",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "6002",
      soundIds: [],
      title: "撒野 第二季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "6001",
      soundIds: [],
      title: "撒野 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "撒野").map((item) => item.title);

  assert.deepEqual(results, [
    "撒野 第一季",
    "撒野 第二季",
    "撒野 粤语版",
    "撒野 独家番外",
    "撒野 小剧场",
    "撒野 番外篇",
  ]);
});

test("library search sorts partial title seasons and parts before later seasons", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "7003",
      soundIds: [],
      title: "魔道祖师日语版 第二季（上）",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "7002",
      soundIds: [],
      title: "魔道祖师日语版 第一季（下）",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "7001",
      soundIds: [],
      title: "魔道祖师日语版 第一季（上）",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "魔道祖师").map((item) => item.title);

  assert.deepEqual(results, [
    "魔道祖师日语版 第一季（上）",
    "魔道祖师日语版 第一季（下）",
    "魔道祖师日语版 第二季（上）",
  ]);
});

test("library search keeps a plain partial title before its special entry", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "8002",
      soundIds: [],
      title: "奇洛李维斯回信 番外篇",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "8001",
      soundIds: [],
      title: "奇洛李维斯回信",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "回信").map((item) => item.title);

  assert.deepEqual(results, ["奇洛李维斯回信", "奇洛李维斯回信 番外篇"]);
});

test("library search orders title-base groups by ID then sorts entries inside each group", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { searchMissevanLibraryRecords } = await import("./server.js");
  const records = [
    {
      dramaId: "9004",
      soundIds: [],
      title: "aaamykeyword 番外篇",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "9003",
      soundIds: [],
      title: "bbbmykeywordccc 第一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "9002",
      soundIds: [],
      title: "dddmykeyword",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
    {
      dramaId: "9001",
      soundIds: [],
      title: "aaamykeyword 全一季",
      seriesTitle: "",
      cvnames: {},
      cvroles: {},
      author: "",
      catalog: 89,
    },
  ];

  const results = searchMissevanLibraryRecords(records, "mykeyword").map((item) => item.title);

  assert.deepEqual(results, [
    "aaamykeyword 全一季",
    "aaamykeyword 番外篇",
    "bbbmykeywordccc 第一季",
    "dddmykeyword",
  ]);
});

test("info store read failure preserves an already loaded snapshot", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getInfoStoreReadFailureSnapshot } = await import("./server.js");
  const store = {
    loaded: true,
    snapshot: {
      version: 1,
      updatedAt: 1710000000000,
      records: [
        {
          dramaId: "101",
          name: "已加载作品",
        },
      ],
    },
  };

  const fallbackSnapshot = getInfoStoreReadFailureSnapshot(store);

  assert.deepEqual(fallbackSnapshot, store.snapshot);
  assert.notEqual(fallbackSnapshot, store.snapshot);
  fallbackSnapshot.records[0].name = "修改副本";
  assert.equal(store.snapshot.records[0].name, "已加载作品");
});

test("search metric detail patches expose normalized base card fields", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const {
    buildManboSearchCardPatch,
    buildMissevanSearchCardPatch,
  } = await import("./server.js");

  assert.deepEqual(
    buildMissevanSearchCardPatch({
      drama: {
        name: "猫耳作品",
        cover: " https://example.com/missevan.jpg ",
        author: "作者甲",
        vip: 0,
        price: 0,
        member_price: 0,
        is_member: false,
      },
      cvs: [{ displayName: "主役甲" }],
      episodes: { episode: [{ sound_id: 12345 }] },
    }),
    {
      cover: "https://example.com/missevan.jpg",
      name: "猫耳作品",
      author: "作者甲",
      main_cvs: ["主役甲"],
      main_cv_text: "主要CV：主役甲",
      content_type_label: "",
      payment_label: "免费",
      sound_id: 12345,
      vip: 0,
      price: 0,
      member_price: 0,
      is_member: false,
    }
  );

  assert.deepEqual(
    buildManboSearchCardPatch({
      drama: {
        id: "2174449355623235622",
        name: "忏悔地",
        cover: "https://img.kilamanbo.com/cover.jpg",
        author: "作者乙",
        main_cvs: ["主役乙"],
        catalogName: "广播剧",
        price: 0,
        view_count: 10,
        subscription_num: 2,
        diamond_value: 3,
        is_member: false,
      },
      episodes: { episode: [{ sound_id: "2190000000000000000" }] },
    }),
    {
      cover: "https://img.kilamanbo.com/cover.jpg",
      name: "忏悔地",
      author: "作者乙",
      main_cvs: ["主役乙"],
      main_cv_text: "主要CV：主役乙",
      content_type_label: "广播剧",
      payment_label: "免费",
      sound_id: "2190000000000000000",
      price: 0,
      is_member: false,
    }
  );
});

test("ranks cache policy supports the Beijing morning update window", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getRanksCachePolicyForConfig } = await import("./server.js");

  const policy = getRanksCachePolicyForConfig(Date.parse("2026-01-10T23:30:00Z"), {
    timeZone: "Asia/Shanghai",
    startHour: 7,
    endHour: 10,
    ttlMs: 10 * 60 * 1000,
  });

  assert.equal(policy.inUpdateWindow, true);
  assert.equal(policy.ttlMs, 10 * 60 * 1000);
});

test("ranks cache remains permanently fresh outside the morning update window", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { getRanksCachePolicyForConfig, isRanksCacheEntryFreshForConfig } = await import("./server.js");
  const now = Date.parse("2026-01-10T22:30:00Z");
  const loadedAt = Date.parse("2026-01-01T12:00:00Z");
  const config = {
    timeZone: "Asia/Shanghai",
    startHour: 7,
    endHour: 10,
    ttlMs: 10 * 60 * 1000,
  };

  assert.deepEqual(getRanksCachePolicyForConfig(now, config), {
    inUpdateWindow: false,
    ttlMs: Infinity,
  });
  assert.equal(isRanksCacheEntryFreshForConfig(loadedAt, now, config), true);
});

test("ranks cache expires after ten minutes once the morning update window starts", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { isRanksCacheEntryFreshForConfig } = await import("./server.js");
  const loadedAt = Date.parse("2026-01-10T22:59:00Z");
  const config = {
    timeZone: "Asia/Shanghai",
    startHour: 7,
    endHour: 10,
    ttlMs: 10 * 60 * 1000,
  };

  assert.equal(isRanksCacheEntryFreshForConfig(loadedAt, Date.parse("2026-01-10T23:08:00Z"), config), true);
  assert.equal(isRanksCacheEntryFreshForConfig(loadedAt, Date.parse("2026-01-10T23:10:00Z"), config), false);
});


test("website retention preserves real danmaku trace summaries and removes only repeated attempt records", async () => {
  process.env.START_SERVER_ON_IMPORT = "false";
  const { buildOperationTraceLog, normalizeOperationAttemptLogFields } = await import("./server.js");
  const { createWebsiteLogPolicy } = await import("./server/websiteLogPolicy.js");
  const { createLogPayload } = await import("./server/logger.js");
  const policy = createWebsiteLogPolicy({ sampleRate: 0 });
  for (const outcome of ["completed", "failed", "cancelled"]) {
    const trace = { event: "danmaku_summary", fields: { platform: "missevan", soundId: 123 }, startedAt: 1000,
      attempts: [
        { endpoint: "sound/getdm", attempt: 1, status: 418, durationMs: 100, success: false, accessDenied: true },
        { endpoint: "sound/getdm", attempt: 2, status: outcome === "cancelled" ? "cancelled" : 200,
          durationMs: 200, success: outcome === "completed", fallbackUsed: true, fallbackRoute: "render" },
      ] };
    const result = buildOperationTraceLog(trace, { action: "danmaku_summary", success: outcome === "completed",
      cancelled: outcome === "cancelled", status: outcome, fetchedAt: "2026-10-03T00:00:00.000Z",
      cached: false, sharedWait: false, cacheAgeMs: 0, cacheEntries: 1 }, 2000);
    const summary = createLogPayload({ level: result.level, category: "operation", event: "danmaku_summary",
      fields: { ...result.fields, operationId: "same-operation", taskId: "same-task" } });
    assert.strictEqual(policy(summary), summary);
    assert.equal(summary.attempts.length, 2);
    assert.equal(summary.attempts[0].status, 418);
    assert.equal(summary.fetchedAt, "2026-10-03T00:00:00.000Z");
    assert.equal(summary.operationId, "same-operation");
    for (const attempt of result.anomalousAttempts) {
      const duplicate = createLogPayload({ level: "warn", category: "operation", event: "external_request_attempt",
        fields: { operation: "danmaku_summary", ...normalizeOperationAttemptLogFields(attempt) } });
      assert.equal(policy(duplicate), null);
    }
  }
});
