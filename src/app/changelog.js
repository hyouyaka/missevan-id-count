import { normalizeVersion } from "../../shared/versionUtils.js";

export const CHANGELOG_SEEN_VERSION_STORAGE_KEY = "missevan-changelog-seen-version";

export const CHANGELOG_ENTRIES = [
  {
    version: "1.9.1",
    revision: 2,
    changes: [
      {
        text: "针对最近因技术原因情况特殊的剧集，相应数据的情况如下：",
        details: [
          "实时获取：总播放量，追剧人数，单集弹幕详情，打赏榜总和",
          "历史记录：分集列表，分集标题，付费分集列表，付费类型，价格",
          "暂不可用：分集播放量，打赏人数",
        ],
      },
    ],
  },
  {
    version: "1.9.0",
    changes: [
      "独立CV榜分类，新增播放量和勤劳榜的双平台汇总榜单，新增搭档榜",
      "统一播放量显示格式，修正付费ID为0时的显示",
    ],
  },
  {
    version: "1.8.8",
    changes: [
      "CV榜新增「勤劳榜」，分平台按作品总数排序（多季算作一部作品）",
      "CV主页新增播放量排名的标签",
      "优化更新中页面的数值显示",
    ],
  },
  {
    version: "1.8.7",
    changes: [
      "增加“付费系数”功能，即付费人数与付费ID数的比值，收益计算时可自行调整，默认为1。具体计算规则请参考说明与反馈页面",
      "说明与反馈页面中增加管理员日志，主要记录一下数据库的变动",
      "修复了在某些情况下刷新付费ID时会出现漏掉最新集数的问题",
    ],
  },
  {
    version: "1.8.6",
    changes: [
      "更新了CV榜单和CV主页作品的统计与显示形式，自动合并多季作品",
      "更新了剧集标题的跳转形式，点击剧集标题可直接查看最新数据，并按需进入统计页面",
      "稍微优化了一下搜索，添加了一点常见别名",
      "优化了启用备用服务时的稳定性",
    ],
  },
  {
    version: "1.8.5",
    changes: [
      "新增作品与 CV 搜索联想，支持作品名和拼音匹配，点击可直接打开对应内容",
      "优化弹幕统计缓存，提升热门剧集的统计速度",
      "精简桌面版（Windows），仅保留猫耳／漫播搜索、导入和统计功能，移除收藏、历史、CV、榜单等功能",
    ],
  },
  {
    version: "1.8.4",
    changes: [
      "更新中页面统一显示 7 日增量，支持按播放量、追剧或付费/收听、付费 ID 切换排序",
      "更新中及各类榜单新增 PNG 分享图片，支持预览和保存；普通榜单截取前 30 名，巅峰榜保留前 50 名",
      "优化和修正趋势和对比页面的数据显示",
    ],
  },
  {
    version: "1.8.3",
    changes: [
      "修复漫播弹幕统计失效的问题。",
      "优化CV主页设计。",
      "为查询历史添加刷新操作，可直接重复上次统计内容（旧历史因未保留任务数据无法刷新，版本更新后进行的操作可以刷新）。",
      "在首页添加查询历史的显示。",
    ],
  },
  {
    version: "1.8.2",
    changes: [
      "新增猫耳、漫播飙升榜，支持查看7日和4周播放量增量，并在首页提供7日榜速览。",
    ],
  },
  {
    version: "1.8.1",
    changes: [
      "付费ID统计结果添加显示分集明细，弹幕溢出的分集会额外显示总弹幕数。",
    ],
  },
  {
    version: "1.8.0",
    changes: [
      "优化重构了界面UI，为首页，更新和榜单界面添加更多功能。",
      "建议反馈添加了小红书的联系方式",
    ],
  },
  {
    version: "1.7.9",
    changes: ["优化搜索逻辑，“广播剧”“有声剧”可被识别为剧集类型，仅显示相应类型的搜索结果。"],
  },
  {
    version: "1.7.8",
    changes: ["优化了收藏界面和功能"],
  },
  {
    version: "1.7.7",
    changes: [
      "新增CV主页，支持筛选、查看目前数据库里上架中的所有主役作品。",
      "对比界面的折线图中的数据点点击可查看具体数值",
      "修正漫播导入时的偶发问题",
    ],
  },
  {
    version: "1.7.6",
    changes: [
      "添加弹幕溢出集数的明细展示",
      "更新漫播单集付费剧集的收益计算",
      "建议反馈页面更新预估收益与弹幕溢出的相关说明",
    ],
  },
  {
    version: "1.7.5",
    changes: [
      "剧集ID添加平台链接，可直接跳转收听。方便因某些原因无法正常使用平台内搜索的小伙伴。",
      "漫播巅峰榜添加趋势入口。",
    ],
  },
  {
    version: "1.7.3",
    changes: [
      "修复多部作品汇总收益显示异常的问题。",
      "猫耳畅销和人气榜扩展到50项。但因资源有限，31-50位的付费ID不会抓取，仅展示播放量，追剧数，打赏人数和打赏榜总和。",
      "趋势扩展为每日趋势与每周趋势。每日趋势统计榜单（除巅峰榜）前50位和7日内更新的作品，包含多个维度（猫耳：播放量&追剧&付费ID，漫播：播放量&付费ID&付费/收听人数）；每周趋势统计全部作品，仅包含播放量一个维度。",
      "请保存本工具新地址https://mmtoolkit.app/，旧地址https://mandm-toolkit.onrender.com随时可能失效。",
    ],
  },
  {
    version: "1.7.2",
    changes: [
      "优化搜索结果显示逻辑",
      "优化统计结果显示，节省页面空间",
      "优化批量操作工具栏",
    ],
  },
  {
    version: "1.7.1",
    changes: [
      "功能建议页面更新为匿名留言板模式方便交流",
    ],
  },
  {
    version: "1.7.0",
    changes: [
      "请保存本工具新地址https://mmtoolkit.app，旧地址将于7月底失效",
      "优化搜索逻辑",
      "重构首页设计",
    ],
  },
  {
    version: "1.6.5",
    changes: [
      "集成了备用节点，会在猫耳受限时自动启用，无需再手动点开",
      "修复了猫耳一周内更新统计的遗漏问题",
    ],
  },
  {
    version: "1.6.3",
    changes: [
      "请保存本工具新地址：https://mmtoolkit.app/，旧地址将于7月底失效",
      "新增猫耳/漫播的CV榜单，统计在库的作品中主役播放量前30的CV和相应作品名单，每周刷新",
      "优化浏览器后退/前进体验，可恢复到具体平台、榜单分类和榜单项，不再回到空白页",
      "优化顶部菜单栏结构，添加分级菜单",
    ],
  },
  {
    version: "1.6.2",
    changes: [
      "请保存本工具新地址：https://mmtoolkit.app/，旧地址将于7月底失效",
      "新增“对比”功能，可从搜索、更新、榜单页面加入作品对比，支持普通剧集和猫耳巅峰榜系列趋势对比，可切换绝对值和增量曲线，并可单独显示或隐藏每部剧集曲线",
      "优化趋势曲线，改为在单指标之间切换，并添加增量曲线显示，方便观察数据变化趋势",
      "新增后台任务中心，统一显示统计任务和收藏刷新进度，任务运行时仍可浏览榜单、搜索和收藏；任务完成后会提示查看结果",
      "优化移动端图表、按钮、对比和横坐标显示，修复缺失数据和增量曲线的展示细节",
    ],
  },
  {
    version: "1.6.1",
    changes: [
      "请保存本工具新地址：https://mmtoolkit.app/，旧地址将于7月底失效",
      "合并搜索入口，猫耳和漫播共用“搜索”页面，关键词会同时检索两边结果，并按猫耳/漫播切换查看，查询历史合并显示猫耳/漫播来源",
      "优化趋势弹窗，支持指标勾选显示/隐藏曲线，数据点可查看具体数值；缺失或重复的趋势样本会显示为无数据",
      "优化移动端页面布局，搜索/更新/榜单/收藏合并到顶部菜单栏，节省页面显示空间",
    ],
  },
  {
    version: "1.6.0",
    changes: [
      "请保存本工具新地址 mmtoolkit.app，旧地址将于 2 个月后失效",
      "新增“收藏”页面：可收藏猫耳和漫播剧集，查看最近统计、历史记录和关键指标增量",
      "收藏数据保存在浏览器本地，支持导入导出，方便备份和迁移到其他浏览器",
      "搜索结果、更新页和榜单页支持一键收藏，并在收藏页批量刷新统计数据，数据刷新可在后台运行，刷新运行时无法进行添加或删除收藏的操作",
      "修复一些逻辑错误",
    ],
  },
  {
    version: "1.5.5",
    changes: [
      "优化搜索：支持全拼和首字母搜索，疑似搜错平台会提示跳转",
      "优化趋势页面",
    ],
  },
  {
    version: "1.5.4",
    changes: [
      "合并搜索和导入输入，新版输入框支持各类关键词，分享链接，剧集和分集ID搜索和导入",
      "优化搜索逻辑",
    ],
  },
  {
    version: "1.5.3",
    changes: [
      "优化猫耳单集付费剧集的收益预估",
      "优化搜索结果排序",
      "清理旧版本残留bug",
    ],
  },
  {
    version: "1.5.2",
    changes: ["增加巅峰榜标题跳转。"],
  },
  {
    version: "1.5.1",
    changes: ["增加更新日志"],
  },
  {
    version: "1.5.0",
    changes: [
      "增加“更新”界面，列出猫耳和漫播近一周内更新的剧集",
      "增加“趋势”功能，展示剧集在过去3/7/30日内的播放量，追剧人数，购买/收听人数，付费ID数的趋势，数据不足时自动展示所有可用日期数据。该功能仅对“更新”和“榜单”中出现的剧集有效",
    ],
  },
];

