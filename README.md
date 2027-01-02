# Git圈 · GitQuan

像刷信息流一样浏览 GitHub 公开仓库。先用标签缩小范围，再打开项目看用途、维护情况和许可。收藏留在本机，想读中文解读时再选择模型服务。

[本地启动](#本地启动) · [Docker](#docker) · [GitHub Pages](#github-pages) · [数据与隐私](#数据与隐私) · [English](#english)

**直接试用无需账号或密钥。** 页面由 HTML、CSS 和原生 JavaScript 组成，无前端构建步骤。浏览器需要联网访问 GitHub，模型功能可选。

## v1.2.1 · 跨页保存和推荐修复

升级前建议先刷新所有旧标签页，让每一页都使用新版。新版本沿用原有收藏等本地记录。在同一浏览器的同一站点，一页切换语言不会重写另一页的收藏。支持 Web Locks 的环境会串行更新收藏、关注、点赞及分类。若浏览器拒绝存储，请留意提示，临时修改可能随刷新消失。

「加载更多」对每个查询独立翻页。切换主题从新查询的第一页开始。一路失败且另一路没有可用新项目时保留旧列表，点「重试」重试本批。存储写满后仍在当前页去重，刷新后可能再次推荐已看项目。

## 随机发现演示

在「全部推荐」点收藏或点赞，再点「换一批」。浏览器会把相关主题用于 GitHub 公开搜索，卡片会标出匹配原因。点「不感兴趣」立即隐藏该项目，后续同标签候选降权。收藏、点赞主题、最近 200 条负反馈和推荐展示时间留在本机。旧版点赞没有主题记录，可取消再点赞。

每批轮换两条查询，通常消耗两次搜索额度。目标为 21 个兴趣项目和 9 个探索项目，候选不足时互补，满 2 万星的常青项目合计最多 3 个。14 天内已展示的项目从新推荐批次排除，候选用尽时可再次换批。清理站点数据会重置记录和收藏。

## 第一次使用

1. 在发现页挑选分类，或搜索 `#self-hosted`。点击卡片上的标签也可以查看同一主题。用普通关键词搜索时无需加 `#`。
2. 打开项目看六段说明，依次了解用途、能力、限制、适用人群、安装建议和活跃度。基础说明依据仓库元数据，无法替代实际安装测试。公开可见不代表允许任意复用，使用前请查阅项目自己的许可。
3. 点收藏，把项目放入“我的收藏”。也可以关注作者，按组查看其公开项目。点赞、收藏和关注只在本地生效，不会改动你的 GitHub 账号。
4. 在“近期新建”里发现近 30 天创建的高星项目。“精选 Star 榜”看累计星数，不代表当天新增星数。
5. 需要中文简介时，在设置里填写模型服务信息，再点详情中的“中文深读”。中文模式优先展示已有解读，切换语言不会自动批量调用模型。

电脑与手机均可浏览分类。不同浏览器、设备和站点地址之间不会自动同步收藏。

### 回到刚才看的项目

在同一个标签页里，发现页的各个分类、两个榜单、各个搜索词、关注分组和收藏分别记住已加载的项目和浏览位置。比如在发现页加载了 60 个项目，再去看近期新建，点“发现”就能回到刚才看的地方。搜索时重新提交同一关键词即可继续浏览。手机可左右滑动导航和分类栏。

想从第一条重新看时，点列表标题旁的“换一批”或“刷新”。全部推荐会重新选取项目，其余在线列表重新读取第一页。收藏只重新读取本地列表。切换 GitHub 令牌会清空所有列表记录，增删收藏或关注作者会更新对应列表。

浏览位置保存在当前页面内存中，搜索记录最多保留最近 50 个搜索词。重新加载网页或关闭标签页后，浏览位置会清空。列表里的刷新按钮不会清除当前页面的凭据。

## 本地启动

安装 Git 和 Python 3，运行以下命令。已下载源码压缩包的用户可解压后直接进入包含 `index.html` 的目录，从第三行开始。

```bash
git clone https://github.com/joeycheng86/gitquan.git
cd gitquan
python3 -m http.server 8000 --bind 127.0.0.1
```

Windows 如使用 Python 启动器，可将最后一行换成 `py -3 -m http.server 8000 --bind 127.0.0.1`。打开 [本机页面](http://127.0.0.1:8000/)，按 Ctrl+C 停止服务。也可克隆后直接双击 index.html，浏览器限制文件来源请求或存储时请用以上 HTTP 方式。无模型密钥时保留原文。

### 自动回归

测试需 Python 3.10+，在独立环境安装 Playwright 和 Chromium 后运行以下命令。已安装 Edge 或 Chrome 时，可用环境变量 EDGE_PATH 指定可执行文件，省略浏览器安装步骤。

```sh
python -m pip install playwright
python -m playwright install chromium
python _tests/storage.py
python _tests/discovery.py
```

测试使用合成数据，覆盖多页交错操作、分查询翻页、失败重试、存储受限以及 14 天去重边界。

## Docker

在仓库根目录运行以下命令。首次构建需要能拉取 nginx 镜像。

```bash
docker compose up -d --build
```

打开 [本机页面](http://127.0.0.1:8080/)。查看日志用 `docker compose logs gitquan`，停止并移除容器用 `docker compose down`。

如需单独运行镜像，可改用以下命令。两个示例默认占用同一个宿主机端口，任选其一。

```bash
docker build -t gitquan:local .
docker run --rm -p 127.0.0.1:8080:80 gitquan:local
```

[Compose 配置](docker-compose.yml)默认绑定宿主机回环地址。在 NAS 上运行时，个人电脑的 127.0.0.1 指向个人电脑。跨设备访问时，请在宿主机上配置带访问控制的 HTTPS 反向代理，并核对[端口发布范围](https://docs.docker.com/engine/network/port-publishing/)。容器仅提供静态资源，调用 GitHub 和模型服务的仍是访问页面的浏览器。

## GitHub Pages

维护者可在仓库 **Settings → Pages → Build and deployment** 中选择 **Deploy from a branch**，指定 `main` 和 `/(root)`，保存后检查部署记录，使用 Pages 设置页给出的实际网址。使用自己的副本时，先检查发布目录中是否存在不适合公开的文件。[GitHub Pages 部署说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 数据与隐私

| 操作 | 数据去向 |
|---|---|
| 打开列表、搜索、查看关注作者 | 浏览器请求 GitHub API，查询中可能含关键词、标签和作者名。配置 GitHub Token 后，请求会带该凭据。头像由图片来源站点加载。 |
| 点赞、收藏、关注、自定义标签 | 浏览器使用当前站点的本地存储，收藏可包含仓库信息快照。清除站点数据会丢失这些记录。 |
| 主动生成中文深读 | 浏览器向你指定的模型服务发送模型密钥、模型名、提示词和仓库元数据，包括名称、简介、标签、语言、许可、统计和时间信息。服务商可能按其政策记录请求或收费。 |

**凭据。** GitHub Token 和模型密钥仅保存在当前页面内存中，刷新后需要重新输入。内存中的密钥仍可被页面代码使用。只在可信环境输入，勿在公用电脑或不受信任的站点使用。不要把凭据写入源码、镜像、链接或问题反馈。

**本地数据。** 中文解读按模型、接口和项目快照匹配，最多保留 100 条，7 天内可复用。过期内容不再展示，在下次成功写入缓存时清理，也可在设置中主动清除。升级时会清理旧版持久化配置与无法确认公开状态的旧缓存。旧收藏如缺少公开状态，先重新搜索确认，旧快照不用于发起模型请求。不同站点地址的数据需分别管理。

### 可选设置和常见问题

- **列表提示限流。** 仓库搜索有单独的[搜索限额](https://docs.github.com/en/rest/search/search#rate-limit)。匿名通常每分钟最多 10 次，认证后通常每分钟最多 30 次。分类、榜单、分页与分组查询都可能消耗额度。以 GitHub 实际响应为准，限流时先等候。需要认证时仅使用能读取公开仓库的最小权限 Token。
- **模型连接失败。** 填写支持 OpenAI 兼容 Chat Completions 的基础地址、密钥和模型名。若服务地址为 `https://example.com/v1/chat/completions`，基础地址应填 `https://example.com/v1`。只使用可信 HTTPS 服务，HTTP 仅限本机回环地址。服务还必须允许页面来源跨域访问（CORS）。模型返回的内容可能有误，安装和许可请以原项目为准。
- **收藏消失。** 先核对协议、主机和端口。切换 localhost 与 127.0.0.1、切换端口、使用无痕窗口或禁止存储，都可能影响记录的可见性与持久性。

## 浏览器回归测试

在仓库根目录运行 `python3 _tests/serve.py`（Windows 可用 `py -3 _tests/serve.py`）。打开终端打印的本机地址，页面会列出 45 项结果。测试使用模拟的仓库、模型响应和本地存储，无需账号或密钥。测试完成后按 Ctrl+C 停止服务。

如要另测真实仓库列表，可在命令末尾加 `--live`，再访问输出地址下的 `index.html`。此时会向 GitHub 发送请求。

## 来源与许可

Git圈基于 [小Git书（bigww41/xiaogit）](https://github.com/bigww41/xiaogit) 的项目发现与浏览交互思路进行二次创作。本仓库提供独立的静态网页实现与 nginx 部署示例。项目代码采用 [MIT 许可](LICENSE)。列表中的第三方仓库、简介、头像及链接内容由各自权利人提供，适用各自的使用条件。

## English

GitQuan is a static feed for discovering public GitHub repositories. Browse categories, search by keyword or `#topic`, and save favorites locally. Run `docker compose up -d --build` from the repository root and visit [the local page](http://127.0.0.1:8080/). The static page needs no front-end build step. Basic browsing needs no API keys.

The browser queries GitHub directly. Optional Chinese summaries send repository metadata and a prompt to a model endpoint you choose. The GitHub token and model key stay in page memory between requests and must be entered again after a reload. Favorites and cached summaries may persist in browser storage. Use trusted services and check their data and billing policies.
