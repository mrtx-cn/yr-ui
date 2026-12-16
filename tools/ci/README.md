# CI 工作流的补丁暂存区

`.github\workflows\gates.yml` 是一份**推不上去的文件**：本机推送用的 Personal Access Token 没有 `workflow` scope，GitHub 会在 `git push` 时直接拒收整个分支——

```
! [remote rejected] main -> main
  (refusing to allow a Personal Access Token to create or update workflow
   `.github/workflows/gates.yml` without `workflow` scope)
```

注意它是**按提交逐个检查**的：只要推送范围里任何一个提交改过 workflow 文件，整条链都推不动，哪怕后面的提交早就把它改回去了。所以处理办法不是"推之前改回来"，而是**别让这类改动进提交**。

## 现存的补丁

| 文件 | 内容 | 状态 |
|---|---|---|
| `gates-six.patch` | `six` job（六档尺寸回归，真 Gecko）接进 `gates.yml` | **待粘贴**：GitHub 网页端编辑 `gates.yml` 后粘贴对应片段，粘完删除本文件 |

## 怎么用

1. 打开 `https://github.com/mrtx-cn/yr-ui/blob/main/.github/workflows/gates.yml`，点铅笔图标进入网页编辑；
2. 照 `gates-six.patch` 的 `+` 行把内容加进去（补丁是标准 unified diff，`+` 是新增行、`-` 是删除行，上下文行按 `@@` 里的行号定位）；
3. 提交（网页端提交走的是网页会话，不受 PAT scope 限制）；
4. 删掉对应补丁文件，并在 CHANGELOG 里记一句"已进 CI"。

## 或者换 token

生成一个带 `workflow` scope 的 PAT，替换本机凭据，然后 `git push` 就不会再被拦——但**别把它当默认做法**：一个能改 CI 的 token 权限太大，日常提交用不着。改 CI 这种低频操作走网页端更划算。

## 为什么补丁放在仓库里而不放 `.git\`

放 `.git\` 里的东西不进历史、换台机器就没了，而这段改动是**该进版的 CI 配置**——只是进的方式受限于 token 权限。放在 `tools\ci\` 下，clone 下来就看得见"还有一段没进 CI"，比写在某人脑子里可靠。
