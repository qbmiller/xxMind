import { expect, test } from "playwright/test"

test("types into a child immediately after creating it with Tab", async ({
  page,
}) => {
  await page.goto("/")
  const rootNode = page.getByText("中心主题", { exact: true }).locator("..")
  await rootNode.click()
  await expect(rootNode).toHaveClass(/mind-node--selected/)
  await page.keyboard.press("Tab")

  const editor = page.getByLabel("节点标题")
  await expect(editor).toBeVisible()
  await expect(editor).toBeFocused()
  await page.keyboard.type("直接输入")

  await expect(editor).toHaveValue("直接输入")
})
