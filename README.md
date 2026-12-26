# CDGA 刷题器

个人备考用。线上地址：https://jocling.github.io/cdga-quiz/

- `data/questions.json`：题库唯一原件。`status=已核` 的才进网页
- `data/bank.json`、`index.html`：由 `python3 build/build.py` 生成，不手改
- `build/bank/`：改题、补题的脚本和内容。最新一轮是 `apply_1227.py`；之后直接改 `questions.json`
- `records/`：做题记录，只由网页的“同步”写入，任何 AI 只读
- 同步令牌只存在浏览器里，不写进代码

开工先 `git pull --rebase`，再改 `build/` 或题库，运行 `build.py`，然后推送。
规则见知识库 `0. 学习系统/0.2 Agent设计/CDGA/题库与刷题器规范.md`。
