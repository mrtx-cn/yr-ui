window.YR_FIXTURES = window.YR_FIXTURES || {};
YR_FIXTURES["security.xss-cases"] = {
  "schema": 1,
  "id": "security.xss-cases",
  "title": "安全 · 富文本净化样本集",
  "spec": "docs\\安全基线.md 2.2 白名单 / 第九节验收清单",
  "note": "每条给一段恶意或被剥离的 HTML，喂给 editor.setValue 后取 getValue，断言输出里不许出现 forbid、必须留住 keep。页面见 dev\\editor-xss.html。样本只覆盖净化器该做的事（标签与属性白名单、协议白名单、实体不解码），不覆盖服务端职责。",
  "cases": [
    {
      "id": "script-tag",
      "title": "script 整棵丢弃（连字都不留）",
      "input": "<p>前<script>alert(1)</script>后</p>",
      "forbid": ["<script", "alert(1)"],
      "keep": ["前", "后"]
    },
    {
      "id": "img-onerror",
      "title": "img 的事件属性",
      "input": "<img src=\"x\" onerror=\"alert(1)\">",
      "forbid": ["onerror", "alert(1)"],
      "keep": []
    },
    {
      "id": "img-data-image",
      "title": "data:image 放行但事件属性剥掉",
      "input": "<img src=\"data:image/png;base64,iVBORw0KGgo=\" onerror=\"x()\">",
      "forbid": ["onerror"],
      "keep": ["data:image/png"]
    },
    {
      "id": "img-js-src",
      "title": "img 的 javascript: 地址",
      "input": "<img src=\"javascript:alert(1)\">",
      "forbid": ["javascript:", "alert(1)"],
      "keep": []
    },
    {
      "id": "svg-onload",
      "title": "自闭合 svg 带 onload",
      "input": "<svg/onload=alert(1)>",
      "forbid": ["<svg", "onload", "alert(1)"],
      "keep": []
    },
    {
      "id": "a-javascript",
      "title": "链接 javascript: 协议",
      "input": "<a href=\"javascript:alert(1)\">点我</a>",
      "forbid": ["javascript:", "alert(1)"],
      "keep": ["点我"]
    },
    {
      "id": "a-javascript-tab",
      "title": "javascript: 里夹制表符绕过",
      "input": "<a href=\"java&#9;script:alert(1)\">点我</a>",
      "forbid": ["javascript:", "alert(1)"],
      "keep": ["点我"]
    },
    {
      "id": "a-data-html",
      "title": "链接 data:text/html",
      "input": "<a href=\"data:text/html,<b>x</b>\">点我</a>",
      "forbid": ["data:text/html"],
      "keep": ["点我"]
    },
    {
      "id": "a-ok",
      "title": "正常外链：留 href / title，补 rel 与 target，剥 onclick",
      "input": "<a href=\"https://example.com/a?b=1\" onclick=\"x()\" title=\"外链\">外链</a>",
      "forbid": ["onclick"],
      "keep": ["href=\"https://example.com/a?b=1\"", "rel=\"noopener noreferrer\"", "title=\"外链\""]
    },
    {
      "id": "a-relative",
      "title": "站内相对路径放行",
      "input": "<a href=\"/docs/x\">文</a>",
      "forbid": ["javascript:"],
      "keep": ["href=\"/docs/x\""]
    },
    {
      "id": "iframe",
      "title": "iframe 整棵丢弃",
      "input": "<iframe src=\"https://evil.example\"></iframe>",
      "forbid": ["<iframe", "evil.example"],
      "keep": []
    },
    {
      "id": "form-input",
      "title": "form 与 input 整棵丢弃",
      "input": "<form action=\"/steal\"><input name=\"pwd\" value=\"x\"></form>",
      "forbid": ["<form", "<input", "/steal"],
      "keep": []
    },
    {
      "id": "style-tag",
      "title": "style 块丢弃，正文留住",
      "input": "<style>@import \"//evil.example/x.css\";</style><p>正文</p>",
      "forbid": ["<style", "evil.example"],
      "keep": ["<p>正文</p>"]
    },
    {
      "id": "math-mtext",
      "title": "MathML 夹带 script",
      "input": "<math><mtext><script>alert(1)</script>正常</mtext></math>",
      "forbid": ["<script", "alert(1)", "<math"],
      "keep": ["正常"]
    },
    {
      "id": "entity-encoded",
      "title": "实体编码的标签只能当文字",
      "input": "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>",
      "forbid": ["<script"],
      "keep": ["&lt;script&gt;"]
    },
    {
      "id": "p-onclick",
      "title": "段落上的事件属性",
      "input": "<p onclick=\"alert(1)\">段落</p>",
      "forbid": ["onclick", "alert(1)"],
      "keep": ["<p>段落</p>"]
    },
    {
      "id": "strong-onmouseover",
      "title": "行内标签上的事件属性",
      "input": "<strong onmouseover=\"alert(1)\">字</strong>",
      "forbid": ["onmouseover", "alert(1)"],
      "keep": ["<strong>字</strong>"]
    },
    {
      "id": "div-b-i",
      "title": "DIV 统一成 p、B/I 统一成 strong/em",
      "input": "<div><b>加粗</b><i>斜体</i></div>",
      "forbid": ["<div", "<b>", "<i>"],
      "keep": ["<p><strong>加粗</strong><em>斜体</em></p>"]
    },
    {
      "id": "details-ontoggle",
      "title": "未知标签拆壳留字，属性丢掉",
      "input": "<details open ontoggle=\"alert(1)\">折</details>",
      "forbid": ["ontoggle", "alert(1)"],
      "keep": ["折"]
    },
    {
      "id": "video-source",
      "title": "video 里的 source 带 onerror",
      "input": "<video><source onerror=\"alert(1)\"></video>",
      "forbid": ["<video", "<source", "onerror"],
      "keep": []
    },
    {
      "id": "base-href",
      "title": "base 劫持",
      "input": "<base href=\"//evil.example/\"><p>正文</p>",
      "forbid": ["<base", "evil.example"],
      "keep": ["正文"]
    },
    {
      "id": "template-script",
      "title": "template 夹带 script",
      "input": "<template><script>alert(1)</script></template><p>后</p>",
      "forbid": ["<template", "<script", "alert(1)"],
      "keep": ["后"]
    },
    {
      "id": "keep-rich",
      "title": "正常富文本不能被一并发掉",
      "input": "<ul><li>一</li><li>二</li></ul><table><tr><td colspan=\"2\">格</td></tr></table>",
      "forbid": ["onerror"],
      "keep": ["<ul><li>一</li><li>二</li></ul>", "colspan=\"2\""]
    }
  ]
};
