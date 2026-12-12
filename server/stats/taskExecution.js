import { getManboRevenueType as resolveManboRevenueType, getRevenueEpisodesForDrama } from "../../shared/revenueEpisodeSelection.js";
import { buildPaidCoefficientBasis } from "../../shared/paidCoefficient.js";

export function getManboRevenueType(info, isMemberDramaInfo) {
  return resolveManboRevenueType(info, typeof isMemberDramaInfo === "function" ? isMemberDramaInfo : () => false);
}

function createEpisodeDetail({
  platform,
  dramaId,
  episodeId,
  episodeTitle,
  status = "success",
  totalDanmaku,
  fetchedDanmaku,
  uniqueUsers,
  fetchedAt,
  cached,
}) {
  const normalizedPlatform = String(platform ?? "").trim();
  const normalizedDramaId = String(dramaId ?? "").trim();
  const normalizedEpisodeId = String(episodeId ?? "").trim();
  const normalizedTitle = String(episodeTitle ?? "").trim();
  const normalizedTotal = Number(totalDanmaku);
  const normalizedFetched = Number(fetchedDanmaku);
  const normalizedUniqueUsers = Number(uniqueUsers);
  const normalizedStatus = status === "failed" ? "failed" : "success";
  return {
    key: `${normalizedPlatform}:${normalizedDramaId}:${normalizedEpisodeId}`,
    dramaId: normalizedDramaId,
    episodeId: normalizedEpisodeId,
    title: normalizedTitle || "未知分集",
    status: normalizedStatus,
    ...(normalizedStatus === "success" && fetchedAt ? { fetchedAt, cached: cached === true } : {}),
    totalDanmaku:
      totalDanmaku != null && Number.isFinite(normalizedTotal) && normalizedTotal >= 0
        ? normalizedTotal
        : null,
    fetchedDanmaku:
      normalizedStatus === "success" && Number.isFinite(normalizedFetched) && normalizedFetched >= 0
        ? normalizedFetched
        : null,
    uniqueUsers:
      normalizedStatus === "success" && Number.isFinite(normalizedUniqueUsers) && normalizedUniqueUsers >= 0
        ? normalizedUniqueUsers
        : null,
  };
}

function getOrderedEpisodeDetails(detailsByKey, orderedKeys) {
  const details = detailsByKey instanceof Map ? detailsByKey : new Map();
  const detectedKeys = Array.from(details.keys());
  const detectedSet = new Set(detectedKeys);
  const emitted = new Set();
  const sortedKeys = [];
  (Array.isArray(orderedKeys) ? orderedKeys : []).forEach((key) => {
    if (!detectedSet.has(key) || emitted.has(key)) {
      return;
    }
    emitted.add(key);
    sortedKeys.push(key);
  });
  detectedKeys.forEach((key) => {
    if (!emitted.has(key)) {
      emitted.add(key);
      sortedKeys.push(key);
    }
  });
  return sortedKeys
    .map((key) => details.get(key))
    .filter(Boolean);
}

function buildEpisodeDetailKey(platform, dramaId, episodeId) {
  return `${String(platform ?? "").trim()}:${String(dramaId ?? "").trim()}:${String(episodeId ?? "").trim()}`;
}

function getHistoricalEpisodeDramaIds(episodes) {
  return new Set(episodes.filter((episode) => episode.historical_episodes === true)
    .map((episode) => String(episode.drama_id ?? "").trim()).filter(Boolean));
}

async function getMissevanOverflowTotalDanmaku(missevanClient, soundId, signal) {
  try {
    const summary = await missevanClient.getSoundSummary(soundId, {
      forceRefresh: true,
      signal,
    });
    if (summary?.comment_count == null || summary.comment_count === "") {
      return null;
    }
    const commentCount = Number(summary.comment_count);
    return Number.isFinite(commentCount) && commentCount >= 0
      ? commentCount
      : null;
  } catch (_error) {
    return null;
  }
}

