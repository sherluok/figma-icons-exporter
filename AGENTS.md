# AGENTS.md

## 项目概述（Project Overview）

这是一个 Figma Plugin，功能是将设计好的图标导出为 JSON，发送到某个目标服务器接口。
服务器接口可以自行处理收到的 JSON，例如将其转换为一个个的 React Element。

## 架构设计（Architecture）

### 技术栈

* 包管理：pnpm
* 前端：React + TypeScript + HTML + vanilla-extract-css
* 后端：Node.js + TypeScript
* 数据校验: zod
* 构建: esbuild

### 目录结构（必须遵守）

```bash
/src
  /protocol     # 规定了 Figma Plugin 与后端接口服务之间交换的数据的格式
    /common.ts  # 在任何环境中都可用的代码。目前仅包含接口数据格式的 TypeScript 类型声明定义
    /zod.ts     # 接口数据格式的 Zod 形式
    /dom.ts     # 仅在浏览器环境中可用的代码。目前无内容
    /node.ts    # 仅在 Node.js 中可用的代码。
    /rect.ts    # 仅在 React 中可用的代码。
  /figma        # Figma Plugin
  /server       # 后端服务

/scripts
  /watch.ts     # 使用 esbuild 构建 Figma Plugin 和后端服务

README.md       # 使用说明
DEVELOP.md      # 开发说明
```

## 编码规范（Coding Rules - STRICT）

### TypeScript

* 必须开启 strict 模式
* 禁止使用 `any`
* 优先使用 `unknown` + 类型收窄
* 所有导出函数必须显式声明类型

### React

* 只使用函数组件（Functional Components）
* 使用 Hooks（禁止 class component）
* 组件必须保持：
  * 小而清晰
  * 可复用
* 分离：
  * UI（展示组件）
  * 逻辑（hooks）

### 状态管理（State Management）

* 使用 useState 和 useContext + rxjs
* 避免全局状态
* 禁止引入 redux

### API 设计（API Design）

* 使用 REST 风格
* 数据格式：JSON
* 所有接口必须：
  * 做输入校验
  * 返回明确类型（typed response）

### 数据校验（Validation）

* 必须使用 zod：
  * 请求参数校验
  * 响应类型定义

## UI / 样式规范（Styling Rules）

* 统一 spacing / typography / color

## 测试（Testing）

需要编写测试：
* 核心业务逻辑

## 完成标准（Definition of Done）

一个任务完成必须满足：

* 类型检查通过
* 代码风格校验通过
* 构建成功
* 接口数据类型正确

## Codex 行为规范（Agent Behavior）

Codex 必须：

* 在修改前阅读相关代码
* 复用已有代码结构
* 保持风格一致
* 修改逻辑时同步更新类型
* 最小化改动范围

## Codex 禁止行为（MUST NOT）

Codex 不得：

* 无理由重写整个文件
* 引入新框架
* 忽略 TypeScript 报错
* 修改既有 API 合约
* 跳过校验逻辑

## 开发流程（Workflow）

实现一个功能时：

1. 理解需求
2. 查找相关代码
3. 实现后端
4. 实现前端
5. 添加 zod 校验
6. 本地测试
7. 确保类型正确

## 安全规范（Security）

* 所有输入必须校验
* 不信任客户端数据
* 上传接口必须受控
* 禁止暴露内部错误信息

## 命令（Commands）

必须使用 pnpm：

```bash
pnpm install
pnpm dev
pnpm build
pnpm typecheck
pnpm lint
```

## 代码输出要求（Output Style）

生成代码时必须：

* 提供完整可运行代码
* 包含类型定义
* 格式清晰
* 避免冗余注释

