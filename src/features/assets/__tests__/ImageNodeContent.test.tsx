import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { ImagePosition } from "../../../domain/document/types"
import { ImageNodeContent } from "../ImageNodeContent"

describe("ImageNodeContent", () => {
  it.each(["top", "bottom", "left", "right"] satisfies ImagePosition[])(
    "lays out an image at %s",
    (position) => {
      render(
        <ImageNodeContent
          src="blob:xxmind/image"
          alt="路线图"
          position={position}
          width={160}
        >
          <span>节点标题</span>
        </ImageNodeContent>,
      )

      expect(
        screen.getByRole("group", { name: `图片位于${positionLabel[position]}` }),
      ).toHaveAttribute("data-image-position", position)
      expect(screen.getByRole("img", { name: "路线图" })).toHaveStyle({
        width: "160px",
      })
    },
  )
})

const positionLabel: Record<ImagePosition, string> = {
  top: "上方",
  bottom: "下方",
  left: "左侧",
  right: "右侧",
}
