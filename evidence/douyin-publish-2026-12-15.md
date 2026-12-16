# computer use 发帖演练记录 · 抖音 · 2026-12-15

- 发布单：`run_mxoh7p04_ta1wt`
- 内容 id：`item_mxoh7iel_qchr0`
- 标题：发布演练：自媒体协作台
- 平台：抖音（图文）
- 账号：抖音·本机登录号（本机 Chrome 已登录抖音创作者中心）
- 可见范围：仅自己可见（作品列表显示「私密」）
- 发布时间（页面显示）：2026-12-15 17:06

## 执行方式

通过 DSH 内置 computer use 的 `cua_run_code` 操作本机 Google Chrome 窗口：

1. 新建标签页打开 `https://creator.douyin.com/creator-micro/content/upload`，页面已处于登录状态。
2. 在「作品发布」选择「发布图文」，进入图文发布页。
3. 通过文件选择框上传 `selfmedia-workbench/demo/sample-cover.png`。
4. 填写标题「发布演练：自媒体协作台」（页面计数 11/20）。
5. 填写作品描述（页面计数 140/1000），包含文案与三个话题。
6. 在「谁可以看」选择「仅自己可见」，在「同时发布」区域操作「不同时发布」。
7. 点击「发布」。页面提示「发布成功」，并回到「内容管理」。

## 页面核实

发布后 `win.getAccessibilityTree()` 在内容管理页观察到：

```text
内容管理
作品 (5)
...
1张
发布演练：自媒体协作台。这是一条仅自己可见的发布演练，用来验证团队自媒体协作台通过 computer use 完成抖音发帖的链路。 ... #自媒体 #工作台 #发布演练
...
2026年12月15日 17:06
私密
...
发布成功
```

作品列表第一条为新发布的演练作品，「私密」与发布单要求的「仅自己可见」一致。

## 证据限制

- 发布前后通过 Windows UI Automation 可访问性树观察页面内容，并在提交后确认作品出现在内容管理列表顶部。
- `win.getScreenshot()` 多次返回 `WINDOW_CHANGED`，未能保存截图文件；因此本记录是 UI Automation 文本证据，不是截图。
- 抖音内容管理页没有显示可分享的作品链接，因此本次未回写 `postUrl` / `postId`，以「内容管理列表出现该作品 + 发布成功提示」作为核实依据。

## 小红书登录检查

同一 Chrome 窗口访问 `https://creator.xiaohongshu.com/publish/publish` 时被重定向到：

```text
creator.xiaohongshu.com/login?source=&redirectReason=401&lastUrl=%2Fpublish%2Fpublish
```

页面显示短信验证码登录，未登录创作服务平台。按照发布单约束没有尝试登录、输入验证码或绕过，小红书账号保持「待确认登录」，未生成小红书发布单。
