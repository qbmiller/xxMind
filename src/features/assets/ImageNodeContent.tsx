import type { ReactNode } from "react"
import type { ImagePosition } from "../../domain/document/types"
import "./assets.css"

interface ImageNodeContentProps {
  src: string
  alt: string
  position: ImagePosition
  width: number
  children: ReactNode
}

const positionLabel: Record<ImagePosition, string> = {
  top: "上方",
  bottom: "下方",
  left: "左侧",
  right: "右侧",
}

export function ImageNodeContent({
  src,
  alt,
  position,
  width,
  children,
}: ImageNodeContentProps) {
  const image = (
    <img
      className="image-node-content__image"
      src={src}
      alt={alt}
      style={{ width }}
      draggable={false}
    />
  )
  const imageFirst = position === "top" || position === "left"

  return (
    <figure
      className={`image-node-content image-node-content--${position}`}
      role="group"
      aria-label={`图片位于${positionLabel[position]}`}
      data-image-position={position}
    >
      {imageFirst ? image : null}
      <figcaption>{children}</figcaption>
      {imageFirst ? null : image}
    </figure>
  )
}
