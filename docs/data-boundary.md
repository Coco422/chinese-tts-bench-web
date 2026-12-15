# 公开数据边界与不可变托管规则

1. **不可变音频批次**：预听 MP3 一律存放于 `audio/<batch_id>/<model_id>/<case_id>-<sha8>.mp3`。已发布批次冻结，不覆盖同名历史音频；未变动音频不重复提交。
2. **全量 WAV 走 Release**：`.gitignore` 默认拦截 `.wav/.flac/.pcm`，完整原始采样率 WAV 按批次打包上传 GitHub Release 并附 `SHA256SUMS`。
3. **公开复核证据最小集合**：每条实测结果必须能追溯到 `run_id`、`suite_version`、`schema_version`、模型与权重 `revision`、评分器版本与归一化规则、逐题原句/双 ASR 转写/判定与仲裁说明、以及失败/不支持/未测计数。
4. **许可独立标注**：代码许可、权重许可、参考音授权、评分器许可、生成音频输出声明分别建字段存储，按固定 revision 与查核日期更新。
