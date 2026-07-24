// @ts-nocheck
(() => {
  const model = globalThis.__XXMIND_VIEWER_DATA__
  if (!model || !model.nodes) return

  const viewport = document.getElementById("viewport")
  const stage = document.getElementById("stage")
  const nodesLayer = document.getElementById("nodes")
  const edgesLayer = document.getElementById("edges")
  const search = document.getElementById("search")
  const title = document.getElementById("document-title")
  const detailsTitle = document.getElementById("details-title")
  const detailsNotes = document.getElementById("details-notes")
  const detailsLink = document.getElementById("details-link")
  const detailsTags = document.getElementById("details-tags")
  const detailsTask = document.getElementById("details-task")
  const hidden = new Set()
  const manuallyFolded = new Set(
    Object.values(model.nodes)
      .filter((node) => node.folded)
      .map((node) => node.id),
  )
  let transform = { x: 24, y: 24, scale: 1 }
  let drag = null

  title.textContent = model.title
  viewport.style.background = model.canvasColor
  const extent = Object.values(model.nodes).reduce(
    (value, node) => ({
      width: Math.max(value.width, node.position.x + node.size.width),
      height: Math.max(value.height, node.position.y + node.size.height),
    }),
    { width: 1, height: 1 },
  )
  stage.style.width = `${extent.width}px`
  stage.style.height = `${extent.height}px`

  function childrenOf(parentId) {
    return Object.values(model.nodes).filter(
      (node) => node.parentId === parentId,
    )
  }

  function descendantsOf(nodeId) {
    const result = []
    const stack = [...childrenOf(nodeId)]
    while (stack.length) {
      const node = stack.pop()
      result.push(node)
      stack.push(...childrenOf(node.id))
    }
    return result
  }

  function refreshHidden() {
    hidden.clear()
    manuallyFolded.forEach((nodeId) => {
      descendantsOf(nodeId).forEach((node) => hidden.add(node.id))
    })
  }

  function render() {
    refreshHidden()
    nodesLayer.replaceChildren()
    edgesLayer.replaceChildren()
    const query = search.value.trim().toLocaleLowerCase()

    Object.values(model.nodes).forEach((node) => {
      if (hidden.has(node.id)) return
      const element = document.createElement("div")
      element.className = "mind-node"
      element.dataset.nodeId = node.id
      element.style.left = `${node.position.x}px`
      element.style.top = `${node.position.y}px`
      element.style.width = `${node.size.width}px`
      element.style.minHeight = `${node.size.height}px`
      element.style.color = node.style.color || ""
      element.style.background = node.style.backgroundColor || ""
      element.style.borderColor = node.style.borderColor || ""
      element.style.fontFamily = node.style.fontFamily || ""
      element.style.fontSize = node.style.fontSize
        ? `${node.style.fontSize}px`
        : ""
      element.style.fontWeight = node.style.fontWeight || ""

      if (node.imageUrl) {
        const image = document.createElement("img")
        image.src = node.imageUrl
        image.alt = node.imageAlt || ""
        element.append(image)
      }
      const label = document.createElement("span")
      if (query && node.text.toLocaleLowerCase().includes(query)) {
        const index = node.text.toLocaleLowerCase().indexOf(query)
        label.append(
          node.text.slice(0, index),
          Object.assign(document.createElement("mark"), {
            textContent: node.text.slice(index, index + query.length),
          }),
          node.text.slice(index + query.length),
        )
      } else {
        label.textContent = node.text
      }
      element.append(label)
      if (childrenOf(node.id).length > 0) {
        const fold = document.createElement("button")
        fold.className = "fold"
        fold.type = "button"
        fold.title = manuallyFolded.has(node.id) ? "展开" : "折叠"
        fold.textContent = manuallyFolded.has(node.id) ? "+" : "−"
        fold.addEventListener("click", (event) => {
          event.stopPropagation()
          if (manuallyFolded.has(node.id)) manuallyFolded.delete(node.id)
          else manuallyFolded.add(node.id)
          render()
        })
        element.append(fold)
      }
      element.addEventListener("click", () => showDetails(node))
      nodesLayer.append(element)
    })

    model.edges.forEach((edge) => {
      if (hidden.has(edge.source) || hidden.has(edge.target)) return
      const source = model.nodes[edge.source]
      const target = model.nodes[edge.target]
      const path = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path",
      )
      path.setAttribute("class", `edge ${edge.kind}`)
      path.setAttribute("stroke", edge.color)
      path.setAttribute("stroke-width", String(edge.width))
      if (edge.dash.length) {
        path.setAttribute("stroke-dasharray", edge.dash.join(" "))
      }
      path.setAttribute(
        "d",
        `M ${source.position.x + source.size.width / 2} ${
          source.position.y + source.size.height / 2
        } L ${target.position.x + target.size.width / 2} ${
          target.position.y + target.size.height / 2
        }`,
      )
      edgesLayer.append(path)
    })

    model.summaries.forEach((summary) => {
      if (
        hidden.has(summary.summaryNodeId) ||
        summary.memberNodeIds.some((nodeId) => hidden.has(nodeId))
      ) {
        return
      }
      appendRelationPath(summary.bracketPath, "summary-bracket", summary)
      appendRelationPath(
        `M ${summary.connector.from.x} ${summary.connector.from.y} L ${summary.connector.to.x} ${summary.connector.to.y}`,
        "summary-connector",
        summary,
      )
    })
  }

  function appendRelationPath(data, className, style) {
    const path = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path",
    )
    path.setAttribute("class", className)
    path.setAttribute("d", data)
    path.setAttribute("stroke", style.color)
    path.setAttribute("stroke-width", String(style.width))
    if (style.dash.length) {
      path.setAttribute("stroke-dasharray", style.dash.join(" "))
    }
    edgesLayer.append(path)
  }

  function showDetails(node) {
    detailsTitle.textContent = node.text
    detailsNotes.textContent = node.notesMarkdown || "无备注"
    detailsTags.textContent = node.tags.length
      ? `标签：${node.tags.join("、")}`
      : ""
    detailsTask.textContent =
      node.taskCompleted === undefined
        ? ""
        : node.taskCompleted
          ? "任务：已完成"
          : "任务：未完成"
    detailsLink.textContent = node.href ? "打开链接" : ""
    if (node.href) detailsLink.href = node.href
    else detailsLink.removeAttribute("href")
  }

  function applyTransform() {
    stage.style.transform = `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`
  }

  function fit() {
    const nodes = Object.values(model.nodes)
    if (!nodes.length) return
    const minX = Math.min(...nodes.map((node) => node.position.x))
    const minY = Math.min(...nodes.map((node) => node.position.y))
    const maxX = Math.max(
      ...nodes.map((node) => node.position.x + node.size.width),
    )
    const maxY = Math.max(
      ...nodes.map((node) => node.position.y + node.size.height),
    )
    const scale = Math.min(
      1.2,
      (viewport.clientWidth - 64) / Math.max(1, maxX - minX),
      (viewport.clientHeight - 64) / Math.max(1, maxY - minY),
    )
    transform = {
      scale: Math.max(0.15, scale),
      x: 32 - minX * scale,
      y: 32 - minY * scale,
    }
    applyTransform()
  }

  viewport.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".mind-node")) return
    drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      originX: transform.x,
      originY: transform.y,
    }
    viewport.setPointerCapture(event.pointerId)
    viewport.classList.add("is-panning")
  })
  viewport.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    transform.x = drag.originX + event.clientX - drag.x
    transform.y = drag.originY + event.clientY - drag.y
    applyTransform()
  })
  viewport.addEventListener("pointerup", () => {
    drag = null
    viewport.classList.remove("is-panning")
  })
  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault()
      const previous = transform.scale
      const next = Math.max(
        0.15,
        Math.min(2.5, previous * Math.exp(-event.deltaY * 0.001)),
      )
      const bounds = viewport.getBoundingClientRect()
      const localX = event.clientX - bounds.left
      const localY = event.clientY - bounds.top
      transform.x = localX - ((localX - transform.x) / previous) * next
      transform.y = localY - ((localY - transform.y) / previous) * next
      transform.scale = next
      applyTransform()
    },
    { passive: false },
  )
  search.addEventListener("input", render)
  document.getElementById("fit").addEventListener("click", fit)
  window.addEventListener("resize", fit)

  render()
  fit()
})()
