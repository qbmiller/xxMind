<?xml version="1.0" encoding="UTF-8"?>
<map version="1.0.1">
  <node
    ID="root"
    TEXT="发布计划"
    FOLDED="true"
    LINK="https://example.com/release"
    COLOR="#334455"
    BACKGROUND_COLOR="#f4f5f6"
    STYLE="bubble"
    UNKNOWN_STYLE="shadow"
  >
    <font NAME="Helvetica" SIZE="14" BOLD="true" />
    <richcontent TYPE="NOTE">
      <html>
        <body>
          <p>根备注 <b>重点</b></p>
        </body>
      </html>
    </richcontent>
    <node ID="child" TEXT="核对清单" />
    <arrowlink DESTINATION="child" />
    <icon BUILTIN="button_ok" />
  </node>
</map>
