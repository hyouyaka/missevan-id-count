export function registerMissevanRoutes(router, {
  desktopApp = false,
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
  normalizeIds,
  normalizeDramaIds,
  normalizeMissevanDramaCardItems,
  normalizeStatsTaskSource,
  normalizeStringArray,
  queueNewDramaIdsAppend,
  refreshMissevanCooldownState,
  sleep,
  writeUsageLog,
}) {
  router.post("/getdramacards", expensiveDataLimiter, async (req, res) => {
    if (!ensureMissevanEnabled(res)) {
      return;
    }
    const inputItems = normalizeMissevanDramaCardItems({
      dramaIds: req.body?.drama_ids || [],
      items: req.body?.items || [],
    });
    const usageAction = normalizeDramaCardUsageAction(req.body.usageAction);
    const usageTitles = normalizeStringArray(req.body?.titles, inputItems.length);
    const usageSource = normalizeStatsTaskSource(req.body?.source);
    const suppressUsageLog = req.body?.suppressUsageLog === true;
    const results = [];
    const failedIds = [];
    const failedItems = [];
    let accessDenied = false;

    if (!desktopApp) await ensureInfoStoreLoaded(missevanInfoStore);
    await refreshMissevanCooldownState();
    const newDramaIds = [];
    for (const item of inputItems) {
      if (item.type === "invalid") {
        failedItems.push(item.raw);
        continue;
      }

      const localRecord = !desktopApp && item.type === "drama"
        ? missevanInfoStore.byDramaId.get(String(item.id))
        : null;
      if (localRecord) {
        results.push({
          ...buildMissevanSearchFallbackCard(localRecord),
          checked: true,
        });
        continue;
      }

      try {
        const resolved = await buildMissevanDramaCardFromInput(item);

        if (resolved?.card) {
          if (resolved.isNewDrama) {
            newDramaIds.push(resolved.dramaId);
          }
          results.push(resolved.card);
        } else {
          if (item.type === "drama") {
            failedIds.push(Number(item.id));
          }
          failedItems.push(item.raw);
        }
      } catch (error) {
        accessDenied =
          accessDenied ||
          isMissevanAccessDenied(error);
        void logger.error("missevan_drama_card_fetch_failed", error, {
          platform: "missevan",
          item: item.raw,
        });
        if (item.type === "drama") {
          failedIds.push(Number(item.id));
        }
        failedItems.push(item.raw);
        if (accessDenied) {
          break;
        }
      }
    }

    if (!desktopApp && newDramaIds.length > 0) {
      fireAndForget("Failed to append new Missevan drama ids", async () => {
        const missingDramaIds = await filterUntrackedNewDramaIds("missevan", newDramaIds);
        if (missingDramaIds.length > 0) {
          await queueNewDramaIdsAppend("missevan", missingDramaIds);
        }
      });
    }

    const dedupedResults = dedupeMissevanDramaCardResults(results);
    if (inputItems.length && !suppressUsageLog) {
      const resolvedUsageTitles = normalizeStringArray([
        ...usageTitles,
        ...dedupedResults.map((item) => item?.name ?? item?.title),
      ], inputItems.length);
      void writeUsageLog({
        platform: "missevan",
        action: usageAction,
        dramaIds: inputItems
          .filter((item) => item.type === "drama")
          .map((item) => Number(item.id)),
        soundIds: inputItems
          .filter((item) => item.type === "sound")
          .map((item) => Number(item.id)),
        ...(resolvedUsageTitles.length ? { titles: resolvedUsageTitles } : {}),
        ...(usageSource ? { source: usageSource } : {}),
        count: inputItems.length,
      });
    }

    return res.json({
      success: dedupedResults.length > 0,
      results: dedupedResults,
      failedIds,
      failedItems,
      accessDenied,
    });
  });

  router.post("/getdramas", expensiveDataLimiter, async (req, res) => {
    if (!ensureMissevanEnabled(res)) {
      return;
    }
    const ids = normalizeDramaIds(req.body.drama_ids || []);
    const soundIdMap = req.body.sound_id_map || {};
    const forceRefresh = req.body?.force_refresh === true;
    const allowPaidIdFallback = req.body?.allow_paid_id_fallback === true;
    const allowHistoricalRevenue = req.body?.allow_historical_revenue === true;
    const skipHistoricalEpisodeTitles = allowHistoricalRevenue && req.body?.skip_historical_episode_titles === true;
    const allowHistoricalEpisodes = !allowPaidIdFallback && !allowHistoricalRevenue && req.body?.allow_historical_episodes === true;
    const results = [];
    const { signal, cleanup } = createRequestAbortContext(req, res);
    let historicalEpisodeTitles;
    const getHistoricalEpisodeTitles = () => {
      historicalEpisodeTitles ??= loadMissevanHistoricalEpisodeTitles(signal);
      return historicalEpisodeTitles;
    };

    try {
      if (signal.aborted) return;
      await refreshMissevanCooldownState();
      for (const [index, id] of ids.entries()) {
        if (signal.aborted) return;
        try {
          const soundId = Number(soundIdMap[String(id)] ?? soundIdMap[id] ?? 0);
          const info = await fetchDramaInfo(id, soundId > 0 ? soundId : null, {
            forceRefresh,
            allowPaidIdFallback,
            allowHistoricalEpisodes,
            allowHistoricalRevenue,
            skipHistoricalEpisodeTitles,
            getHistoricalEpisodeTitles,
            signal,
          });

          if (signal.aborted) return;
          results.push(info ? { success: true, id, info } : { success: false, id, accessDenied: false });
        } catch (error) {
          if (signal.aborted) return;
          const accessDenied = isMissevanAccessDenied(error);
          void logger.error("missevan_drama_fetch_failed", error, {
            platform: "missevan",
            dramaId: id,
          });
          results.push({
            success: false,
            id,
            accessDenied,
            ...(error?.catalogForbidden ? { catalog_forbidden: true } : {}),
            ...(error?.historicalCard ? { historical_card: error.historicalCard } : {}),
          });
          if (accessDenied) {
            ids.slice(index + 1).forEach((remainingId) => {
              results.push({ success: false, id: remainingId, accessDenied: true });
            });
            break;
          }
        }
      }
      if (!signal.aborted) return res.json(results);
    } finally {
      cleanup();
    }
  });

  router.post("/getsoundsummary", expensiveDataLimiter, async (req, res) => {
    if (!ensureMissevanEnabled(res)) {
      return;
    }
    const soundIds = normalizeIds(req.body.sound_ids || []);
    const results = [];

    await refreshMissevanCooldownState();
    let stoppedByAccessDenied = false;
    let stopIndex = soundIds.length;
    for (let index = 0; index < soundIds.length; index += 1) {
      const soundId = soundIds[index];
      try {
        results.push(await fetchSoundSummary(soundId));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        void logger.error("missevan_sound_summary_fetch_failed", error, {
          platform: "missevan",
          soundId,
        });
        results.push({
          sound_id: Number(soundId),
          success: false,
          view_count: null,
          viewCountWan: "",
          playCountFailed: true,
          accessDenied:
            isMissevanAccessDenied(error),
          error: message,
        });
        if (isMissevanAccessDenied(error)) {
          stoppedByAccessDenied = true;
          stopIndex = index + 1;
          break;
        }
      }

      await sleep(350);
    }

    if (stoppedByAccessDenied) {
      soundIds.slice(stopIndex).forEach((soundId) => {
        results.push({
          sound_id: Number(soundId),
          success: false,
          view_count: null,
          viewCountWan: "",
          playCountFailed: true,
          accessDenied: true,
          error: "ACCESS_DENIED_COOLDOWN",
        });
      });
    }

    return res.json(results);
  });

  router.post("/getrewardsummary", expensiveDataLimiter, async (req, res) => {
    if (!ensureMissevanEnabled(res)) {
      return;
    }
    const dramaId = Number(req.body.drama_id ?? 0);

    if (!dramaId) {
      return res.json({
        success: false,
        drama_id: 0,
        rewardCoinTotal: 0,
        accessDenied: false,
        error: "Missing drama_id",
      });
    }

    try {
      await refreshMissevanCooldownState();
      const result = await fetchRewardSummary(dramaId);
      return res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      void logger.error("missevan_reward_summary_fetch_failed", error, {
        platform: "missevan",
        dramaId,
      });
      return res.json({
        success: false,
        drama_id: dramaId,
        rewardCoinTotal: 0,
        accessDenied:
          isAccessDeniedError(error) ||
          String(message).startsWith("ACCESS_DENIED_COOLDOWN:"),
        error: message,
      });
    }
  });

  router.post("/getrewardmeta", expensiveDataLimiter, async (req, res) => {
    if (!ensureMissevanEnabled(res)) {
      return;
    }
    const dramaId = Number(req.body.drama_id ?? 0);

    if (!dramaId) {
      return res.json({
        success: false,
        drama_id: 0,
        reward_num: null,
        accessDenied: false,
        error: "Missing drama_id",
      });
    }

    try {
      await refreshMissevanCooldownState();
      const result = await fetchRewardDetailMeta(dramaId);
      return res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      void logger.error("missevan_reward_meta_fetch_failed", error, {
        platform: "missevan",
        dramaId,
      });
      return res.json({
        success: false,
        drama_id: dramaId,
        reward_num: null,
        accessDenied:
          isAccessDeniedError(error) ||
          String(message).startsWith("ACCESS_DENIED_COOLDOWN:"),
        error: message,
      });
    }
  });

  router.post("/getsounddanmaku", expensiveDataLimiter, async (req, res) => {
    if (!ensureMissevanEnabled(res)) {
      return;
    }
    const {
      sound_id: soundId,
      drama_title: dramaTitle = "",
      episode_title: episodeTitle = "",
    } = req.body;

    if (!soundId) {
      return res.json({
        success: false,
        sound_id: 0,
        drama_title: dramaTitle,
        episode_title: episodeTitle,
        danmaku: 0,
        users: [],
        accessDenied: false,
        error: "Missing sound_id",
      });
    }

    await refreshMissevanCooldownState();
    const result = await fetchDanmakuSummary(soundId, dramaTitle, episodeTitle);
    return res.json(result);
  });
}