export function createStatsTaskExecutor(dependencies = {}) {
  const {
    aggregateRevenueFinancials,
    buildIdDramaMap,
    buildPlayCountDramaMap,
    buildMissevanPlayCountWorkPlan,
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
  } = dependencies;
  function createRevenueSummary(results) {
    const safeResults = Array.isArray(results) ? results : [];
    const totalPaidUserSet = new Set();
    let totalPaidCount = 0;
    let totalDanmakuPaidUserCount = 0;
    let totalViewCount = 0;
    let rewardTotal = 0;
    let rewardNum = 0;
    let hasRewardNum = false;
    let failed = false;
    let platform = safeResults[0]?.platform || "";
    let currencyUnit = platform === "manbo" ? "红豆" : "钻石";
    let allPayCount = safeResults.length > 0;
    let hasPayCount = false;
    let hasDanmakuIds = false;

    safeResults.forEach((item) => {
      platform = platform || item?.platform || "";
      currencyUnit = platform === "manbo" ? "红豆" : "钻石";
      const paidCountSource = String(item?.paidCountSource || "");
      if (paidCountSource === "pay_count" || paidCountSource === "pay_count_and_danmaku_ids") {
        hasPayCount = true;
        totalPaidCount += Number(item?.payCount ?? item?.paidUserCount ?? 0);
      }
      if (paidCountSource !== "pay_count") {
        allPayCount = false;
        hasDanmakuIds = true;
      }
      (Array.isArray(item?.paidUserIds) ? item.paidUserIds : []).forEach((uid) => {
        if (uid != null && uid !== "") {
          totalPaidUserSet.add(String(uid));
        }
      });
      totalViewCount += Number(item?.viewCount ?? 0);
      rewardTotal += platform === "manbo"
        ? Number(item?.diamondValue ?? 0)
        : Number(item?.rewardCoinTotal ?? 0);
      const normalizedRewardNum = normalizeOptionalFiniteNumber(item?.rewardNum);
      if (normalizedRewardNum != null) {
        rewardNum += normalizedRewardNum;
        hasRewardNum = true;
      }
      failed = failed || Boolean(item?.failed);
    });

    const financials = aggregateRevenueFinancials(safeResults, platform);
    const {
      estimatedRevenueYuan,
      minRevenueYuan,
      maxRevenueYuan,
      hasSummaryPrice,
      titlePriceTotal,
      titleMemberPriceTotal,
    } = financials;

    const baseTitle = `汇总 / 已选 ${safeResults.length} 部`;
    let summaryTitle = baseTitle;
    if (hasSummaryPrice) {
      summaryTitle = titleMemberPriceTotal != null
        ? `${baseTitle}，总价 ${titlePriceTotal}（会员 ${titleMemberPriceTotal}）${currencyUnit}`
        : `${baseTitle}，总价 ${titlePriceTotal} ${currencyUnit}`;
    }

    totalDanmakuPaidUserCount = totalPaidUserSet.size;
    const paidCountSourceSummary = allPayCount
      ? "pay_count"
      : hasPayCount
        ? "mixed"
        : "danmaku_ids";

    return {
      platform,
      currencyUnit,
      selectedDramaCount: safeResults.length,
      totalPaidUserCount: paidCountSourceSummary === "pay_count"
        ? totalPaidCount
        : paidCountSourceSummary === "danmaku_ids"
          ? totalDanmakuPaidUserCount
          : null,
      totalPayCount: hasPayCount ? totalPaidCount : null,
      totalDanmakuPaidUserCount: hasDanmakuIds ? totalDanmakuPaidUserCount : null,
      paidCountSourceSummary,
      totalViewCount,
      rewardTotal,
      rewardNum: platform === "missevan" && hasRewardNum ? rewardNum : null,
      hasSummaryPrice,
      titlePriceTotal,
      titleMemberPriceTotal,
      estimatedRevenueYuan,
      minRevenueYuan,
      maxRevenueYuan,
      failed,
      summaryTitle,
    };
  }

  function compactRevenueResults(results) {
    return (Array.isArray(results) ? results : []).map((item) => {
      const { paidUserIds: _paidUserIds, ...compactItem } = item || {};
      return { ...compactItem, paidCoefficientBasis: buildPaidCoefficientBasis(compactItem) };
    });
  }

  function getManboRevenueType(info) {
    return resolveManboRevenueType(info, isManboMemberDramaInfo);
  }

  function getManboRevenueEpisodes(info, revenueType) {
    return getRevenueEpisodesForDrama("manbo", info, { revenueType });
  }

  function resolveManboSeasonPricing(dramaInfo) {
    const drama = dramaInfo?.drama || {};
    const titlePrice = Math.max(0, Number(drama.price ?? 0));
    const memberPriceCandidate = Math.max(0, Number(drama.member_price ?? 0));
    const titleMemberPrice = memberPriceCandidate > 0
      ? memberPriceCandidate
      : titlePrice;
    const hasDiscountRange = titlePrice > 0 && memberPriceCandidate > 0 && titleMemberPrice < titlePrice;

    return {
      titlePrice,
      titleMemberPrice,
      hasDiscountRange,
      includeInSummaryPrice: titlePrice > 0,
    };
  }

  function getManboRevenueSubtitle(title, dramaInfo, revenueType, episodes) {
    if (revenueType === "member") {
      return `${title} / 会员剧（仅计算投喂）`;
    }
    if (revenueType === "season") {
      const seasonPricing = resolveManboSeasonPricing(dramaInfo);
      if (seasonPricing.hasDiscountRange) {
        return `${title} / 全季${seasonPricing.titlePrice}（折后${seasonPricing.titleMemberPrice}）红豆`;
      }
      return `${title} / 全季${seasonPricing.titlePrice}红豆`;
    }
    if (revenueType === "episode") {
      const prices = [...new Set(
        episodes.map((episode) => Number(episode?.price ?? 0)).filter((price) => price > 0)
      )];
      return prices.length === 1
        ? `${title} / 每集${prices[0]}红豆`
        : `${title} / 分集付费红豆`;
    }
    return `${title} / 暂不支持收益预估`;
  }

  function getManboPayCount(info) {
    return normalizeOptionalFiniteNumber(info?.drama?.pay_count);
  }

  function shouldUseManboOfficialPayCount(info, revenueType) {
    const payCount = getManboPayCount(info);
    return revenueType !== "episode" && revenueType !== "member" && Number(payCount ?? 0) > 0;
  }

  function finalizeCancelledTask(task, patch = {}) {
    return {
      status: "cancelled",
      patch: {
      currentAction: patch.currentAction || "统计已取消",
      result: patch.result ?? task.result ?? null,
      ...patch,
      },
    };
  }

  function initializeRevenueProgress(task, dramaIds) {
    const normalizedDramaIds = Array.isArray(dramaIds) ? dramaIds : [];
    task.progressTotalUnits = Math.max(1, normalizedDramaIds.length);
    task.progressCompletedUnits = 0;
  }

  function setRevenueProgress(task, completedUnits, currentAction) {
    task.progressCompletedUnits = Math.max(
      0,
      Math.min(Number(completedUnits ?? 0) || 0, Number(task.progressTotalUnits ?? 0) || 0)
    );
    reportStatsTask(task, {
      progress: task.progressTotalUnits > 0
        ? Math.floor((task.progressCompletedUnits / task.progressTotalUnits) * 100)
        : 100,
      currentAction,
    });
  }

  function advanceRevenueProgress(task, units, currentAction) {
    const nextCompletedUnits = (Number(task.progressCompletedUnits ?? 0) || 0)
      + Math.max(0, Number(units ?? 0) || 0);
    setRevenueProgress(task, nextCompletedUnits, currentAction);
  }

  function createRevenueDramaUnit(task, title, episodeCount, stageUnits = 2) {
    const normalizedEpisodeCount = Math.max(0, Number(episodeCount ?? 0) || 0);
    const normalizedStageUnits = Math.max(1, Number(stageUnits ?? 0) || 0);
    return {
      title,
      totalEpisodes: normalizedEpisodeCount,
      stageUnits: normalizedStageUnits,
      totalUnits: normalizedStageUnits + normalizedEpisodeCount,
      startCompletedUnits: Number(task.progressCompletedUnits ?? 0) || 0,
    };
  }

  function completeRevenueDramaUnits(task, dramaUnit, currentAction) {
    if (!dramaUnit) {
      return;
    }
    const consumedUnits = (Number(task.progressCompletedUnits ?? 0) || 0)
      - Number(dramaUnit.startCompletedUnits ?? 0);
    const remainingUnits = Math.max(0, Number(dramaUnit.totalUnits ?? 0) - consumedUnits);
    if (remainingUnits > 0) {
      advanceRevenueProgress(task, remainingUnits, currentAction);
      return;
    }
    reportStatsTask(task, {
      currentAction,
    });
  }

  async function executeMissevanIdTask(task) {
    const episodes = Array.isArray(task.episodes) ? task.episodes : [];
    const dramaMap = buildIdDramaMap(episodes);
    const historicalDramaIds = getHistoricalEpisodeDramaIds(episodes);
    const getIdResults = () => Array.from(dramaMap.values()).map((drama) => ({
      dramaId: drama.dramaId,
      title: drama.title,
      selectedEpisodeCount: drama.selectedEpisodeCount,
      danmaku: drama.danmaku,
      users: drama.userSet.size,
      ...(historicalDramaIds.has(drama.dramaId) ? { historicalEpisodes: true } : {}),
    }));
    const allUsers = new Set();
    const episodeDetails = new Map();

    reportStatsTask(task, {
      status: "running",
      currentAction: "开始统计弹幕与去重 ID",
      progress: 0,
      totalDanmaku: 0,
      totalUsers: 0,
    });

    await refreshMissevanCooldownState();
    if (shouldBlockMissevanAccessForCooldown()) {
      task.accessDenied = true;
      return reportStatsTask(task, {
        status: "completed",
        progress: 100,
        currentAction: "访问受限",
        totalUsers: 0,
        result: {
          idResults: getIdResults(),
          episodeDetails: [],
          totalDanmaku: 0,
          totalUsers: 0,
          idSelectedEpisodeCount: task.totalCount,
        },
      });
    }

    await runWithConcurrency(episodes, 1, async (episode) => {
      if (task.cancelled || task.accessDenied) {
        return;
      }
      const soundId = Number(episode?.sound_id ?? 0);
      const dramaId = String(episode?.drama_id ?? "").trim();
      const dramaTitle = String(episode?.drama_title ?? "").trim() || "Unknown";
      const episodeTitle = String(episode?.episode_title ?? episode?.name ?? "").trim();
      const durationMs = Number(episode?.duration ?? 0);
      const detailKey = buildEpisodeDetailKey("missevan", dramaId, soundId);
      try {
        const result = await missevanClient.getDanmakuSummary(
          soundId,
          dramaTitle,
          episodeTitle,
          task.source,
          { signal: task.abortSignal }
        );
        if (result.cancelled || task.cancelled || task.abortSignal?.aborted) {
          return;
        }
        if (result.success) {
          const episodeUserSet = new Set(
            (Array.isArray(result.users) ? result.users : [])
              .filter((uid) => uid != null && uid !== "")
              .map((uid) => String(uid))
          );
          const drama = dramaMap.get(dramaId || dramaTitle);
          if (drama) {
            drama.danmaku += Number(result.danmaku ?? 0);
            episodeUserSet.forEach((uid) => {
              drama.userSet.add(uid);
              allUsers.add(uid);
            });
          }
          task.totalDanmaku += Number(result.danmaku ?? 0);
          let totalDanmaku = null;
          if (isMissevanLikelyDanmakuOverflow({
            durationMs,
            danmaku: result.danmaku,
          })) {
            totalDanmaku = await getMissevanOverflowTotalDanmaku(
              missevanClient,
              soundId,
              task.abortSignal
            );
            if (task.cancelled || task.abortSignal?.aborted) {
              return;
            }
          }
          episodeDetails.set(detailKey, createEpisodeDetail({
            platform: "missevan",
            dramaId,
            episodeId: soundId,
            episodeTitle,
            totalDanmaku,
            fetchedDanmaku: result.danmaku,
            uniqueUsers: episodeUserSet.size,
            fetchedAt: result.fetchedAt,
            cached: result.cached,
          }));
        } else {
          episodeDetails.set(detailKey, createEpisodeDetail({
            platform: "missevan",
            dramaId,
            episodeId: soundId,
            episodeTitle,
            status: "failed",
          }));
          task.failedCount += 1;
          if (result.accessDenied) {
            task.accessDenied = true;
            return;
          }
        }
      } catch (error) {
        if (task.cancelled || task.abortSignal?.aborted) {
          return;
        }
        episodeDetails.set(detailKey, createEpisodeDetail({
          platform: "missevan",
          dramaId,
          episodeId: soundId,
          episodeTitle,
          status: "failed",
        }));
        task.failedCount += 1;
        if (isMissevanAccessDenied(error)) {
          task.accessDenied = true;
          return;
        }
      }
      task.completedCount += 1;
      reportStatsTask(task, {
        progress: task.totalCount > 0
          ? Math.floor((task.completedCount / task.totalCount) * 100)
          : 100,
        currentAction: `统计 ID ${task.completedCount}/${task.totalCount}`,
        totalUsers: allUsers.size,
      });
    });

    if (task.cancelled) {
      return finalizeCancelledTask(task, {
        totalUsers: allUsers.size,
        result: {
          idResults: getIdResults(),
          episodeDetails: Array.from(episodeDetails.values()),
          totalDanmaku: task.totalDanmaku,
          totalUsers: allUsers.size,
          idSelectedEpisodeCount: task.totalCount,
        },
      });
    }

    return reportStatsTask(task, {
      status: "completed",
      progress: 100,
      currentAction: task.accessDenied
        ? "访问受限"
        : task.failedCount > 0
          ? `统计完成，跳过 ${task.failedCount} 个分集`
          : "统计完成",
      totalUsers: allUsers.size,
      result: {
        idResults: getIdResults(),
        episodeDetails: Array.from(episodeDetails.values()),
        totalDanmaku: task.totalDanmaku,
        totalUsers: allUsers.size,
        idSelectedEpisodeCount: task.totalCount,
      },
    });
  }

  async function executeManboIdTask(task) {
    const episodes = Array.isArray(task.episodes) ? task.episodes : [];
    const dramaMap = buildIdDramaMap(episodes);
    const allUsers = new Set();
    const episodeDetails = new Map();
    const episodeDetailOrder = episodes.map((episode) => buildEpisodeDetailKey(
      "manbo",
      episode?.drama_id,
      episode?.sound_id
    ));

    reportStatsTask(task, {
      status: "running",
      currentAction: "开始统计弹幕与去重 ID",
      progress: 0,
      totalDanmaku: 0,
      totalUsers: 0,
    });

    await runWithConcurrency(
      episodes,
      MANBO_STATS_EPISODE_CONCURRENCY,
      async (episode) => {
        if (task.cancelled) {
          return;
        }
        const setId = String(episode?.sound_id ?? "").trim();
        const dramaId = String(episode?.drama_id ?? "").trim();
        const dramaTitle = String(episode?.drama_title ?? "").trim() || "Unknown";
        const episodeTitle = String(episode?.episode_title ?? episode?.name ?? "").trim();
        const detailKey = buildEpisodeDetailKey("manbo", dramaId, setId);
        try {
          const result = await manboClient.getDanmakuSummary(
            setId,
            dramaTitle,
            episodeTitle,
            task.source,
            { signal: task.abortSignal }
          );
          if (result.cancelled || task.cancelled || task.abortSignal?.aborted) {
            return;
          }
          if (result.success) {
            const episodeUserSet = new Set(
              (Array.isArray(result.users) ? result.users : [])
                .filter((uid) => uid != null && uid !== "")
                .map((uid) => String(uid))
            );
            const drama = dramaMap.get(dramaId || dramaTitle);
            if (drama) {
              drama.danmaku += Number(result.danmaku ?? 0);
              episodeUserSet.forEach((uid) => {
                drama.userSet.add(uid);
                allUsers.add(uid);
              });
            }
            task.totalDanmaku += Number(result.danmaku ?? 0);
            const overflowAssessment = await isLikelyManboDanmakuOverflow(
              setId,
              result.danmaku
            );
            episodeDetails.set(detailKey, createEpisodeDetail({
              platform: "manbo",
              dramaId,
              episodeId: setId,
              episodeTitle,
              totalDanmaku: overflowAssessment.totalDanmaku,
              fetchedDanmaku: result.danmaku,
              uniqueUsers: episodeUserSet.size,
              fetchedAt: result.fetchedAt,
              cached: result.cached,
            }));
          } else {
            episodeDetails.set(detailKey, createEpisodeDetail({
              platform: "manbo",
              dramaId,
              episodeId: setId,
              episodeTitle,
              status: "failed",
            }));
            task.failedCount += 1;
            if (result.accessDenied) {
              task.accessDenied = true;
            }
          }
        } catch (error) {
          if (task.cancelled || task.abortSignal?.aborted) {
            return;
          }
          episodeDetails.set(detailKey, createEpisodeDetail({
            platform: "manbo",
            dramaId,
            episodeId: setId,
            episodeTitle,
            status: "failed",
          }));
          task.failedCount += 1;
          if (isAccessDeniedError(error)) {
            task.accessDenied = true;
          }
        }
        task.completedCount += 1;
        reportStatsTask(task, {
          progress: task.totalCount > 0
            ? Math.floor((task.completedCount / task.totalCount) * 100)
            : 100,
          currentAction: `统计 ID ${task.completedCount}/${task.totalCount}`,
          totalUsers: allUsers.size,
        });
      }
    );

    if (task.cancelled) {
      return finalizeCancelledTask(task, {
        totalUsers: allUsers.size,
        result: {
          idResults: Array.from(dramaMap.values()).map((drama) => ({
            dramaId: drama.dramaId,
            title: drama.title,
            selectedEpisodeCount: drama.selectedEpisodeCount,
            danmaku: drama.danmaku,
            users: drama.userSet.size,
          })),
          episodeDetails: getOrderedEpisodeDetails(episodeDetails, episodeDetailOrder),
          totalDanmaku: task.totalDanmaku,
          totalUsers: allUsers.size,
          idSelectedEpisodeCount: task.totalCount,
        },
      });
    }

    return reportStatsTask(task, {
      status: "completed",
      progress: 100,
      currentAction: task.accessDenied
        ? "访问受限"
        : task.failedCount > 0
          ? `统计完成，跳过 ${task.failedCount} 个分集`
          : "统计完成",
      totalUsers: allUsers.size,
      result: {
        idResults: Array.from(dramaMap.values()).map((drama) => ({
          dramaId: drama.dramaId,
          title: drama.title,
          selectedEpisodeCount: drama.selectedEpisodeCount,
          danmaku: drama.danmaku,
          users: drama.userSet.size,
        })),
        episodeDetails: getOrderedEpisodeDetails(episodeDetails, episodeDetailOrder),
        totalDanmaku: task.totalDanmaku,
        totalUsers: allUsers.size,
        idSelectedEpisodeCount: task.totalCount,
      },
    });
  }

  async function executeMissevanPlayCountTask(task) {
    const episodes = Array.isArray(task.episodes) ? task.episodes : [];
    const historicalDramaIds = getHistoricalEpisodeDramaIds(episodes);
    reportStatsTask(task, {
      status: "running",
      currentAction: "开始统计播放量",
      progress: 0,
    });

    await refreshMissevanCooldownState();
    if (task.cancelled || task.abortSignal?.aborted) return finalizeCancelledTask(task);
    const accessBlocked = shouldBlockMissevanAccessForCooldown();
    const historicalRecords = historicalDramaIds.size && !accessBlocked
      ? await loadMissevanHistoricalPlayCountRecords(task.abortSignal)
      : undefined;
    const workPlan = buildMissevanPlayCountWorkPlan({
      selectedEpisodes: episodes,
      playCountDramas: task.playCountDramas,
      historicalRecords,
    });
    if (accessBlocked) {
      task.accessDenied = true;
      return reportStatsTask(task, {
        status: "completed",
        progress: 100,
        currentAction: "访问受限",
        result: {
          playCountResults: workPlan.dramas.map((drama) => ({
            dramaId: drama.dramaId,
            title: drama.title,
            selectedEpisodeCount: drama.selectedEpisodeCount,
            totalEpisodeCount: drama.totalEpisodeCount,
            requestEpisodeCount: drama.requestEpisodeCount,
            calculationMode: drama.calculationMode,
            playCountTotal: drama.playCountTotal,
            playCountFailed: true,
            ...(historicalDramaIds.has(drama.dramaId) ? { historicalEpisodes: true } : {}),
          })),
          playCountSelectedEpisodeCount: task.totalCount,
          playCountTotal: 0,
          playCountFailed: true,
        },
      });
    }

    const requestTotal = Math.max(1, Number(workPlan.totalRequestCount ?? 0) || 0);
    const processedDramas = new Set();
    for (const drama of workPlan.dramas) {
      if (task.cancelled || task.accessDenied) {
        break;
      }
      let requestedPlayCountTotal = 0;

      for (const episode of drama.requestEpisodes) {
        if (task.cancelled || task.accessDenied) {
          break;
        }
        const soundId = Number(episode?.sound_id ?? 0);
        try {
          let summary;
          if (drama.calculationMode === "historical_drama_total") {
            const info = await missevanClient.getDramaInfo(drama.dramaId, soundId, {
              signal: task.abortSignal,
              allowPlaybackFallback: true,
              soundMetricsOnly: true,
            });
            const viewCount = info?.drama?.view_count;
            summary = { view_count: viewCount, playCountFailed: viewCount == null };
          } else {
            summary = await missevanClient.getSoundSummary(soundId, {
              signal: task.abortSignal,
              ...(historicalDramaIds.has(drama.dramaId) ? { requirePlayCount: true } : {}),
            });
          }
          writeWatchCountUsageLog({
            episode,
            summary,
            calculationMode: drama.calculationMode,
            success: Boolean(summary && !summary.playCountFailed),
          });
          if (!summary || summary.playCountFailed) {
            drama.playCountFailed = true;
            if (summary?.accessDenied) {
              task.accessDenied = true;
              break;
            }
          } else {
            requestedPlayCountTotal += Number(summary.view_count ?? 0);
          }
        } catch (error) {
          drama.playCountFailed = true;
          writeWatchCountUsageLog({
            episode,
            calculationMode: drama.calculationMode,
            success: false,
            error,
          });
          if (isMissevanAccessDenied(error)) {
            task.accessDenied = true;
            break;
          }
          task.failedCount += 1;
        }
        task.completedCount += 1;
        reportStatsTask(task, {
          progress: Math.floor((task.completedCount / requestTotal) * 100),
          currentAction: `统计播放量 ${task.completedCount}/${requestTotal}`,
        });
      }

      Object.assign(
        drama,
        resolveMissevanPlayCountDramaTotal(drama, requestedPlayCountTotal, drama.playCountFailed)
      );
      processedDramas.add(drama);
    }

    if (task.cancelled) {
      return finalizeCancelledTask(task);
    }

    const playCountResults = workPlan.dramas.map((drama) => ({
      dramaId: drama.dramaId,
      title: drama.title,
      selectedEpisodeCount: drama.selectedEpisodeCount,
      totalEpisodeCount: drama.totalEpisodeCount,
      requestEpisodeCount: drama.requestEpisodeCount,
      calculationMode: drama.calculationMode,
      playCountTotal: drama.playCountTotal,
      playCountFailed: drama.playCountFailed ||
        (task.accessDenied && historicalDramaIds.has(drama.dramaId) && !processedDramas.has(drama)),
      ...(historicalDramaIds.has(drama.dramaId) ? { historicalEpisodes: true } : {}),
    }));
    const playCountTotal = playCountResults.reduce((sum, episode) => {
      return episode.playCountFailed ? sum : sum + Number(episode.playCountTotal ?? 0);
    }, 0);
    const playCountFailed = playCountResults.some((item) => item.playCountFailed);

    return reportStatsTask(task, {
      status: "completed",
      progress: 100,
      currentAction: task.accessDenied
        ? "访问受限"
        : "播放量统计完成",
      result: {
        playCountResults,
        playCountSelectedEpisodeCount: task.totalCount,
        playCountTotal,
        playCountFailed,
      },
    });
  }

  async function executeManboPlayCountTask(task) {
    const episodes = Array.isArray(task.episodes) ? task.episodes : [];
    const dramaMap = buildPlayCountDramaMap(episodes);

    reportStatsTask(task, {
      status: "running",
      currentAction: "开始统计播放量",
      progress: 0,
    });

    for (const episode of episodes) {
      if (task.cancelled) {
        break;
      }
      const setId = String(episode?.sound_id ?? "").trim();
      const dramaTitle = String(episode?.drama_title ?? "").trim() || "Unknown";
      try {
        const summary = await fetchManboSetSummary(setId);
        const drama = dramaMap.get(dramaTitle);
        if (drama) {
          if (!summary || summary.playCountFailed) {
            drama.playCountFailed = true;
          } else {
            drama.playCountTotal += Number(summary.view_count ?? 0);
          }
        }
      } catch (error) {
        const drama = dramaMap.get(dramaTitle);
        if (drama) {
          drama.playCountFailed = true;
        }
        task.failedCount += 1;
      }
      task.completedCount += 1;
      reportStatsTask(task, {
        progress: task.totalCount > 0
          ? Math.floor((task.completedCount / task.totalCount) * 100)
          : 100,
        currentAction: `统计播放量 ${task.completedCount}/${task.totalCount}`,
      });
    }

    if (task.cancelled) {
      return finalizeCancelledTask(task);
    }

    const playCountResults = Array.from(dramaMap.values()).map((drama) => ({
      title: drama.title,
      selectedEpisodeCount: drama.selectedEpisodeCount,
      playCountTotal: drama.playCountTotal,
      playCountFailed: drama.playCountFailed,
    }));
    const playCountTotal = playCountResults.reduce((sum, episode) => {
      return episode.playCountFailed ? sum : sum + Number(episode.playCountTotal ?? 0);
    }, 0);
    const playCountFailed = playCountResults.some((item) => item.playCountFailed);

    return reportStatsTask(task, {
      status: "completed",
      progress: 100,
      currentAction: task.failedCount > 0
        ? `统计完成，跳过 ${task.failedCount} 个分集`
        : "播放量统计完成",
      result: {
        playCountResults,
        playCountSelectedEpisodeCount: task.totalCount,
        playCountTotal,
        playCountFailed,
      },
    });
  }

  async function executeMissevanRevenueTask(task) {
    const dramaIds = Array.isArray(task.dramaIds) ? task.dramaIds : [];
    const historicalRevenueDramaIds = new Set(task.historicalRevenueDramaIds ?? []);
    const results = [];
    const episodeDetails = new Map();
    initializeRevenueProgress(task, dramaIds);

    reportStatsTask(task, {
      status: "running",
      currentAction: "开始收益统计",
      progress: 0,
    });

    await refreshMissevanCooldownState();
    if (shouldBlockMissevanAccessForCooldown()) {
      task.accessDenied = true;
      return reportStatsTask(task, {
        status: "completed",
        progress: 100,
        currentAction: "访问受限",
        result: {
          revenueResults: results,
          revenueSummary: createRevenueSummary(results),
          episodeDetails: [],
        },
      });
    }

    for (const dramaIdValue of dramaIds) {
      if (task.cancelled || task.accessDenied) {
        break;
      }
      const dramaId = Number(dramaIdValue);
      let title = `Drama ${dramaId}`;
      let dramaUnit = null;
      try {
        const dramaInfo = await missevanClient.getDramaInfo(dramaId, null, {
          signal: task.abortSignal,
          allowHistoricalRevenue: true,
          ...(historicalRevenueDramaIds.has(dramaId) ? { useHistoricalRevenue: true } : {}),
        });
        if (!dramaInfo?.drama) throw new Error("剧集详情暂不可用");
        title = dramaInfo?.drama?.name || title;
        const rewardOnlyFallback = dramaInfo.reward_only_fallback === true;
        const historicalRevenue = dramaInfo.historical_revenue === true;
        const viewCount = historicalRevenue ? null : Number(dramaInfo?.drama?.view_count ?? 0);
        const price = Number(dramaInfo?.drama?.price ?? 0);
        const memberPrice = Number(dramaInfo?.drama?.member_price ?? 0);
        const rewardMeta = await missevanClient
          .getRewardDetailMeta(dramaId, { signal: task.abortSignal })
          .catch(() => null);
        const rewardNum = normalizeOptionalFiniteNumber(rewardMeta?.reward_num);
        const isMember = Boolean(dramaInfo?.drama?.is_member) || Number(dramaInfo?.drama?.vip ?? 0) === 1;
        const payType = rewardOnlyFallback
          ? 0
          : normalizeMissevanPayType(dramaInfo?.drama?.pay_type ?? dramaInfo?.drama?.payType);
        const revenueInfo = resolveMissevanRevenueType({
          payTypeRaw: payType,
          vip: dramaInfo?.drama?.vip,
          isMember,
        });
        const paidEpisodes = rewardOnlyFallback ? [] : getRevenueEpisodesForDrama("missevan", dramaInfo, { revenueType: revenueInfo.revenueType });
        dramaUnit = createRevenueDramaUnit(task, title, paidEpisodes.length, 2);
        task.progressTotalUnits += Math.max(0, dramaUnit.totalUnits - 1);
        advanceRevenueProgress(task, 1, `正在统计收益：${title} / 详情`);

        const userSet = new Set();
        let episodePaidUserCountTotal = 0;
        let failed = false;
        let accessDenied = false;
        let rewardCoinTotal = 0;

        for (let episodeIndex = 0; episodeIndex < paidEpisodes.length; episodeIndex += 1) {
          const episode = paidEpisodes[episodeIndex];
          if (task.cancelled) {
            break;
          }
          const episodeTitle = String(episode?.name ?? "").trim();
          const detailKey = buildEpisodeDetailKey("missevan", dramaId, episode.sound_id);
          let danmakuResult;
          try {
            danmakuResult = await missevanClient.getDanmakuSummary(
              episode.sound_id,
              title,
              episodeTitle,
              task.source,
              { signal: task.abortSignal }
            );
          } catch (error) {
            if (!task.cancelled && !task.abortSignal?.aborted) {
              episodeDetails.set(detailKey, createEpisodeDetail({
                platform: "missevan",
                dramaId,
                episodeId: episode.sound_id,
                episodeTitle,
                status: "failed",
              }));
            }
            throw error;
          }
          if (danmakuResult.cancelled || task.cancelled || task.abortSignal?.aborted) {
            break;
          }
          if (!danmakuResult.success) {
            episodeDetails.set(detailKey, createEpisodeDetail({
              platform: "missevan",
              dramaId,
              episodeId: episode.sound_id,
              episodeTitle,
              status: "failed",
            }));
            failed = true;
            accessDenied = accessDenied || Boolean(danmakuResult.accessDenied);
            advanceRevenueProgress(
              task,
              1,
              `正在统计收益：${title} / 分集 ${episodeIndex + 1}/${paidEpisodes.length}`
            );
            if (accessDenied) {
              task.accessDenied = true;
            }
            break;
          }
          const episodeUserSet = new Set();
          (Array.isArray(danmakuResult.users) ? danmakuResult.users : []).forEach((uid) => {
            if (uid != null && uid !== "") {
              const normalizedUid = String(uid);
              userSet.add(normalizedUid);
              episodeUserSet.add(normalizedUid);
            }
          });
          episodePaidUserCountTotal += episodeUserSet.size;
          let totalDanmaku = null;
          if (isMissevanLikelyDanmakuOverflow({
            durationMs: Number(episode?.duration ?? 0),
            danmaku: danmakuResult.danmaku,
          })) {
            totalDanmaku = await getMissevanOverflowTotalDanmaku(
              missevanClient,
              episode.sound_id,
              task.abortSignal
            );
            if (task.cancelled || task.abortSignal?.aborted) {
              break;
            }
          }
          episodeDetails.set(detailKey, createEpisodeDetail({
            platform: "missevan",
            dramaId,
            episodeId: episode.sound_id,
            episodeTitle,
            totalDanmaku,
            fetchedDanmaku: danmakuResult.danmaku,
            uniqueUsers: episodeUserSet.size,
            fetchedAt: danmakuResult.fetchedAt,
            cached: danmakuResult.cached,
          }));
          advanceRevenueProgress(
            task,
            1,
            `正在统计收益：${title} / 分集 ${episodeIndex + 1}/${paidEpisodes.length}`
          );
        }

        if (task.cancelled) {
          break;
        }

        if (!failed && !task.cancelled) {
          reportStatsTask(task, {
            currentAction: `正在统计收益：${title} / 打赏汇总`,
          });
          const rewardSummary = await missevanClient.getRewardSummary(dramaId, {
            signal: task.abortSignal,
          });
          if (!rewardSummary?.success) {
            failed = true;
            accessDenied = accessDenied || Boolean(rewardSummary?.accessDenied);
            if (accessDenied) {
              task.accessDenied = true;
            }
          } else {
            rewardCoinTotal = Number(rewardSummary.rewardCoinTotal ?? 0);
          }
        }
        if (task.cancelled) {
          break;
        }
        advanceRevenueProgress(task, 1, `正在统计收益：${title} / 打赏汇总`);

        const revenueMetrics = computeMissevanRevenueMetrics({
          payTypeRaw: payType,
          vip: dramaInfo?.drama?.vip,
          isMember,
          price,
          rewardCoinTotal,
          seasonPaidUserCount: userSet.size,
          episodePaidUserCountTotal,
          paidEpisodeCount: paidEpisodes.length,
        });
        const summaryPriceMultiplier = revenueMetrics.revenueType === "episode"
          ? revenueMetrics.paidEpisodeCount
          : 1;
        const subtitle = rewardOnlyFallback
          ? `${title} / 历史价格或付费分集缺失，仅计算打赏`
          : revenueMetrics.revenueType === "reward_only"
            ? `${title} / ${historicalRevenue ? "历史记录为 VIP 剧，" : ""}仅计算打赏`
            : revenueMetrics.revenueType === "episode"
              ? `${title} / 单集付费 ${price} 钻石`
              : isMember
                ? `${title} / ${price}（会员${memberPrice}）钻石`
                : `${title} / ${price} 钻石`;

        results.push({
          dramaId,
          platform: "missevan",
          title,
          subtitle: historicalRevenue && paidEpisodes.length ? `${subtitle}（历史价格）` : subtitle,
          ...(historicalRevenue ? { historicalRevenue: true } : {}),
          ...(historicalRevenue && paidEpisodes.length ? { historicalEpisodes: true } : {}),
          viewCount,
          price,
          memberPrice,
          titlePrice: price > 0 ? price * summaryPriceMultiplier : null,
          titleMemberPrice: memberPrice > 0 ? memberPrice * summaryPriceMultiplier : null,
          includeInSummaryPrice: price > 0 && revenueMetrics.revenueType !== "reward_only",
          currencyUnit: "钻石",
          summaryRevenueMode: revenueMetrics.summaryRevenueMode,
          payType: rewardOnlyFallback ? null : revenueMetrics.payType,
          revenueType: revenueMetrics.revenueType,
          paidUserIds: Array.from(userSet),
          paidUserCount: revenueMetrics.paidUserCount,
          episodePaidUserCountTotal: revenueMetrics.episodePaidUserCountTotal,
          seasonPaidUserCount: revenueMetrics.seasonPaidUserCount,
          paidEpisodeCount: revenueMetrics.paidEpisodeCount,
          rewardCoinTotal,
          rewardNum,
          vipOnlyReward: revenueMetrics.vipOnlyReward,
          estimatedRevenueYuan: revenueMetrics.estimatedRevenueYuan,
          minRevenueYuan: revenueMetrics.minRevenueYuan,
          maxRevenueYuan: revenueMetrics.maxRevenueYuan,
          failed,
          accessDenied,
        });
        task.accessDenied = task.accessDenied || accessDenied;
        if (failed) {
          task.failedCount += 1;
        }
        completeRevenueDramaUnits(task, dramaUnit, `正在统计收益：${title} / 已完成`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const accessDenied =
          isMissevanAccessDenied(error);
        task.accessDenied = task.accessDenied || accessDenied;
        task.failedCount += 1;
        results.push({
          dramaId,
          platform: "missevan",
          title,
          subtitle: `${title} / 统计失败`,
          viewCount: 0,
          price: 0,
          memberPrice: 0,
          titlePrice: null,
          titleMemberPrice: null,
          includeInSummaryPrice: false,
          currencyUnit: "钻石",
          summaryRevenueMode: "single",
          payType: null,
          revenueType: "legacy",
          paidUserIds: [],
          paidUserCount: 0,
          episodePaidUserCountTotal: 0,
          seasonPaidUserCount: 0,
          paidEpisodeCount: 0,
          rewardCoinTotal: 0,
          rewardNum: null,
          vipOnlyReward: false,
          estimatedRevenueYuan: 0,
          minRevenueYuan: null,
          maxRevenueYuan: null,
          failed: true,
          accessDenied,
        });
        if (dramaUnit) {
          completeRevenueDramaUnits(task, dramaUnit, `正在统计收益：${title} / 统计失败`);
        } else {
          advanceRevenueProgress(task, 1, `正在统计收益：${title} / 统计失败`);
        }
      }

      task.completedCount += 1;
      if (task.accessDenied) {
        break;
      }
    }

    if (task.cancelled) {
      const revenueSummary = createRevenueSummary(results);
      return finalizeCancelledTask(task, {
        result: {
          revenueResults: compactRevenueResults(results),
          revenueSummary,
          episodeDetails: Array.from(episodeDetails.values()),
        },
      });
    }

    const revenueSummary = createRevenueSummary(results);
    return reportStatsTask(task, {
      status: "completed",
      progress: 100,
      currentAction: results.some((item) => item.failed)
        ? "收益预估完成，部分失败"
        : "收益预估完成",
      result: {
        revenueResults: compactRevenueResults(results),
        revenueSummary,
        episodeDetails: Array.from(episodeDetails.values()),
      },
    });
  }

  async function executeManboRevenueTask(task) {
    const dramaIds = Array.isArray(task.dramaIds) ? task.dramaIds : [];
    const results = [];
    const episodeDetails = new Map();
    const episodeDetailOrder = [];
    initializeRevenueProgress(task, dramaIds);

    reportStatsTask(task, {
      status: "running",
      currentAction: "开始收益统计",
      progress: 0,
    });

    for (const dramaIdValue of dramaIds) {
      if (task.cancelled) {
        break;
      }
      const dramaId = String(dramaIdValue);
      let title = `Drama ${dramaId}`;
      let dramaUnit = null;
      try {
        const dramaInfo = await manboClient.getDramaDetail(dramaId, {
          signal: task.abortSignal,
        });
        title = dramaInfo?.drama?.name || title;
        const viewCount = Number(dramaInfo?.drama?.view_count ?? 0);
        const diamondValue = Number(dramaInfo?.drama?.diamond_value ?? 0);
        const revenueType = getManboRevenueType(dramaInfo);
        const revenueEpisodes = getManboRevenueEpisodes(dramaInfo, revenueType);
        revenueEpisodes.forEach((episode) => {
          episodeDetailOrder.push(
            buildEpisodeDetailKey("manbo", dramaId, episode?.sound_id)
          );
        });
        const titlePricing = ["season", "episode"].includes(revenueType)
          ? resolveManboSeasonPricing(dramaInfo)
          : null;
        const seasonPricing = revenueType === "season" ? titlePricing : null;
        const payCount = getManboPayCount(dramaInfo);
        const subtitle = getManboRevenueSubtitle(title, dramaInfo, revenueType, revenueEpisodes);
        dramaUnit = createRevenueDramaUnit(task, title, revenueEpisodes.length, 1);
        task.progressTotalUnits += Math.max(0, dramaUnit.totalUnits - 1);
        advanceRevenueProgress(task, 1, `正在统计收益：${title} / 详情`);

        if (revenueType === "unknown") {
          results.push({
            dramaId,
            platform: "manbo",
            revenueType,
            title,
            subtitle,
            viewCount,
            diamondValue,
            titlePrice: null,
            titleMemberPrice: null,
            includeInSummaryPrice: false,
            currencyUnit: "红豆",
            summaryRevenueMode: "single",
            payCount,
            paidCountSource: "danmaku_ids",
            paidUserIds: [],
            paidUserCount: 0,
            estimatedRevenueYuan: 0,
            failed: true,
            accessDenied: false,
          });
          completeRevenueDramaUnits(task, dramaUnit, `正在统计收益：${title} / 已完成`);
        } else if (shouldUseManboOfficialPayCount(dramaInfo, revenueType)) {
          const normalizedPayCount = Number(payCount ?? 0);
          const estimatedRevenueYuan = (
            normalizedPayCount * Number(seasonPricing?.titleMemberPrice ?? 0) + diamondValue
          ) / 100;
          const maxRevenueYuan = seasonPricing?.hasDiscountRange
            ? (normalizedPayCount * Number(seasonPricing?.titlePrice ?? 0) + diamondValue) / 100
            : null;

          results.push({
            dramaId,
            platform: "manbo",
            revenueType,
            title,
            subtitle,
            viewCount,
            diamondValue,
            titlePrice: seasonPricing?.includeInSummaryPrice ? seasonPricing.titlePrice : null,
            titleMemberPrice: seasonPricing?.includeInSummaryPrice ? seasonPricing.titleMemberPrice : null,
            includeInSummaryPrice: Boolean(seasonPricing?.includeInSummaryPrice),
            currencyUnit: "红豆",
            summaryRevenueMode: seasonPricing?.hasDiscountRange ? "range" : "single",
            payCount: normalizedPayCount,
            paidCountSource: "pay_count",
            paidUserIds: [],
            paidUserCount: normalizedPayCount,
            estimatedRevenueYuan,
            minRevenueYuan: seasonPricing?.hasDiscountRange ? estimatedRevenueYuan : null,
            maxRevenueYuan,
            failed: false,
            accessDenied: false,
          });
          completeRevenueDramaUnits(task, dramaUnit, `正在统计收益：${title} / 已完成`);
        } else {
          const paidUserSet = new Set();
          const knownEpisodePrices = revenueEpisodes
            .map((episode) => Math.max(0, Number(episode?.price ?? 0) || 0))
            .filter((price) => price > 0);
          let paidEpisodeCount = 0;
          let episodePaidUserCountTotal = 0;
          let failed = false;
          let accessDenied = false;
          for (let episodeIndex = 0; episodeIndex < revenueEpisodes.length; episodeIndex += 1) {
            const episode = revenueEpisodes[episodeIndex];
            if (task.cancelled) {
              break;
            }
            const episodeTitle = String(episode?.name ?? "").trim();
            const detailKey = buildEpisodeDetailKey("manbo", dramaId, episode.sound_id);
            let danmakuResult;
            try {
              danmakuResult = await manboClient.getDanmakuSummary(
                episode.sound_id,
                title,
                episodeTitle,
                task.source,
                { signal: task.abortSignal }
              );
            } catch (error) {
              if (!task.cancelled && !task.abortSignal?.aborted) {
                episodeDetails.set(detailKey, createEpisodeDetail({
                  platform: "manbo",
                  dramaId,
                  episodeId: episode.sound_id,
                  episodeTitle,
                  status: "failed",
                }));
              }
              throw error;
            }
            if (danmakuResult.cancelled || task.cancelled || task.abortSignal?.aborted) {
              break;
            }
            if (!danmakuResult.success) {
              episodeDetails.set(detailKey, createEpisodeDetail({
                platform: "manbo",
                dramaId,
                episodeId: episode.sound_id,
                episodeTitle,
                status: "failed",
              }));
              failed = true;
              accessDenied = accessDenied || Boolean(danmakuResult.accessDenied);
              advanceRevenueProgress(
                task,
                1,
                `正在统计收益：${title} / 分集 ${episodeIndex + 1}/${revenueEpisodes.length}`
              );
              break;
            }
            const users = Array.isArray(danmakuResult.users) ? danmakuResult.users : [];
            const episodeUserSet = new Set();
            users.forEach((uid) => {
              if (uid != null && uid !== "") {
                const normalizedUid = String(uid);
                paidUserSet.add(normalizedUid);
                episodeUserSet.add(normalizedUid);
              }
            });
            paidEpisodeCount += 1;
            episodePaidUserCountTotal += episodeUserSet.size;
            const overflowAssessment = await isLikelyManboDanmakuOverflow(
              episode.sound_id,
              danmakuResult.danmaku
            );
            episodeDetails.set(detailKey, createEpisodeDetail({
              platform: "manbo",
              dramaId,
              episodeId: episode.sound_id,
              episodeTitle,
              totalDanmaku: overflowAssessment.totalDanmaku,
              fetchedDanmaku: danmakuResult.danmaku,
              uniqueUsers: episodeUserSet.size,
              fetchedAt: danmakuResult.fetchedAt,
              cached: danmakuResult.cached,
            }));
            advanceRevenueProgress(
              task,
              1,
            `正在统计收益：${title} / 分集 ${episodeIndex + 1}/${revenueEpisodes.length}`
            );
          }

          if (task.cancelled) {
            break;
          }

          if (failed) {
            task.failedCount += 1;
          }
          task.accessDenied = task.accessDenied || accessDenied;
          const paidUserIds = Array.from(paidUserSet);
          const paidUserCount = paidUserIds.length;

          if (revenueType === "member") {
            results.push({
              dramaId,
              platform: "manbo",
              revenueType,
              title,
              subtitle,
              viewCount,
              diamondValue,
              titlePrice: null,
              titleMemberPrice: null,
              includeInSummaryPrice: false,
              currencyUnit: "红豆",
              summaryRevenueMode: "member_reward",
              payCount,
              paidCountSource: "danmaku_ids",
              paidUserIds,
              paidUserCount,
              estimatedRevenueYuan: diamondValue / 100,
              failed,
              accessDenied,
            });
          } else if (revenueType === "season") {
            const estimatedRevenueYuan = (
              paidUserCount * Number(seasonPricing?.titleMemberPrice ?? 0) + diamondValue
            ) / 100;
            const maxRevenueYuan = seasonPricing?.hasDiscountRange
              ? (paidUserCount * Number(seasonPricing?.titlePrice ?? 0) + diamondValue) / 100
              : null;
            results.push({
              dramaId,
              platform: "manbo",
              revenueType,
              title,
              subtitle,
              viewCount,
              diamondValue,
              titlePrice: seasonPricing?.includeInSummaryPrice ? seasonPricing.titlePrice : null,
              titleMemberPrice: seasonPricing?.includeInSummaryPrice ? seasonPricing.titleMemberPrice : null,
              includeInSummaryPrice: Boolean(seasonPricing?.includeInSummaryPrice),
              currencyUnit: "红豆",
              summaryRevenueMode: seasonPricing?.hasDiscountRange ? "range" : "single",
              payCount,
              paidCountSource: "danmaku_ids",
              paidUserIds,
              paidUserCount,
              minRevenueYuan: seasonPricing?.hasDiscountRange ? estimatedRevenueYuan : null,
              maxRevenueYuan,
              estimatedRevenueYuan,
              failed,
              accessDenied,
            });
          } else {
            const normalizedPayCount = Math.max(0, Number(payCount ?? 0) || 0);
            const explicitTitlePrice = Math.max(
              0,
              Number(titlePricing?.titlePrice ?? 0) || 0
            );
            const episodePriceTotal = knownEpisodePrices.reduce(
              (sum, price) => sum + price,
              0
            );
            const titlePrice = explicitTitlePrice > 0
              ? explicitTitlePrice
              : episodePriceTotal;
            const memberPriceCandidate = Math.max(
              0,
              Number(dramaInfo?.drama?.member_price ?? 0) || 0
            );
            const normalizedDiamondValue = Math.max(0, Number(diamondValue) || 0);
            const minimumEpisodePrice = knownEpisodePrices.length > 0
              ? Math.min(...knownEpisodePrices)
              : 0;
            const hasPaidEpisodes = paidEpisodeCount > 0;
            const hasMemberDiscount =
              memberPriceCandidate > 0
              && titlePrice > 0
              && memberPriceCandidate < titlePrice;
            const minRevenueYuan = hasPaidEpisodes
              ? (
                  Math.max(
                    normalizedPayCount * minimumEpisodePrice,
                    episodePaidUserCountTotal * minimumEpisodePrice
                  ) + normalizedDiamondValue
                ) / 100
              : (
                  normalizedPayCount * (hasMemberDiscount ? memberPriceCandidate : titlePrice)
                  + normalizedDiamondValue
                ) / 100;
            const maxRevenueYuan = hasPaidEpisodes
              ? (
                  Math.max(
                    normalizedPayCount * titlePrice,
                    paidUserCount * titlePrice
                  ) + normalizedDiamondValue
                ) / 100
              : hasMemberDiscount
                ? (normalizedPayCount * titlePrice + normalizedDiamondValue) / 100
                : null;
            const hasRevenueRange = hasPaidEpisodes || hasMemberDiscount;
            results.push({
              dramaId,
              platform: "manbo",
              revenueType,
              title,
              subtitle,
              viewCount,
              diamondValue,
              titlePrice: titlePrice > 0 ? titlePrice : null,
              titleMemberPrice: hasMemberDiscount ? memberPriceCandidate : null,
              includeInSummaryPrice: titlePrice > 0,
              currencyUnit: "红豆",
              summaryRevenueMode: hasRevenueRange ? "range" : "single",
              payCount: normalizedPayCount,
              paidCountSource: "pay_count_and_danmaku_ids",
              paidEpisodeCount,
              minimumEpisodePrice,
              paidUserIds,
              paidUserCount,
              episodePaidUserCountTotal,
              seasonPaidUserCount: paidUserCount,
              estimatedRevenueYuan: minRevenueYuan,
              minRevenueYuan: hasRevenueRange ? minRevenueYuan : null,
              maxRevenueYuan,
              failed,
              accessDenied,
            });
          }
          completeRevenueDramaUnits(task, dramaUnit, `正在统计收益：${title} / 已完成`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const accessDenied =
          isAccessDeniedError(error) ||
          String(message).startsWith("ACCESS_DENIED_COOLDOWN:");
        task.accessDenied = task.accessDenied || accessDenied;
        task.failedCount += 1;
        results.push({
          dramaId,
          platform: "manbo",
          title,
          subtitle: `${title} / 统计失败`,
          viewCount: 0,
          diamondValue: 0,
          titlePrice: null,
          titleMemberPrice: null,
          includeInSummaryPrice: false,
          currencyUnit: "红豆",
          summaryRevenueMode: "single",
          payCount: null,
          paidCountSource: "danmaku_ids",
          paidUserIds: [],
          paidUserCount: 0,
          estimatedRevenueYuan: 0,
          failed: true,
          accessDenied,
        });
        if (dramaUnit) {
          completeRevenueDramaUnits(task, dramaUnit, `正在统计收益：${title} / 统计失败`);
        } else {
          advanceRevenueProgress(task, 1, `正在统计收益：${title} / 统计失败`);
        }
      }

      task.completedCount += 1;
    }

    if (task.cancelled) {
      const revenueSummary = createRevenueSummary(results);
      return finalizeCancelledTask(task, {
        result: {
          revenueResults: compactRevenueResults(results),
          revenueSummary,
          episodeDetails: getOrderedEpisodeDetails(episodeDetails, episodeDetailOrder),
        },
      });
    }

    const revenueSummary = createRevenueSummary(results);
    return reportStatsTask(task, {
      status: "completed",
      progress: 100,
      currentAction: results.some((item) => item.failed)
        ? "收益预估完成，部分失败"
        : "收益预估完成",
      result: {
        revenueResults: compactRevenueResults(results),
        revenueSummary,
        episodeDetails: getOrderedEpisodeDetails(episodeDetails, episodeDetailOrder),
      },
    });
  }

  async function executeStatsTask(task, { report }) {
    statsTaskReporters.set(task, report);
    try {
      if (task.taskType === "id") {
        if (task.platform === "manbo") {
          return await executeManboIdTask(task);
        }
        return await executeMissevanIdTask(task);
      }

      if (task.taskType === "play_count") {
        if (task.platform === "manbo") {
          return await executeManboPlayCountTask(task);
        }
        return await executeMissevanPlayCountTask(task);
      }

      if (task.taskType === "revenue") {
        if (task.platform === "manbo") {
          return await executeManboRevenueTask(task);
        }
        return await executeMissevanRevenueTask(task);
      }

      throw new Error(`Unsupported task type: ${task.taskType}`);
    } finally {
      statsTaskReporters.delete(task);
    }
  }

  return executeStatsTask;
}
