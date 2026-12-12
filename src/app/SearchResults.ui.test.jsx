import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { SearchResults } from "@/app/SearchResults";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test.each([false, true])("unavailable details limit episode actions only on desktop (desktop: %s)", async (isDesktopApp) => {
  const user = userEvent.setup();
  const callbacks = {
    onAddDramas: vi.fn(),
    onStartDramaPaidIdStatistics: vi.fn(),
    onStartRevenueEstimate: vi.fn(),
  };
  const unavailable = {
    id: 101,
    name: "分集不可用",
    checked: true,
    view_count: 1234,
    subscription_num: 398316,
    reward_num: null,
    reward_total: 2771736,
    metrics_status: "ready",
    details_unavailable: true,
  };
  const available = { id: 102, name: "分集可用", view_count: 2345, metrics_status: "ready" };
  const results = [unavailable, available];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true, ids: [] })));
  const { container } = render(<SearchResults isDesktopApp={isDesktopApp} results={results} allResults={results} {...callbacks} />);
  const blocked = within(container.querySelector('[data-search-result-id="101"]'));
  expect(blocked.queryByText("分集暂不可用")).not.toBeInTheDocument();
  expect(blocked.getByText("398316")).toBeVisible();
  expect(blocked.getByLabelText("打赏人数: 暂不可用")).toBeVisible();
  expect(blocked.queryByLabelText(/^打赏榜总和:/)).not.toBeInTheDocument();
  const importButton = blocked.getByRole("button", { name: "导入分集" });
  const paidIdButton = blocked.getByRole("button", { name: "统计付费ID" });
  expect(within(container.querySelector('[data-search-result-id="102"]')).getByRole("button", { name: "导入分集" })).toBeEnabled();
  if (isDesktopApp) {
    expect(importButton).toBeDisabled();
    expect(paidIdButton).toBeDisabled();
  } else {
    fireEvent.click(importButton);
    expect(callbacks.onAddDramas).toHaveBeenCalledWith([101], expect.objectContaining({ expandImported: true }));
    fireEvent.click(paidIdButton);
    expect(callbacks.onStartDramaPaidIdStatistics).toHaveBeenCalledWith(101, { source: "101payID" });
  }
  await user.click(blocked.getByRole("button", { name: "分集不可用更多操作" }));
  await user.click(screen.getByRole("menuitem", { name: "收益" }));
  expect(callbacks.onStartRevenueEstimate).toHaveBeenCalledWith([101], { source: "101earn" });
});

test("historical episodes show the source notice above the episode rows", () => {
  const results = [{ id: 101, name: "历史分集", details_unavailable: true }];
  const dramas = [{
    expanded: true,
    historical_episodes: true,
    drama: { id: 101 },
    episodes: { episode: [{ sound_id: 71, name: "分集标题暂不可用" }] },
  }];
  render(<SearchResults isDesktopApp results={results} dramas={dramas} />);
  const notice = screen.getByText("因作品暂时下架，分集列表来自于历史记录");
  const episode = screen.getByText("71");
  expect(notice).toBeVisible();
  expect(notice.compareDocumentPosition(episode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByText("分集暂不可用")).not.toBeInTheDocument();
});
