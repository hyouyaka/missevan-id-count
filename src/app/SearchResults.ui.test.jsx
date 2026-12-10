import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { SearchResults } from "@/app/SearchResults";

afterEach(cleanup);

test("a playback-only result disables import, paid ID, and revenue", async () => {
  const user = userEvent.setup();
  const callbacks = {
    onAddDramas: vi.fn(),
    onStartDramaPaidIdStatistics: vi.fn(),
    onStartRevenueEstimate: vi.fn(),
  };
  const unavailable = { id: 101, name: "仅播放量", checked: true, view_count: 1234, metrics_status: "ready", details_unavailable: true };
  const available = { id: 102, name: "分集可用", view_count: 2345, metrics_status: "ready" };
  const { container } = render(<SearchResults isDesktopApp results={[unavailable, available]} {...callbacks} />);
  const blocked = within(container.querySelector('[data-search-result-id="101"]'));
  expect(blocked.getByText("分集暂不可用")).toBeVisible();
  expect(blocked.getByRole("button", { name: "导入分集" })).toBeDisabled();
  expect(blocked.getByRole("button", { name: "统计付费ID" })).toBeDisabled();
  await user.click(blocked.getByRole("button", { name: "仅播放量更多操作" }));
  expect(screen.getByRole("menuitem", { name: "收益" })).toHaveAttribute("aria-disabled", "true");
  await user.keyboard("{Escape}");
  expect(within(container.querySelector('[data-search-result-id="102"]')).getByRole("button", { name: "导入分集" })).toBeEnabled();
  expect(callbacks.onStartRevenueEstimate).not.toHaveBeenCalled();
});
