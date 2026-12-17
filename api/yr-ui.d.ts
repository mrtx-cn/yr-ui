// 由 tools\gen-api.ps1 -Dts 生成，不要手改。源码改了重跑一次即可。
declare namespace YR {
  namespace UI {
    /** 代码块。 */
    class CodeView {
      /** 代码块。只读展示：染色、行号、一键复制。 */
      constructor(host: any, opts?: any);
      /** 建 DOM。连调两次不重复建。 */
      mount(): CodeView;
      /** 按当前配置重画。源码变了、语言变了都走这里，不重建 DOM。 */
      paint(): CodeView;
      /** 复制源码。 复制的永远是原始文本，不是染色后的 HTML——粘出去的必须是能直接跑的代码。 */
      copy(): CodeView;
      /** 增量更新：合并配置后重画。 */
      update(next: object): CodeView;
      /** 拆干净，可再 mount。 */
      destroy(): void;
      /** 属性契约，给拖拽编辑器读。 */
      static describe(): object[];
    }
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
    /** 表单容器：把一堆控件收成一个整体，负责整表取值、整表校验、定位第一个错项、错误汇总。 不碰网络、不碰权限——提交是事件，发不发请求由业务决定（请求走 net 那一层）。 */
    class Form {
      /** 表单容器。子控件按鸭子类型认：有 getValue / setValue / validate 就算是字段。 */
      constructor(host: any, opts?: any);
      /** 建骨架。重复调用不重建。 */
      mount(): Form;
      /** 字段键：优先 `data-field`，其次 `data-yr-id`（page schema 的节点 id）。 */
      keyOf(el: HTMLElement): string;
      /** 字段的显示名：labels 里写了的用写的，没写用键。 */
      labelOf(key: string): string;
      /** 重扫字段。包行只在第一次做，重扫不会把已有行再包一层。 */
      scan(): Form;
      /** 字段签名（键 + 声明式控件名）。只用来判断"值不值得重扫"： 汇总条、错误提示都是正文里的增删，字段一个没变，重扫纯属白跑； 没有这一道，盯 DOM 的重扫会被自己写的汇总条反复唤起，白烧 CPU。 */
      sigOf(): string;
      /** 给字段包行：标签 + 控件 + 错误位。已经包过就复用。 */
      row(item: object): HTMLElement;
      /** labels 改了之后把标签文字同步过去（不重建 DOM）。 */
      syncLabels(): Form;
      /** 取字段清单（键、实例、行元素）。 */
      fields(): object[];
      /** 取某个字段。 */
      field(key: string): any;
      /** 整表取值。 */
      getValues(): object;
      /** 整表回填。默认静默：不发 change，免得一填就触发校验。 */
      setValues(values: object, silent?: boolean): Form;
      /** 这条错误要不要按某种方式呈现。 `show` 给空就是老行为：字段下那行红字 + 顶部汇总条。 给了数组就只认数组里的，比如手机端只写 `['bubble']` —— 红字一行会把行撑高， 窄屏上一屏本来能放八行，撑完只剩四行。 */
      hasShow(kind: string): boolean;
      /** 落一条字段错误：宿主加 `is-error`，下面显示文案，行上标出来。 */
      setError(key: string, msg?: string): Form;
      /** 清掉全部字段错误与汇总条。 */
      clearErrors(): Form;
      /** 跑一条表单级规则。规则收到值和整表值，返回空串表示通过。 */
      rule(key: string, value: any, values: object): string;
      /** 整表校验。字段自己的 validate 先跑，再跑表单级规则。 结果同时落到界面（错误文案 + 汇总条），调完看返回值即可。 */
      validate(): any;
      /** 汇总条：列出错误项，点一行跳到那一项。 */
      renderSummary(errors: object[]): Form;
      /** 聚焦某个字段并滚到可见处。 */
      focusKey(key: string): boolean;
      /** 定位第一个错项：聚焦 + 滚动。汇总条被点也一样走这里。 */
      firstInvalid(): any;
      /** 校验并提交。通过发 `submit`（可拦），不通过发 `invalid` 并定位第一个错项。 */
      submit(): any;
      /** 加监听。事件走宿主元素上的 `yr:<事件名>`，与其它控件同一路。 */
      on(type: string, fn: (...args: any[]) => any): Form;
      /** 复位全部字段。控件自己实现 reset 的用它，没有就回到空值。 */
      reset(): Form;
      /** 整表启停。 */
      setDisabled(on: boolean): Form;
      /** 槽：字段区。给 `UI.page` 放子节点用。 */
      slot(key?: string): any;
      /** 现有槽清单。 */
      slotKeys(): string[];
      /** 拆掉。控件实例由各自的宿主负责销毁，这里只还原容器。 */
      destroy(): void;
      /** 属性契约。 */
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
    /** JSON 数据编辑器：左边一棵能点开的树，改键、改值、加一项、删一项； 切到文本视图可以直接粘一大段进来，解析不过就把错在第几行说清楚。 */
    class JsonCtl {
      /** JSON 数据编辑器：左边一棵能点开的树，改键、改值、加一项、删一项； 切到文本视图可以直接粘一大段进来，解析不过就把错在第几行说清楚。 面向的是运维与客户在后台改配置——所以默认是树，不是一屏花括号； 改完值立刻回写数据，`onChange` 一响业务就能存。 */
      constructor(host: any, opts?: any);
      /** 建 DOM。连调两次不重复建。 */
      mount(): JsonCtl;
      /** 切视图。文本视图每次进来都按当前数据重排一遍，免得看到的是上一次的旧文本。 */
      setView(view: string): JsonCtl;
      /** 画树。 */
      renderTree(): JsonCtl;
      /** 顺着路径拿到值。 */
      getAt(path: any[]): any;
      /** 顺着路径改值（路径不存在就什么都不做）。 */
      setAt(path: any[], value: any): JsonCtl;
      /** 给容器加一个键：先插一个空字符串，再把焦点送过去，让人直接打。 */
      addKey(path: any[]): void;
      /** 给容器末尾加一项。数组加空字符串，对象等同 addKey。 */
      addItem(path: any[]): void;
      /** 删一项。数组要 splice，不然中间留个洞。 */
      removeAt(path: any[]): void;
      /** 改键名。撞名就退回去——两个一样的键后面那个会把前面那个盖掉，静悄悄丢数据。 */
      renameKey(path: any[], name: string): void;
      /** 换类型。 */
      retype(path: any[], kind: string): void;
      /** 文本视图里那段字往数据里落。 解析不过就**不动数据**：宁可停在上一次能用的状态，也不要把半截 JSON 存进去。 */
      applyText(quiet: boolean): boolean;
      /** 把文本视图排整齐。 */
      formatText(): void;
      /** 把当前整段 JSON 复制进剪贴板。 复制的是缩进两格的那种，不是屏幕上这棵树的 DOM —— 粘到别处必须是能直接用的 JSON。 树视图里根本没办法框选，所以这颗按钮是这个控件唯一的"带走"出口。 */
      copy(): void;
      /** 取当前数据（深拷一份，外面改了不影响里面）。 */
      getValue(): any;
      /** 换一份数据。 */
      setValue(value: any): JsonCtl;
      /** 校验一下当前数据能不能序列化（有函数、循环引用之类的就过不去）。 */
      validate(): any;
      /** 只读开关。 */
      setReadonly(v: boolean): JsonCtl;
      /** 拆掉：清 DOM、清定时器。 */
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
      /** 弹一层看大图、放视频。 没走 `UI.dialog`：对话框是给"要不要作废"这种事用的，带标题带按钮带焦点陷阱； 看一张图只要一块黑底和 Esc。图片按视口缩、视频交给原生控制条。 */
      preview(id: string): Upload;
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
      /** 改一个图标的角标，不重排、不重绘整片。 同时写回 `_items`：render() 是拿清单重建的，只改 DOM 的话， 下一次拖拽排序角标就没了——这是这类"局部改"最容易漏的一步。 */
      setBadge(id: string, value: any): boolean;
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
      /** 窗口管理器。一个宿主元素里管多个窗口，窗口内容三种形态： `url` 走 iframe 隔离（老页面、整站复用）、`page` 走 `UI.page()` 共享内核 （RIA 形态：窗口里装的是本页的 YRUI 页，不分帧）、`node` 直接挂现成节点。 构造即 mount，符合"控件清单与规格 3.1"的约定。 */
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
      /** 开窗。同 id 已存在则直接激活，不重复建。 内容三种形态，优先级 `page` > `node` > `url`；同时给多个只认第一个并告警。 */
      open(cfg: object): any;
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
      /** 取消最大化。吸附态最大化的，还回吸附态（类与 data-snap 都留着）。 */
      unmaximize(id: string): void;
      /** 吸附到宿主某一侧。左/右取半宽、上/下取半高，铺满那一侧不带缝。 已经在吸附态换边时不再重记 `prev`，否则"回到原位"会变成"回到上一个吸附位"。 */
      snap(id: string, side: string): boolean;
      /** 取消吸附，回到吸附前的矩形。 */
      unsnap(id: string): boolean;
      /** 层叠：按开窗顺序斜向错开。手机档无意义，直接返回。 */
      cascade(start?: number): void;
      /** 平铺：列数取 n 的平方根上取整，窗口均分。手机档无意义。 */
      tile(): void;
      /** 按开窗顺序列出窗口 id。任务栏、分屏器都靠它排按钮，别去碰 _order。 */
      list(): string[];
      /** 取当前布局快照。可以直接 `JSON.stringify` 存起来。 */
      snapshot(): any;
      /** 按快照恢复布局。已开着的窗口只改几何不重建；新窗口按快照顺序开。 与「从最小化恢复」的 `restore(id)` 是两个方法，命名分开防歧义。 */
      restoreSnapshot(snap: object, opt?: any): any;
      /** 把快照写进本机存储。键前缀 `yrui.shell.`（与 `yrui.grid.` 同族，已在 `tools\check-style.config.json` 登记）。隐私模式、配额满都返回 false，不抛。 */
      persist(key: string): boolean;
      /** 从本机存储读回布局。没存过、存坏了、内容对不上都返回 null，不抛。 */
      resume(key: string, opt?: any): any;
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
    /** 替换或恢复扩展点实现。 */
    function extend(id: string, fn: any): object;
    /** 取扩展点当前实现。框架内部唯一取用入口，禁止直调默认实现。 */
    function ext(id: string): (...args: any[]) => any;
    /** querySelector 包装。 */
    function $(sel: string, root?: any): any;
    /** querySelectorAll 包装，返回真数组（可直接 forEach / map）。 */
    function $$(sel: string, root?: any): HTMLElement[];
    /** 建节点。 文本一律走 textContent，不接受 html 选项——这是安全基线里的默认输出路径， 想插富文本必须自己去净化，框架不给这个口子。 */
    function el(tag: string, attrs?: object, children?: any): HTMLElement;
    /** 样式键归一成 CSS 属性名（`setProperty` 只认 kebab，不认 camelCase）。 */
    function cssName(k: string): string;
    /** 把一份内联样式写到元素上。 这是"摆得出布局、摆不出精确外观"时唯一能落手的地方，所以只挡真正会跟 layout 打架的那几条， 其余照写；颜色字号也允许，但约定优先用 `--yr-*` 令牌（见 `docs\编辑器适配约定.md`）。 */
    function style(el: HTMLElement, style: object, prev?: string[]): string[];
    /** 绑定事件。 */
    function on(el: any, type: string, fn: (...args: any[]) => any, opts?: any): (...args: any[]) => any;
    /** 解绑事件。 */
    function off(el: any, type: string, capture?: boolean): void;
    /** 解绑某元素上的全部监听。destroy() 里用它一把清干净。 */
    function offAll(el: any): void;
    /** 发一个 `yr:<type>` 事件。 控件的事件分发原来各写各的：有的把载荷塞进 `detail.data`、有的平铺进 `detail`， cancelable 有的按 `before` 前缀猜、有的写死一个名字，返回值有 true/false 也有 undefined。 这里只统一"怎么发"——detail 的形状由调用方决定，行为与返回值口径一并固定： 返回 `true` 表示没被 `preventDefault` 拦下。 */
    function emit(el: any, type: string, detail?: object, cancelable?: boolean): boolean;
    /** DOM 就绪。已就绪时走微任务，保证不会同步回调打乱调用栈。 */
    function ready(fn: (...args: any[]) => any): void;
    /** 微任务。 */
    function nextTick(fn: (...args: any[]) => any): any;
    /** 合帧。同一帧内多次调用只触发一次回调，滚动与拖拽必须用它， 否则 1000 行表格的滚动会把主线程打满（见 性能基线.md）。 */
    function raf(fn: (...args: any[]) => any): void;
    /** 读 `--yr-*` 令牌值。 */
    function token(name: string, el?: HTMLElement): string;
    /** 注册控件构造器。控件文件自己调用，core 不反过来依赖控件。 */
    function define(id: string, ctor: (...args: any[]) => any, meta?: object): (...args: any[]) => any;
    /** 取已注册控件。 */
    function get(id: string): any;
    /** 取已注册的全部控件 id，按注册顺序。 */
    function ids(): string[];
    /** 取一个控件的编辑器元数据。 纯函数：不读 DOM、不看实例状态——属性面板 100% 由它生成（`编辑器适配约定.md` 8.2）。 `props` 取自 `describe()`；`default` 优先用注册时声明的 `defs`，没声明就按类型给零值， 并把 `defaultFrom` 记成 `type`：编辑器据此提示"默认值未声明"，而不是静默塞一个假默认值。 */
    function meta(id: string): any;
    /** 全部控件的元数据（给编辑器一次性拉清单）。 */
    function metas(): object[];
    /** 取某元素上挂的控件实例。 */
    function instanceOf(el: HTMLElement): any;
    /** 按新配置更新一个控件：合并选项 → 重挂 → 焦点与当前值都留住。 三条保证：宿主元素与实例引用不变（`UI.instanceOf(host)` 仍是它）、 更新期间不发 `change`（不然编辑器改属性会被自己的回调再改一遍）、 焦点在控件内且结构没变时，焦点与光标位置原样还原。 */
    function renew(inst: object, next: object): object;
    /** 扫描并初始化 `data-yr` 声明式节点（组包规范 3.3）。 data-yr-options 只接受 JSON 字面量，解析失败记错误并跳过该节点，绝不 eval。 */
    function scan(root?: any): number;
    /** 按页面 schema 渲染控件树。 只认 `id` / `type` / `props` / `children` 四个字段，`props` 原样交给控件构造器—— 解释器不认识任何控件的私有属性，加控件不用改这里。 不带 `type` 的节点是纯分组容器，子节点按顺序排进去；带 `type` 的节点还挂着子节点时， 只记一条告警并忽略：容器插槽属于 E1，不在这里假装支持嵌套。 */
    function page(tree: any, host: any): any;
    /** 按需加载控件。自动补依赖；已加载的立即 resolve，不发请求。 */
    function require(ids: any[]): any;
    /** 开/关装饰性动效包（P2）。不带参数时按系统的"减少动态效果"判断。 只影响 `anim.css` 里那些"加不加都能用"的增强（淡入、弹入、呼吸）， 交互反馈（按压缩放、focus 描边）不在这里，它们在控件 CSS 里始终生效。 地址要先给一次：`UI.anim.config({url:'dist/yrui.anim.min.css'})`—— 框架不猜文件位置，因为在 `src\` 下和在 `dist\` 下文件名不一样，猜错就是一次 404。 */
    function anim(on?: boolean): boolean;
    /** 跑自检。先于 extend 定义——extend 要挂在它身上。 */
    function selfTest(): any;
    namespace token {
      /** 清空令牌缓存。换主题、改 --fscale 后必须调，否则读到旧值。 */
      function clear(): void;
    }
    namespace require {
      /** 配置加载器。只在打包产物目录与源码目录不一致时才需要调。 必须定义在 UI.require 之后——挂属性要求宿主先存在。 */
      function config(opts: any): void;
      /** 加载清单里的全部分片，等价于引 yrui.all.min.js。 */
      function all(): any;
    }
    namespace anim {
      /** 配置动效包。必须定义在 UI.anim 之后——挂属性要求宿主先存在。 */
      function config(opts: any): void;
    }
    namespace selfTest {
      /** 追加自检项。控件的自检在此登记，不各写各的入口。 */
      function extend(name: string, fn: (...args: any[]) => any): void;
    }
    /** 策略层：超时、幂等重试、并发去重、令牌注入、401 一次重放、错误规范化、全局取消。 传输一律经 UI.ext('data.load@1')——本文件不出现 fetch，业务换掉取数实现时这层跟着走。 定位：业务页与控制台共用的唯一请求出口，不是哪个控件的私人通道。 */
    const net: {
      /** 拼完整地址：绝对地址原样给，相对地址接 base，最后挂查询串。 */
      url(url: string, params?: object): string;
      /** 改配置。只写要改的键；`headers` 与已有值合并，其余覆盖。 */
      configure(opts: object): object;
      /** 取当前配置快照。给的是拷贝，改它不影响实际配置。 */
      state(): object;
      /** 订阅请求事件。 `before` 返回 false 拦下这次请求；`unauthorized` 返回 false 表示令牌已换好、请求重放一次。 */
      on(name: string, fn: (...args: any[]) => any): object;
      /** 退订。不传 fn 就清空该事件的全部订阅。 */
      off(name: string, fn?: (...args: any[]) => any): object;
      /** 发请求。同 key 在飞行中会共用同一个 Promise（默认只对幂等方法生效）。 */
      request(url: string, opts?: object): any;
      /** GET。第二个参数是查询参数，第三个是其余选项。 */
      get(url: string, params?: object, opts?: object): any;
      /** POST。请求体给对象就按 JSON 发。 */
      post(url: string, body?: any, opts?: object): any;
      /** PUT。 */
      put(url: string, body?: any, opts?: object): any;
      /** DELETE。属性名不用 `delete`：保留字当键名老引擎会难受。 */
      del(url: string, params?: object, opts?: object): any;
      /** 取消飞行中的请求。传 method 与 url 就只取消匹配的那些。 */
      cancel(match?: object): number;
      /** 取消全部飞行中的请求。 */
      cancelAll(): number;
      /** 飞行中请求的清单，排障用。 */
      pending(): object[];
    };
    /** 公共工具：DOM 片段与转义、编号与字节格式化、事件派发、方向判定、内联 SVG 图标表。 */
    const util: {
      /** 时间戳格式化为 UTC 字符串。 */
      fmtUTC(ts: number, pattern?: string): string;
      /** 字符串转时间戳，按 UTC 解释。 只认带 Z 或带偏移量的 ISO 串；裸串 '2026-12-11 20:43:28' 返回 NaN， 因为"裸串算哪个时区"是业务决策，框架不猜（见 扩展接口约定.md 第三节）。 */
      parseUTC(s: any): number;
      /** 相对时间。 */
      rel(deltaMs: number, lang?: string): string;
      /** 数字格式化，默认走 Intl.NumberFormat（不自己写千分位）。 */
      fmtNum(n: number, opts?: object): string;
      /** 限幅。 */
      clamp(v: number, min: number, max: number): number;
      /** '12px' → 12。 */
      px(v: any): number;
      /** 宽松转数字。 */
      num(v: any, def?: number): number;
      /** HTML 转义。框架的默认输出路径：任何要进 HTML 的外部数据先过它。 */
      esc(s: any): string;
      /** 判断是否纯对象（不含数组、Date、类实例）。 */
      isPlain(v: any): boolean;
      /** 深合并。只合并纯对象，数组整体替换；不碰原型链。 */
      deepMerge(target: object, source: object): object;
      /** 递增 id，给 aria-* 关联用（不用随机数：同一页面里可预测更好排查）。 */
      uid(prefix?: string): string;
      /** 防抖。 */
      debounce(fn: (...args: any[]) => any, wait?: number): (...args: any[]) => any;
      /** 节流（尾部补一次，保证最后一次输入不丢）。 */
      throttle(fn: (...args: any[]) => any, wait?: number): (...args: any[]) => any;
      /** 元素当前是不是从右往左排版（RTL）。 读计算后的 `direction`，所以子容器单独写 `dir="ltr"` 也认——这正是 "整页 RTL 里夹一段 LTR"必须正确的那条（见 `src\skin\rtl.css`）。 */
      isRtl(el?: any): boolean;
      /** 取图标 SVG 内容（24×24，描边走 currentColor）。 */
      icon(name: string): string;
      /** 造一个完整 svg 元素，供控件直接用。 */
      iconEl(name: string, cls?: string): any;
      /** 把一段文本写进系统剪贴板。 三层兜底，谁成谁算：nw.Clipboard → navigator.clipboard.writeText → textarea + execCommand。 */
      copy(text: string, cb?: (...args: any[]) => any): void;
      /** 老路复制：借一个屏幕外的 textarea 走 execCommand。 只给 UI.copy 兜底用，外面别直接调。 */
      copyOld(text: string): boolean;
    };
    /** 零依赖 xlsx：自己拼 OOXML 五件套 + store 模式 zip（不压缩，Excel 照样认）。 不引 SheetJS 那类库（体积与许可都不合适），也不做 xls 老格式——那是另一个坑。 文本一律走 inlineStr，省掉 sharedStrings 这张表；中文靠 UTF-8 直出。 */
    const xlsx: {
      /** 造一个工作簿的字节。五件套齐了 Excel 才认，缺一件就报损坏。 */
      build(book: any): any;
      /** 造 Blob，给下载或上传用。 */
      blob(book: any): any;
      /** 直接下载。文件名没写 .xlsx 就补上。 */
      download(filename: string, book: any): void;
      /** 便捷造表：列 + 行直接拼成一张表定义。 */
      sheet(name: string, columns: object[], rows: any[]): object;
    };
    /** 挂在元素旁边的小气泡。浮在上层、绝对定位、**不参与布局**——手机屏窄， 字段下面再挤一行红字，整行就被撑高了：一屏本来能放八行，红字一出来只剩四行。 一条气泡一个锚点，几个字段同时报错就同时冒出几个，互不遮挡。 */
    const bubble: {
      /** 挂一条气泡。同一个锚点重复调用只换文字，不会叠出两条。 */
      show(anchor: HTMLElement, text: string, opts?: any): any;
      /** 收掉某个锚点的气泡。 */
      hide(anchor: HTMLElement): boolean;
      /** 收掉全部气泡。 */
      hideAll(): number;
      /** 当前有几条。 */
      count(): number;
    };
    /** 取一条提示文案。占位符写成 `{n}` 这种形式，由 `vars` 替换。 */
    function msg(key: string, opts?: object, vars?: object, fallback?: string): string;
    /** 改默认口径。整个项目想把"必填"说成"请填写"，调这一句就全改了。 */
    function msgSet(patch: object): object;
    /** 必填。这一个不放行空值，其余规则都放行。 */
    function req(msg?: string): (...args: any[]) => any;
    /** 长度区间。按字符数算，中文一个字算一个。 */
    function len(min: number, max: number, msg?: string): (...args: any[]) => any;
    /** 正则。传 RegExp 或它的源码字符串；不写 `g` 标志，免得 lastIndex 前后串味。 */
    function re(re: any, msg?: string): (...args: any[]) => any;
    /** 数字（含小数与负数）。 */
    function num(msg?: string): (...args: any[]) => any;
    /** 正整数：1、2、3…… 不收 0、小数、负号、千分位。 */
    function posInt(msg?: string): (...args: any[]) => any;
    /** 金额：最多两位小数，不带千分位。 */
    function money(msg?: string): (...args: any[]) => any;
    /** 数值区间，闭区间。 */
    function range(min: number, max: number, msg?: string): (...args: any[]) => any;
    /** 与另一个字段的值相同（确认密码、核对金额）。 */
    function same(key: string, msg?: string): (...args: any[]) => any;
    /** 与另一个字段的值不同（新密码不能等于旧密码）。 */
    function diff(key: string, msg?: string): (...args: any[]) => any;
    /** 日期要早于另一个字段（开工早于完工）。只比日期部分，时间不参与。 */
    function before(key: string, msg?: string): (...args: any[]) => any;
    /** 日期要晚于另一个字段。与 before 成对。 */
    function after(key: string, msg?: string): (...args: any[]) => any;
    /** 不许重复。名单可以是数组，也可以是返回数组的函数（查库那种）。 */
    function uniq(list: any, msg?: string): (...args: any[]) => any;
    /** 手机号：11 位，1 开头，第二位 3–9。 */
    function phone(): void;
    /** 座机：区号三位或四位，中间可省横线。 */
    function tel(): void;
    /** 邮箱。够用的写法，不追 RFC 全集。 */
    function mail(): void;
    /** 身份证：18 位，末位可为 X。只验形状，不验校验码。 */
    function idcard(): void;
    /** 统一社会信用代码：18 位，字符集按 GB 32100 去掉 I O S V Z。 */
    function credit(): void;
    /** 网址：必须带 http(s):// 或 www.。 */
    function url(): void;
    /** IP：v4 四段 0–255；v6 只做粗筛，不追压缩写法全集。 */
    function ip(): void;
    /** 只读放行：给"想留个位置以后再加规则"的字段用。 */
    function pass(): (...args: any[]) => any;
    /** 打印不是控件：没有宿主、没有常驻 DOM，只是"把一份文档交给打印机"。两条铁律： 1. 不开新窗口——GeckoView 壳里 window.open 会把当前页换掉（docs\参考资料与来源.md）， 一律用隐藏 iframe 承载，打完留着复用。 2. 打印帧里不写内联脚本——srcdoc 继承宿主 CSP，内联脚本会被拦；纸面排版只能靠 <style>。 套打（预印刷票据）按 mm 绝对定位，物理坐标钉死 direction:ltr，不随 RTL 镜像。 */
    const print: {
      /** 纸面样式：`@page` 加一套打印基线。单拿这一份去拼自己的文档也行。 */
      page(opts?: object): string;
      /** 改全局默认。只写要改的键。 */
      configure(next: object): object;
      /** 取当前默认快照（给的是拷贝，改它不影响实际配置）。 */
      state(): object;
      /** 订阅打印事件。`beforeprint` 返回 false 中止本次；`afterprint` 不保证每台机器都来 （部分内核不打这个事件），需要确定时机就在 `print` 之后自己收尾。 */
      on(name: string, fn: (...args: any[]) => any): object;
      /** 退订。不传 fn 就清空该事件的全部订阅。 */
      off(name: string, fn?: (...args: any[]) => any): object;
      /** 打印节点。默认把计算样式压进克隆件，所以 `grid` 这类靠 CSS 类吃饭的组件也能直接打。 */
      el(node: any, opts?: object): any;
      /** 打印一段 HTML 片段。片段里不要写内联脚本（srcdoc 继承宿主 CSP，会被拦）。 传整份 `<!DOCTYPE html>` 文档时原样交付，不再套壳。 */
      html(html: string, opts?: object): any;
      /** 套打：在预印刷纸上按 mm 定点填字段（票据、快递单、证明）。 打印机进纸有偏差时用 `offset` 整体平移，别去逐个改坐标。 */
      sheet(opts: object): any;
      /** 屏幕预演：屏幕宽是纸宽的近两倍，直接按 1:1 摆出来只能看见一角， 所以按容器可见区自动缩一档；内容本身仍按真实纸宽排版，比例与打印一致。 */
      preview(what: string, src: any, opts?: object): HTMLElement;
      /** 拆掉复用的打印帧与预演浮层。页面卸载时不用管，浏览器会一起收。 */
      close(): object;
      /** 能力探测。壳里真机是否弹得出打印面板，只能实测——这一项给业务一个先问再做的机会。 */
      probe(): object;
    };
    /** 皮肤：亮色 ios / 暗色 dm 两套主题的切换、跟随系统、按域批量换肤。 */
    const skin: {
      /** 初始化：应用已存偏好，并跟随系统变化（仅当偏好为 auto）。 首帧防闪靠页面内联脚本先设 data-yr-theme，这里只做后续接管。 */
      init(): void;
      /** 取当前实际主题。 */
      theme(): string;
      /** 取当前偏好（auto/light/dark），与 theme() 的实际亮暗区分开。 */
      pref(): string;
      /** 取当前主题包：'dm'（生产，默认）或 'ios'（展示）。 */
      palette(): string;
      /** 设置主题偏好。 */
      setTheme(pref: string): string;
      /** 切换主题包。ios 展示主题的 CSS 在这里才第一次请求，生产包不含它。 */
      setPalette(name: string): string;
      /** 亮暗互切。当前是 auto 时，先按实际主题的反面固定下来。 */
      toggle(): string;
      /** 取当前缩放档位。 */
      fscale(): number;
      /** 设置缩放档位。只允许四档：再细分会让布局在小屏上挤爆。 */
      setFScale(val: number, silent?: boolean): number;
    };
  }
}
