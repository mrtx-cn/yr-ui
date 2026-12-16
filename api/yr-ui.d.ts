// 由 tools\gen-api.ps1 -Dts 生成，不要手改。源码改了重跑一次即可。
declare namespace YR {
  namespace UI {
    /** 对话框。 */
    class Dialog {
      /** 对话框。模态 / 确认 / 抽屉三形态一套实现。 不用 `alert` / `confirm`：APP 壳里 `confirm` 会被静默丢弃，界面什么也不显示， 用户以为按钮没反应。框架自己画。 */
      constructor(opts?: any);
      /** 建 DOM。重复调用不重建。 */
      mount(): Dialog;
      /** 增量更新。对话框是"已经开在用户眼前"的东西，不能关了重开—— 那就就地改：标题换字、按钮重画、宽度改数、内容给新的才重塞。 */
      update(next: object): Dialog;
      /** 把内容塞进正文区。字符串按文本处理，不解析 HTML——避免调用方漏转义。 */
      setContent(c: any): Dialog;
      /** 画按钮。`{ text, type, onClick }`，`type` 为 primary / danger / 空。 没给按钮就按模式给默认：confirm 两个，其余只有一个"关闭"。 */
      setButtons(list: any[]): Dialog;
      /** 打开。记下当前焦点，关的时候还回去——不还的话焦点落回 body，键盘用户找不着北。 */
      open(): Dialog;
      /** 关闭。`beforeclose` 能拦；关完触发 `close`，confirm 模式把 `value` 交给 Promise。 */
      close(why?: string, value?: any): Dialog;
      /** 是否打开着。 */
      isOpen(): boolean;
      /** 换标题。 */
      setTitle(t: string): Dialog;
      /** 拆掉，从 body 里摘掉。 */
      destroy(): void;
      /** 确认框。返回 Promise，`true` / `false`——比回调好写，业务里 `if (await ...)` 就够。 */
      static ask(msg: string, opts?: any): any;
      /** 提示框（只有一个"知道了"）。同样返回 Promise，关闭时 resolve。 */
      static notice(msg: string, opts?: any): any;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 分栏布局。 */
    class Layout {
      /** 分栏布局。可拖分隔条、面板可折叠，窄容器自动改为上下堆叠。 */
      constructor(host: any, opts?: any);
      /** 建骨架。重复调用不重建。 */
      mount(): Layout;
      /** 摆一组面板。 */
      setPanes(panes: any[]): Layout;
      /** 折叠 / 展开某块面板。 */
      toggle(id: string, on?: boolean): Layout;
      /** 槽：某块分栏的正文区（key 就是栏 id）。给 `UI.page` 放子节点用。 */
      slot(key: string): any;
      /** 现有槽清单（每块栏一个）。 */
      slotKeys(): string[];
      /** 取当前各块尺寸。 */
      getSizes(): object;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 菜单。 */
    class Menu {
      /** 菜单。右键菜单与下拉菜单同一套：给坐标就在那儿弹出，给按钮就贴边弹出。 */
      constructor(opts: any);
      /** 建根节点（一个隐藏的浮层容器）。 */
      mount(): Menu;
      /** 绑到某个按钮 / 区域上，点一下就弹出。 */
      attach(target: any): Menu;
      /** 在指定位置弹出。 */
      openAt(x: number, y: number): Menu;
      /** 关掉整张菜单。 */
      close(why?: string): Menu;
      /** 换菜单项。 */
      setItems(items: any[]): Menu;
      /** 加监听。 */
      on(type: string, fn: (...args: any[]) => any): Menu;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 标签页。 */
    class Tabs {
      /** 标签页。可关闭、可拖拽排序，标签溢出横向滚动不换行。 */
      constructor(host: any, opts?: any);
      /** 建骨架。重复调用不重建。 */
      mount(): Tabs;
      /** 换一批标签。已有的内容元素会跟着 item 走，不会被清掉。 */
      setItems(items: any[], active?: string): Tabs;
      /** 激活某个标签。 */
      activate(id: string, o?: any): Tabs;
      /** 取当前激活的 id。 */
      getActive(): string;
      /** 槽：某个标签页的面板（key 就是标签 id）。给 `UI.page` 放子节点用。 */
      slot(key: string): any;
      /** 现有槽清单（每个标签页一个）。 */
      slotKeys(): string[];
      /** 加一个标签。 */
      add(item: object, go?: boolean): Tabs;
      /** 关一个标签。`beforeclose` 能拦。 */
      remove(id: string): Tabs;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 悬停提示。 */
    class Tip {
      /** 悬停提示。挂在元素上，鼠标停住或键盘聚焦时才出。 */
      constructor(host: any, opts?: any);
      /** 绑事件。 */
      bind(): Tip;
      /** 增量更新。提示是"挂在别人身上的一层状态"，改文字不必重绑事件—— `bind()` 每次都 addEventListener，重绑只会让监听越积越多。 */
      update(next: object): Tip;
      /** 显示。 */
      show(): Tip;
      /** 收起。 */
      hide(): Tip;
      /** 拆掉。 */
      destroy(): void;
      /** 给一批元素按 `data-tip` 统一挂提示。 */
      static scan(sel?: string): any[];
      /** 顶部小条提示。自动消失，点一下也能收。 */
      static toast(text: string, opts?: any): HTMLElement;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 树。 */
    class Tree {
      /** 树。异步子节点、复选半选、拖拽移动、全键盘。 */
      constructor(host: any, opts?: any);
      /** 建骨架。重复调用不重建。 */
      mount(): Tree;
      /** 整棵重绘。节点不多时最省事，也保证状态不漂。 */
      render(): Tree;
      /** 按 id 找节点（含子层）。 */
      find(id: string): any;
      /** 展开 / 收起。没子节点且配了 `loadChildren` 就去取。 */
      toggle(id: string, on?: boolean): Tree;
      /** 选中一个节点。 */
      select(id: string): Tree;
      /** 取选中的 id。 */
      getSelected(): string;
      /** 勾选 / 取消。复选时往上算半选。 */
      toggleCheck(id: string, on?: boolean): Tree;
      /** 取所有勾上的叶子节点 id。 */
      getChecked(): string[];
      /** 换一棵树。 */
      setData(data: any[]): Tree;
      /** 加监听。 */
      on(type: string, fn: (...args: any[]) => any): Tree;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 复选框 / 单选框 / 开关三形态一套实现。 */
    class Check {
      /** 复选框 / 单选框 / 开关三形态一套实现。 原生 input 一律保留（键盘、无障碍、表单提交都靠它），外层只负责观感。 */
      constructor(host: any, opts?: any);
      /** 建 DOM。连调两次不重复建。 */
      mount(): Check;
      /** 置值。`silent` 为真时不发事件。 */
      setValue(value: any, silent?: boolean): Check;
      /** 取值。 */
      getValue(): any;
      /** 校验。复选可要求最少选几项；单选与开关可要求必选。 */
      validate(rule?: any): any;
      /** 复位到初始值。 */
      reset(): Check;
      /** 设禁用。 */
      setDisabled(on: boolean): Check;
      /** 聚焦第一个可用的选项。 */
      focus(): Check;
      /** 拆干净。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 下拉框。 */
    class Combo {
      /** 下拉框。单选 / 多选 / 可搜索三件合一： 数据可以是本地数组，也可以是 `adapter(query, cb)` 拉远程；浮层用 `position:fixed` 挂 body， 因为下拉一定挂在窗口里，窗口自己有 `overflow:hidden`，放宿主内部会被裁掉半截。 */
      constructor(host: any, opts?: any);
      /** 建 DOM。重复调用不重建。 */
      mount(): Combo;
      /** 按值找项。 */
      find(v: any): any;
      /** 换一批项（远程加载完也走这里），并把当前值修正到合法范围。 */
      setItems(items: any[]): Combo;
      /** 展开。 */
      open(): Combo;
      /** 收起。 */
      close(): Combo;
      /** 取值。多选返回数组（副本，别让外面改到内部状态）。 */
      getValue(): any;
      /** 设值。传不在列表里的值不会报错，先存着，等 setItems 后再认。 */
      setValue(v: any, o?: object): Combo;
      /** 校验。只做必填，业务规则（比如"必须选二级仓"）归调用方。 */
      validate(): any;
      /** 复位到构造时的值。 */
      reset(): Combo;
      /** 启用 / 禁用。 */
      setDisabled(b: boolean): Combo;
      /** 聚焦到触发器。 */
      focus(): Combo;
      /** 拆掉，浮层也一并摘掉（它挂在 body 上，不摘会留在页面里）。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 日期时间选择。 */
    class DateCtl {
      /** 日期时间选择。三种模式一套实现：只选日、选到分、选区间。 日历自己算，不引日期库——一个库几十 KB，还要背它的许可与废弃 API，不划算。 */
      constructor(host: any, opts?: any);
      /** 建 DOM。重复调用不重建。 */
      mount(): DateCtl;
      /** 展开。 */
      open(): DateCtl;
      /** 收起。 */
      close(): DateCtl;
      /** 取值。区间模式返回 `{ value, value2 }`，其余返回字符串。 */
      getValue(): any;
      /** 设值。 */
      setValue(v: string, v2?: string, o?: object): DateCtl;
      /** 校验。必填之外顺带查范围：设了 min/max 就得守住。 */
      validate(): any;
      /** 复位。 */
      reset(): DateCtl;
      /** 启用 / 禁用。 */
      setDisabled(b: boolean): DateCtl;
      /** 聚焦到触发器。 */
      focus(): DateCtl;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
    /** 轻量富文本。 */
    class Editor {
      /** 轻量富文本。`contenteditable` + 自己用 Range 拼标签，不走 `document.execCommand` （早就标了废弃，行为还各浏览器不一样），也不引 GPL 编辑器。 粘贴一律过白名单重建，脏 HTML 进不来。 */
      constructor(host: any, opts?: any);
      /** 建 DOM 并挂事件。连调两次不重复建。 */
      mount(): Editor;
      /** 在光标处插入一段（HTML 字符串或节点 / 片段），插完光标落到内容之后。 */
      insert(node: any): Editor;
      /** 取值（净化过的 HTML）。 */
      getValue(): string;
      /** 取纯文本。 */
      getText(): string;
      /** 设值。内容先过白名单，外部接口送进来的脏 HTML 进不了树上。 */
      setValue(v: string, silent?: boolean): Editor;
      /** 必填校验。 */
      validate(): any;
      /** 设禁用（同时收起工具栏）。 */
      setDisabled(on: boolean): Editor;
      /** 复位到初始值。 */
      reset(): Editor;
      /** 聚焦。 */
      focus(): Editor;
      /** 拆掉并还原宿主。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 输入框。 */
    class Input {
      /** 输入框。文本 / 密码 / 搜索 / 数字四类一套实现： 搜索带清除按钮，设了 maxlength 就显示字数，粘贴超长就地截断并提示。 表单六件里的另外五件都按这套接口写（取值 / 设值 / 校验 / 复位 / 禁用 / 聚焦）。 */
      constructor(host: any, opts?: any);
      /** 建 DOM 并挂事件。连调两次不重复建。 */
      mount(): Input;
      /** 显示一条临时提示（2 秒后自己消失）。 */
      showTip(text: string): Input;
      /** 取值。 */
      getValue(): string;
      /** 设值。`silent` 为真时不发事件（初始化回填用）。 */
      setValue(value: any, silent?: boolean): Input;
      /** 校验。必填、正则、数字范围三样，其他交给原生。 */
      validate(): any;
      /** 复位到初始值。 */
      reset(): Input;
      /** 设禁用。 */
      setDisabled(on: boolean): Input;
      /** 聚焦。 */
      focus(): Input;
      /** 拆掉并还原宿主。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 上传。 */
    class Upload {
      /** 上传。拖拽区 + 多文件 + 逐文件进度，前端校验只当体验——服务端必须再校验一遍 （文件类型、大小、内容都可以在请求里伪造，见 docs\安全基线.md）。 */
      constructor(host: any, opts?: any);
      /** 建 DOM 并挂事件。连调两次不重复建。 */
      mount(): Upload;
      /** 收一批文件：先过一遍前端校验，收下的进列表，拒掉的打一行提示并发 reject。 */
      addFiles(files: any): object[];
      /** 逐个发完还没发的文件。 */
      upload(id?: string): number;
      /** 中止某个（或全部）正在传的文件。 */
      abort(id?: string): Upload;
      /** 从列表里移除一个。 */
      remove(id: string): Upload;
      /** 清空列表。 */
      clear(): Upload;
      /** 取当前列表（不含 File 本体，File 在条目的 `file` 上，需要就自己拿）。 */
      getFiles(): any;
      /** 必填校验：要求至少一个文件，且没有失败的。 */
      validate(): any;
      /** 设禁用。 */
      setDisabled(on: boolean): Upload;
      /** 复位：清空列表并藏掉提示。 */
      reset(): Upload;
      /** 拆掉并还原宿主。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 桌面图标网格。 */
    class Icons {
      /** 桌面图标网格。竖屏 3 列、横屏 4 列（按容器宽高比判，不看 UA）； 拖拽排序、右键或长按发菜单事件、点一下发 pick。 */
      constructor(host: any, opts?: any);
      /** 建网格并算列数。连调两次不重复建。 */
      mount(): Icons;
      /** 移动图标到新位置，发 `order` 事件。 */
      move(id: string, to: number): void;
      /** 重排 DOM。数量变了才重建。 */
      render(): Icons;
      /** 换整套图标。 */
      setItems(items: object[]): Icons;
      /** 当前图标 id 顺序。 */
      ids(): string[];
      /** 拆干净，可再 mount。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 分屏器。 */
    class Pager {
      /** 分屏器。桌面分页：一页一个圆点，底部居中；横屏靠左时用横条形态。 果冻动画是 P2（`组包规范.md` 第十二节），v1 只做展开与高亮。 */
      constructor(host: any, opts?: any);
      /** 建 DOM。连调两次不重复建。 */
      mount(): Pager;
      /** 切页。越界自动夹到首尾，`beforechange` 可拦。 */
      setIndex(index: number, silent?: boolean): number;
      /** 改页数。当前页不越界就不动。 */
      setCount(count: number): Pager;
      /** 当前页号。 */
      index(): number;
      /** 页数。 */
      count(): number;
      /** 拆干净，可再 mount。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 窗口管理器。 */
    class Shell {
      /** 窗口管理器。一个宿主元素里管多个窗口，窗口内容一律走 iframe 隔离。 构造即 mount，符合"控件清单与规格 3.1"的约定。 */
      constructor(host: any, opts?: object);
      /** 订阅本控件事件。 */
      on(type: string, fn: (...args: any[]) => any): (...args: any[]) => any;
      /** 解绑本控件事件。 */
      off(type: string): void;
      /** 建根状态、挂模式监听。连调两次不重复建。 */
      mount(): Shell;
      /** 增量更新。只认两类：全局默认值、windows 清单（多退少补）。 */
      update(opts: object): Shell;
      /** 拆干净：关掉全部窗口、解绑全部监听、移除类名。连调两次不报错， 之后可再 mount() 复用同一实例（编辑器适配要这个）。 */
      destroy(): void;
      /** 开窗。同 id 已存在则直接激活，不重复建。 */
      open(cfg: any): any;
      /** 关窗。先发 beforeclose，业务可拦（比如"有未保存内容"）。 */
      close(id: string): boolean;
      /** 全部关窗。任何一个被 beforeclose 拦下，它就留下，其余照关。 */
      closeAll(): number;
      /** 取窗口对象。返回的是活对象，改字段不保证生效，改行为请走 API。 */
      get(id: string): any;
      /** 当前活动窗口 id。最小化的窗口不参与——它显示为 none，不该被当成前台。 */
      active(): any;
      /** 置顶并聚焦。层级从令牌 --yr-z-win 起算，不硬编码 99999。 */
      activate(id: string): void;
      /** 最小化。桌面档只是藏起来，位置尺寸都留着，restore 原样回来。 */
      minimize(id: string): void;
      /** 从最小化恢复。 */
      restore(id: string): void;
      /** 最大化。记住原矩形，unmaximize 原样还原。 */
      maximize(id: string): void;
      /** 取消最大化。 */
      unmaximize(id: string): void;
      /** 层叠：按开窗顺序斜向错开。手机档无意义，直接返回。 */
      cascade(start?: number): void;
      /** 平铺：列数取 n 的平方根上取整，窗口均分。手机档无意义。 */
      tile(): void;
      /** 按开窗顺序列出窗口 id。任务栏、分屏器都靠它排按钮，别去碰 _order。 */
      list(): string[];
      /** 属性契约，给拖拽编辑器读（控件清单 3.2）。 */
      static describe(): object[];
    }
    /** 任务栏。 */
    class Taskbar {
      /** 任务栏。挂在窗口管理器下面：一个窗口一个按钮，右端走 UTC 时钟。 */
      constructor(host: any, opts?: any);
      /** 建 DOM、绑事件。连调两次不重复建。 */
      mount(): Taskbar;
      /** 点按钮：最小化的先恢复，前台的就收起，其余置顶。 */
      pick(id: string): void;
      /** 按 shell 的窗口清单重排。数量或顺序变了才重建按钮，只变状态就改类名。 */
      refresh(): Taskbar;
      /** 当前时钟文本。 */
      clock(): string;
      /** 拆干净，可再 mount。timer 与事件订阅都在这清。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
    /** 数据表格。 */
    class Grid {
      /** 数据表格。虚拟滚动、固定列、两层分组表头、排序、过滤、单元格编辑、 行选择、树形行、分页联动。DOM 里只放可视区的行，万行也敢滚；分页交给 `pagebar`。 */
      constructor(host: any, opts: object);
      /** 建骨架。 */
      mount(): void;
      /** 取数（服务端）。`data.load(params)` 返回 `{rows, total}` 或数组。 发三个事件：`dataLoading`（开跑）、`dataLoaded`（拿到行）、`dataLoadError`（失败）。 Tabulator 里这三个名字是一样的，旧代码平移过来监听到的东西不走样。 */
      reload(params?: object): any;
      /** 接下一页（`progressiveLoad` 用）。到底了或正在取就原样返回。 */
      loadMore(): any;
      /** 拼请求地址：`ajaxURL`（字符串或函数）+ `ajaxParams` + 远程分页参数。 `paginationDataSent` 改的是**参数名**（`{ page: 'p', size: 'n' }`），不是值； 不配就用 Tabulator 的 `page` / `size` / `sorters` / `filters`。 */
      getAjaxUrl(p?: object): string;
      /** 整体换数据。 三个入口共用一个方法（Tabulator 也是这么分的，旧代码平移不用改调用）： `setData()` 无参 = 按当前参数重载一次；`setData(url)` = 换数据源再重载； `setData(rows, total)` = 直接灌数组。 */
      setData(rows?: any, total?: number): Grid;
      /** 取当前页数据（原样，未排序未过滤）。 */
      getData(): any[];
      /** 总条数。 */
      getTotal(): number;
      /** 排序。点同一列循环升/降/不排；按住 `shift` 是多列。 */
      sort(field: string, dir?: string, add?: boolean): Grid;
      /** 取排序状态。 */
      getSort(): any[];
      /** 清掉全部排序，回到数据本来的顺序（拖行前必须先清，排序态下拖行会被排序盖回去）。 */
      clearSort(): object;
      /** 全局搜索（搜索框由调用方给，这里只收文本）。 */
      search(text: string): Grid;
      /** 列内过滤。 */
      setFilter(field: string, text: string): Grid;
      /** 清掉全部列内过滤。 */
      clearFilters(): Grid;
      /** 跳到第几页。 */
      setPage(p: number): Grid;
      /** 取当前页。 */
      getPage(): number;
      /** 整块重画。 */
      render(force?: boolean): void;
      /** 全选/全不选当前可视行。 */
      selectAll(on: boolean): Grid;
      /** 清空选择。 */
      clearSelection(): Grid;
      /** 取选中行的原始数据，按主键对得回来。 */
      getSelected(): object[];
      /** 展开/收起树形行，首次展开且没有子数据就异步取。 */
      toggle(node: object): void;
      /** 开始编辑一格。编辑器复用表单控件（input / combo / date），不另写。 */
      edit(node: object, col: object): void;
      /** 提交编辑。写回数据并发 `yr:change`，可被 `preventDefault` 拦下。 */
      commit(): void;
      /** 撤销栈现状（Tabulator 没有这个模块，是 grid 自己的扩展）。 */
      history(): any;
      /** 撤销一步（`Ctrl+Z`）。改回原值并把光标落回那一格，用户一眼能看见退到哪儿了。 */
      undo(): boolean;
      /** 重做一步（`Ctrl+Y` / `Ctrl+Shift+Z`）。 */
      redo(): boolean;
      /** 清空撤销栈（换数据时自动调，也可以自己调）。 */
      clearHistory(): Grid;
      /** 当前选区。返回的是**归一化**的矩形（左上到右下），调用方不用管是从哪头拉的。 没有选区返回 null。 */
      getRange(): any;
      /** 收掉选区（光标留着，方便接着键盘走格）。 */
      clearRange(): Grid;
      /** 全选单元格（`Ctrl+A`）。只选数据格，序号列与勾选列不算进来。 */
      selectAllCells(): Grid;
      /** 选区里的值（原值，不是格式化后的样子——复制出去要能粘回来）。 */
      getRangeData(): string[][];
      /** 复制选区（`Ctrl+C`），出的是制表符分列、换行分行的纯文本，粘到 Excel / V30 的表格里都认。 先走异步剪贴板 API，被浏览器拦了退回 `execCommand`。 */
      copyRange(): boolean;
      /** 粘贴：从选区左上角（没有选区就当前光标格）按行列铺开。 序号列 / 勾选列 / `readOnly` 列跳过，每格各自过一遍校验，坏值单独跳过不让整块白粘。 */
      paste(text: string): number;
      /** 放弃编辑。 */
      cancel(): void;
      /** 藏一列（序号列与勾选列不参与）。最后一列不许藏——全藏光表头成一条空带。 */
      hideColumn(field: string): Grid;
      /** 放开一列。 */
      showColumn(field: string): Grid;
      /** 现在看得见的数据列（序号列与勾选列不算）。 */
      getVisibleCols(): string[];
      /** 上移一行（同一层内换到前一个位置），跟拖动共用落库逻辑。 */
      moveUp(row: object): Grid;
      /** 下移一行。 */
      moveDown(row: object): Grid;
      /** 换选择模式。`_sel` 列的进出只重建表头与行，不 destroy 整表（重建会闪一帧）。 */
      setSelectable(mode: string): Grid;
      /** 取行包装件（对齐 Tabulator 的 RowComponent 常用面），方便旧代码平移过来。 */
      getRows(): object[];
      /** 选中一行（Tabulator 同名 API）。 */
      selectRow(v: any): Grid;
      /** 取消一行选中。 */
      deselectRow(v: any): Grid;
      /** 取列包装件（`getDefinition` / `getWidth` / `setWidth`），对齐 Tabulator 的常用面。 */
      getColumn(f: string): any;
      /** 重画（对齐 Tabulator 的 `redraw()`）。 */
      redraw(full?: boolean): Grid;
      /** 滚到第几行（按可视行序号）。 */
      scrollTo(i: number): Grid;
      /** 加监听。 */
      on(type: string, fn: (...args: any[]) => any): Grid;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
      /** 展开/收起一个组。 */
      toggleGroup(p: string, open?: boolean): void;
      /** 收一组、展一组，按当前分组字段批量来（报表页"全部展开"就靠它）。 */
      toggleAllGroups(open: boolean): void;
      /** 导出 CSV。默认带 UTF-8 BOM（Excel 直接打开不乱码），默认导原始值而不是显示文本。 */
      exportCsv(opt?: object): string;
      /** 导出 JSON：按列顺序取字段，缺的补 null（各行的键一致，好被后端直接吃）。 */
      exportJson(opt?: object): string;
      /** 把一段文本存成本地文件（浏览器下载）。桌面壳里更该用 `shell.write` 让用户挑目录， 这个是"导出一下先拿走"的快捷路。 */
      download(text: string, name: string, mime?: string): void;
    }
    /** 分页器。 */
    class Pagebar {
      /** 分页器。页码、每页条数、跳转三件，独立控件，`grid` 不内联它——分页可以不装。 */
      constructor(host: any, opts?: any);
      /** 建骨架。 */
      mount(): Pagebar;
      /** 总页数。 */
      pages(): number;
      /** 整块重画。 */
      render(): Pagebar;
      /** 翻页。越界自动夹住，同页不重画。 */
      setPage(p: number): Pagebar;
      /** 改总条数。当前页超出范围时回落到最后一页。 */
      setTotal(total: number): Pagebar;
      /** 取当前页码。 */
      getPage(): number;
      /** 取每页条数。 */
      getSize(): number;
      /** 加监听。 */
      on(type: string, fn: (...args: any[]) => any): Pagebar;
      /** 拆掉。 */
      destroy(): void;
      /** 属性契约。 */
      static describe(): object[];
    }
  }
}