export function getChangelogEntriesForMode(mode = "history") {
  return mode === "summary" ? CHANGELOG_ENTRIES.slice(0, 2) : CHANGELOG_ENTRIES;
}

export function getChangelogSeenToken(version) {
  const normalizedVersion = normalizeVersion(version);
  const revision = CHANGELOG_ENTRIES.find((entry) => entry.version === normalizedVersion)?.revision;
  return revision ? `${normalizedVersion}:${revision}` : normalizedVersion;
}

function resolveStorage(storage) {
  if (storage) {
    return storage;
  }
  if (typeof window === "undefined") {
    return null;
  }
  return window.localStorage;
}

export function getShouldAutoOpenChangelog(currentVersion, storage = null) {
  const seenToken = getChangelogSeenToken(currentVersion);
  if (seenToken === "0.0.0") {
    return false;
  }

  try {
    const resolvedStorage = resolveStorage(storage);
    if (!resolvedStorage) {
      return false;
    }
    return resolvedStorage.getItem(CHANGELOG_SEEN_VERSION_STORAGE_KEY)?.trim() !== seenToken;
  } catch (_) {
    return false;
  }
}

export function markChangelogVersionSeen(currentVersion, storage = null) {
  const seenToken = getChangelogSeenToken(currentVersion);
  if (seenToken === "0.0.0") {
    return;
  }

  try {
    const resolvedStorage = resolveStorage(storage);
    resolvedStorage?.setItem?.(CHANGELOG_SEEN_VERSION_STORAGE_KEY, seenToken);
  } catch (_) {
  }
}
