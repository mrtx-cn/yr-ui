# 许可范围说明（License Scope）

`LICENSE` 那份 MIT 是本仓库唯一的授权正文，覆盖 YRUI 框架代码（`src/`、`tools/`、`dev/`、`tests/`、`demo/`、`api/`、`docs/` 等）。

**不覆盖**：YRUI 编辑器（`editor/`）。编辑器是宜昌亚荣软件开发有限公司的自研产品，**源码随本仓库一起分发、免费使用**（改也行、随你的项目一起给客户也行），但它不是 MIT 件：不得单独售卖，也不得拆出来当成独立产品再分发。细则见 `editor/LICENSE.txt`。

商业变现不靠卡编辑器，靠框架的商用授权与技术服务（<https://www.mrtx.cn/yrui>）。

**版本节点**：`v1.0-mit`（2026-12-15）是本仓库 MIT 授权的最后一个版本节点，该 tag 及之前的一切永久 MIT。此后的版本若改变授权，不影响此前已发布版本的既有授权。完整口径见 [`docs/许可与闭源.md`](docs/许可与闭源.md)。

---

## 为什么单独放这里

这段话原本接在 `LICENSE` 正文末尾。GitHub 的许可证识别器只认标准正文，正文后再挂一段中文说明，It 会把整个文件判成 `NOASSERTION`（协议不明）——仓库页上就不显示 MIT 徽章，走合规流程的公司看到"协议不明"会直接放弃使用。

把范围说明挪到这个文件后，`LICENSE` 回到纯 MIT 文本，GitHub 能正确识别；该讲清楚的边界一句没少，只是换个地方讲。

## English

The MIT text in [`LICENSE`](LICENSE) is the only grant for this repository and covers the YRUI framework code (`src/`, `tools/`, `dev/`, `tests/`, `demo/`, `api/`, `docs/`).

**Not covered**: the YRUI editor (`editor/`). It is a proprietary product of Yichang Yarong Software Development Co., Ltd. Its source ships with this repository and is **free to use** (modify it, ship it inside your own product), but it is **not** an MIT artifact: it must not be sold on its own, nor extracted and redistributed as a standalone product. Details in `editor/LICENSE.txt`.

Monetization is not built on locking the editor down; it runs on commercial licensing of the framework and technical support (<https://www.mrtx.cn/yrui>).

**Version note**: `v1.0-mit` (2026-12-15) is the last tag published under MIT; everything up to and including it stays MIT forever. Later versions may change terms, which never affects what was already published. Full policy: [`docs/许可与闭源.md`](docs/许可与闭源.md).